package com.compbrowser.app.ui.home

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.compbrowser.app.data.model.Competition
import com.compbrowser.app.data.model.CompetitionPlatform
import com.compbrowser.app.data.model.MatchedCompetition
import com.compbrowser.app.data.network.ProxyConfigStore
import com.compbrowser.app.data.network.ProxyManager
import com.compbrowser.app.data.network.ProxySettings
import com.compbrowser.app.data.repo.CompetitionMatcher
import com.compbrowser.app.data.repo.CompetitionRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.supervisorScope
import kotlinx.coroutines.withContext

data class PlatformState(
    val competitions: List<Competition> = emptyList(),
    val loading: Boolean = false,
    val fromCache: Boolean = false,
    val message: String? = null,
)

data class HomeState(
    val school: PlatformState = PlatformState(),
    val provincial: PlatformState = PlatformState(),
    val matches: List<MatchedCompetition> = emptyList(),
    val proxy: ProxySettings = ProxySettings(),
    val proxyBusy: Boolean = true,
    val ready: Boolean = false,
)

class HomeViewModel(application: Application) : AndroidViewModel(application) {
    private val store = ProxyConfigStore(application)
    private val repository = CompetitionRepository(application)
    private val mutableState = MutableStateFlow(HomeState())
    val state = mutableState.asStateFlow()
    private val mutableEvents = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val events = mutableEvents.asSharedFlow()
    private var refreshJob: Job? = null
    private var matchingJob: Job? = null
    private var refreshGeneration = 0L

    init {
        viewModelScope.launch {
            val stored = store.load()
            var restored = if (stored.enabled) {
                if (ProxyManager.testPortReachable(stored.host, stored.port)) {
                    stored
                } else {
                    mutableEvents.emit("代理端口未启动，已切为直连；请先开启手机上的代理客户端")
                    stored.copy(enabled = false)
                }
            } else stored
            val applied = ProxyManager.apply(restored)
            if (applied.isFailure) {
                mutableEvents.emit(applied.exceptionOrNull()?.message ?: "代理恢复失败，已切为直连")
                restored = stored.copy(enabled = false)
                val cleared = ProxyManager.apply(restored)
                if (cleared.isFailure) {
                    mutableEvents.emit("无法清除 WebView 旧代理，请完全退出应用后重新打开")
                    mutableState.update { it.copy(proxyBusy = false) }
                    return@launch
                }
            }
            store.save(restored)
            mutableState.update { it.copy(proxy = restored, proxyBusy = false, ready = true) }
            refresh()
        }
    }

    fun refresh(force: Boolean = false) {
        if (!state.value.ready || state.value.proxyBusy) return
        val generation = ++refreshGeneration
        refreshJob?.cancel()
        val settings = state.value.proxy
        refreshJob = viewModelScope.launch {
            supervisorScope {
                CompetitionPlatform.entries.forEach { platform ->
                    launch {
                        updatePlatform(platform, generation) { it.copy(loading = true, message = null) }
                        try {
                            val result = repository.load(platform, settings, force)
                            updatePlatform(platform, generation) {
                                PlatformState(result.competitions, false, result.fromCache, result.message)
                            }
                        } catch (cancelled: CancellationException) {
                            updatePlatform(platform, generation) { it.copy(loading = false) }
                            throw cancelled
                        } catch (error: Exception) {
                            updatePlatform(platform, generation) {
                                it.copy(loading = false, message = error.message ?: "加载失败，可直接打开平台首页")
                            }
                        }
                    }
                }
            }
        }
    }

    fun toggleProxy() {
        if (state.value.proxyBusy || !state.value.ready) return
        viewModelScope.launch { changeProxy(state.value.proxy.copy(enabled = !state.value.proxy.enabled)) }
    }

    suspend fun saveProxy(settings: ProxySettings): Result<Unit> = changeProxy(settings, probeEvenWhenDisabled = true)

    private suspend fun changeProxy(settings: ProxySettings, probeEvenWhenDisabled: Boolean = false): Result<Unit> {
        if (state.value.proxyBusy) return Result.failure(IllegalStateException("正在切换代理，请稍候"))
        settings.validationError()?.let { return Result.failure(IllegalArgumentException(it)) }
        mutableState.update { it.copy(proxyBusy = true) }
        try {
            ++refreshGeneration
            refreshJob?.cancelAndJoin()
            if ((settings.enabled || probeEvenWhenDisabled) &&
                !ProxyManager.testPortReachable(settings.host, settings.port)
            ) {
                val message = "端口 ${settings.host}:${settings.port} 不可达，请先开启手机上的代理客户端"
                mutableEvents.emit(message)
                return Result.failure(IllegalStateException(message))
            }
            val applied = ProxyManager.apply(settings)
            if (applied.isFailure) {
                mutableEvents.emit(applied.exceptionOrNull()?.message ?: "当前 WebView 无法设置代理")
                return applied
            }
            store.save(settings)
            mutableState.update { it.copy(proxy = settings) }
            mutableEvents.emit(if (settings.enabled) "校赛代理已开启；省赛及其他网址始终直连" else "已切换为直连")
            return Result.success(Unit)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            mutableEvents.emit(error.message ?: "代理设置失败")
            return Result.failure(error)
        } finally {
            mutableState.update { it.copy(proxyBusy = false) }
            refresh(force = true)
        }
    }

    private fun updatePlatform(platform: CompetitionPlatform, generation: Long, transform: (PlatformState) -> PlatformState) {
        if (generation != refreshGeneration) return
        val previous = state.value
        mutableState.update { current ->
            val next = when (platform) {
                CompetitionPlatform.SCHOOL -> current.copy(school = transform(current.school))
                CompetitionPlatform.PROVINCIAL -> current.copy(provincial = transform(current.provincial))
            }
            next
        }
        val next = state.value
        if (previous.school.competitions === next.school.competitions &&
            previous.provincial.competitions === next.provincial.competitions) return
        matchingJob?.cancel()
        matchingJob = viewModelScope.launch {
            val matches = withContext(Dispatchers.Default) {
                CompetitionMatcher.match(next.school.competitions, next.provincial.competitions)
            }
            if (state.value.school.competitions === next.school.competitions &&
                state.value.provincial.competitions === next.provincial.competitions) {
                mutableState.update { it.copy(matches = matches) }
            }
        }
    }
}
