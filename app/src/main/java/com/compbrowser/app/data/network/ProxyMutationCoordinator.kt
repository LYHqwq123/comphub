package com.compbrowser.app.data.network

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** Serializes the process-wide override and restores its last acknowledged state on cancellation. */
internal class ProxyMutationCoordinator(private val configureAndAwait: suspend (ProxySettings) -> Unit) {
    private val mutationLock = Mutex()
    private var committedSettings = ProxySettings()

    suspend fun apply(settings: ProxySettings): Result<Unit> = mutationLock.withLock {
        settings.validationError()?.let { return@withLock Result.failure(IllegalArgumentException(it)) }
        val previous = committedSettings
        try {
            currentCoroutineContext().ensureActive()
            // Chromium cannot cancel an override already submitted to it. Finish that operation
            // before rolling it back; otherwise a late callback could overwrite a newer setting.
            val result = withContext(NonCancellable) { runCatching { configureAndAwait(settings) } }
            currentCoroutineContext().ensureActive()
            if (result.isSuccess) {
                committedSettings = settings
            } else {
                withContext(NonCancellable) { runCatching { configureAndAwait(previous) } }
            }
            result
        } catch (cancelled: CancellationException) {
            withContext(NonCancellable) { runCatching { configureAndAwait(previous) } }
            throw cancelled
        }
    }
}
