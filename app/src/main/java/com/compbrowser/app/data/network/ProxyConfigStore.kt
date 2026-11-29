package com.compbrowser.app.data.network

import android.content.Context
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URI
import java.util.Locale

/** A proxy endpoint, never a system-wide VPN setting. Credentials are deliberately unsupported. */
data class ProxySettings(
    val enabled: Boolean = false,
    val scheme: String = "socks5",
    val host: String = "127.0.0.1",
    val port: Int = 10808,
) {
    val proxyUrl: String
        get() {
            val address = normalizedHost.let { if (':' in it) "[$it]" else it }
            return "$normalizedScheme://$address:$port"
        }

    val normalizedScheme: String
        get() = scheme.lowercase(Locale.ROOT).let { if (it == "socks") "socks5" else it }

    val normalizedHost: String
        get() = host.trim().removeSurrounding("[", "]")

    fun validationError(): String? = when {
        normalizedScheme !in setOf("http", "socks5") -> "请选择 HTTP 或 SOCKS5 协议"
        normalizedHost.isBlank() -> "请输入代理主机或 IP 地址"
        normalizedHost.any { it.isWhitespace() || it in "/\\@?#" } -> "代理主机不能包含协议、路径或账号"
        normalizedHost.contains("://") -> "请将协议与主机分别填写"
        port !in 1..65535 -> "端口必须为 1–65535"
        runCatching { URI("http", null, normalizedHost, port, null, null, null).host }
            .getOrNull() == null -> "请输入有效的主机名、IPv4 或 IPv6 地址"
        else -> null
    }

    /** Called by the HTTP client's route selector on an IO thread, not by Compose. */
    fun toJavaProxy(): Proxy {
        require(validationError() == null) { validationError().orEmpty() }
        return Proxy(
            if (normalizedScheme == "socks5") Proxy.Type.SOCKS else Proxy.Type.HTTP,
            InetSocketAddress(normalizedHost, port),
        )
    }
}

class ProxyConfigStore(context: Context) {
    private val preferences = context.applicationContext.getSharedPreferences("school_proxy", Context.MODE_PRIVATE)

    fun load(): ProxySettings {
        val settings = runCatching {
            ProxySettings(
                enabled = preferences.getBoolean("enabled", false),
                scheme = preferences.getString("scheme", "socks5") ?: "socks5",
                host = preferences.getString("host", "127.0.0.1") ?: "127.0.0.1",
                port = preferences.getInt("port", 10808),
            )
        }.getOrDefault(ProxySettings())
        // Corrupt or obsolete preferences must never silently enable an invalid proxy.
        return if (settings.validationError() == null) settings else ProxySettings()
    }

    fun save(settings: ProxySettings) {
        require(settings.validationError() == null) { settings.validationError().orEmpty() }
        preferences.edit()
            .putBoolean("enabled", settings.enabled)
            .putString("scheme", settings.normalizedScheme)
            .putString("host", settings.normalizedHost)
            .putInt("port", settings.port)
            .apply()
    }
}
