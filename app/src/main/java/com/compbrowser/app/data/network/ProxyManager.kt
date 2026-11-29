package com.compbrowser.app.data.network

import androidx.webkit.ProxyConfig
import androidx.webkit.ProxyController
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.Executor

object ProxyManager {
    private val callbackExecutor = Executor { it.run() }
    private val mutations = ProxyMutationCoordinator { settings ->
        withContext(Dispatchers.Main.immediate) { configureAndAwait(settings) }
    }

    suspend fun testPortReachable(host: String, port: Int, timeoutMs: Int = 1200): Boolean =
        withContext(Dispatchers.IO) {
            if (host.isBlank() || port !in 1..65535 || timeoutMs <= 0) return@withContext false
            try {
                Socket().use { socket ->
                    socket.connect(InetSocketAddress(host.trim().removeSurrounding("[", "]"), port), timeoutMs)
                    true
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                false
            }
        }

    /** Returns only after WebView acknowledges the override. Calls are serialized. */
    suspend fun apply(settings: ProxySettings): Result<Unit> = mutations.apply(settings)

    private suspend fun configureAndAwait(settings: ProxySettings) {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) {
            val acknowledgement = CompletableDeferred<Unit>()
            val controller = ProxyController.getInstance()
            if (settings.enabled) {
                if (WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE_REVERSE_BYPASS)) {
                    val config = ProxyConfig.Builder()
                        .addProxyRule(settings.proxyUrl)
                        .addBypassRule(RoutingPolicy.SCHOOL_HOST)
                        .addBypassRule("*.${RoutingPolicy.SCHOOL_HOST}")
                        .addBypassRule("${RoutingPolicy.SCHOOL_HOST}.")
                        .addBypassRule("*.${RoutingPolicy.SCHOOL_HOST}.")
                        .setReverseBypassEnabled(true)
                        .build()
                    controller.setProxyOverride(config, callbackExecutor) { acknowledgement.complete(Unit) }
                } else {
                    error("当前 WebView 不支持仅校赛分流，请更新 Android System WebView 后重试")
                }
            } else {
                controller.clearProxyOverride(callbackExecutor) { acknowledgement.complete(Unit) }
            }
            withTimeout(10_000) { acknowledgement.await() }
        } else {
            check(!settings.enabled) { "当前 Android System WebView 不支持代理，请先更新 WebView" }
            // Unsupported providers have no override to clear and are already direct.
        }
    }
}
