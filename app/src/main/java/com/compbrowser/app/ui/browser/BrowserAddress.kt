package com.compbrowser.app.ui.browser

import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

/** Address entry accepts websites only. External app links are handled by WebView navigation. */
object BrowserAddress {
    fun normalize(value: String): String? {
        val input = value.trim()
        if (input.isBlank() || input.any { it.isWhitespace() || it.code < 32 }) return null
        val hasScheme = Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://").containsMatchIn(input)
        val address = if (hasScheme) input else "https://$input"
        val parsed = address.toHttpUrlOrNull() ?: return null
        if (parsed.username.isNotEmpty() || parsed.password.isNotEmpty() || '@' in address.substringAfter("://").substringBefore('/')) return null
        return address
    }
}
