package com.compbrowser.app.data.network

import okhttp3.OkHttpClient
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.io.IOException
import java.net.Proxy
import java.net.ProxySelector
import java.net.SocketAddress
import java.net.URI
import java.util.Locale
import java.util.concurrent.TimeUnit

/** The WebView and attachment/competition HTTP clients share this exact allowlist. */
object RoutingPolicy {
    const val SCHOOL_HOST = "sc.liaodongu.edu.cn"
    const val PROVINCIAL_HOST = "cxcy.upln.cn"

    fun isSchoolHost(host: String): Boolean {
        val canonical = host.trimEnd('.').lowercase(Locale.ROOT)
        return canonical == SCHOOL_HOST || canonical.endsWith(".$SCHOOL_HOST")
    }

    fun shouldProxy(url: String, settings: ProxySettings): Boolean {
        if (!settings.enabled) return false
        val parsed = url.toHttpUrlOrNull() ?: return false
        return isSchoolHost(parsed.host)
    }

    @Volatile private var cached: Pair<ProxySettings, OkHttpClient>? = null

    /**
     * A ProxySelector is intentional: a fixed Builder.proxy(...) would also proxy redirects
     * to the provincial platform. Every new origin gets its own routing decision instead.
     */
    @Synchronized
    fun client(settings: ProxySettings): OkHttpClient {
        require(settings.validationError() == null) { settings.validationError().orEmpty() }
        cached?.takeIf { it.first == settings }?.let { return it.second }
        val client = OkHttpClient.Builder()
            .proxySelector(SchoolProxySelector(settings))
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .addNetworkInterceptor { chain ->
                val request = chain.request()
                val original = chain.call().request().url
                val changedOrigin = original.host != request.url.host ||
                    original.port != request.url.port ||
                    original.scheme != request.url.scheme
                val safeRequest = if (changedOrigin) {
                    request.newBuilder()
                        .removeHeader("Cookie")
                        .removeHeader("Authorization")
                        .removeHeader("Proxy-Authorization")
                        .build()
                } else request
                chain.proceed(safeRequest)
            }
            .build()
        cached = settings to client
        return client
    }
}

/** Never consults ProxySelector.getDefault(): province, WeChat and other sites stay direct. */
class SchoolProxySelector(private val settings: ProxySettings) : ProxySelector() {
    override fun select(uri: URI): List<Proxy> =
        if (RoutingPolicy.shouldProxy(uri.toString(), settings)) listOf(settings.toJavaProxy())
        else listOf(Proxy.NO_PROXY)

    override fun connectFailed(uri: URI?, sa: SocketAddress?, ioe: IOException?) = Unit
}
