package com.compbrowser.app.ui.browser

import java.net.URI
import java.net.URLDecoder

/** RFC 5987 names take precedence; literal '+' is a filename character, not a form space. */
object DownloadNames {
    fun resolve(url: String, disposition: String?, mimeType: String?): String {
        val extended = disposition?.let {
            Regex("(?:^|;)\\s*filename\\*\\s*=\\s*(\"[^\"]*\"|[^;]*)", RegexOption.IGNORE_CASE)
                .find(it)?.groupValues?.get(1)?.trim()?.trim('"')
        }?.let { value ->
            val fields = value.split('\'', limit = 3)
            if (fields.size == 3 && fields[0].equals("UTF-8", true)) decode(fields[2]) else null
        }
        val plain = disposition?.let {
            Regex("(?:^|;)\\s*filename\\s*=\\s*(?:\"((?:\\\\.|[^\"])*)\"|([^;]*))", RegexOption.IGNORE_CASE)
                .find(it)?.let { match ->
                    match.groupValues[1].ifEmpty { match.groupValues[2].trim() }
                        .replace("\\\"", "\"").replace("\\\\", "\\")
                }
        }?.let(::decode)
        val pathName = runCatching { URI(url).rawPath?.substringAfterLast('/') }.getOrNull()
            ?.takeIf { it.isNotBlank() }?.let(::decode)
        val candidate = extended?.takeIf(String::isNotBlank)
            ?: plain?.takeIf(String::isNotBlank)
            ?: pathName?.takeIf(String::isNotBlank)
            ?: "比赛附件${extensionFor(mimeType)}"
        val suffix = extensionFor(mimeType)
        val withExtension = if ('.' !in candidate && suffix != ".bin") candidate + suffix else candidate
        return sanitize(withExtension)
    }

    fun sanitize(name: String): String {
        val cleaned = name.replace(Regex("[\\p{Cntrl}\\\\/:*?\"<>|]"), "_")
            .replace(Regex("[\\u202A-\\u202E\\u2066-\\u2069]"), "")
            .trim(' ', '.')
            .ifBlank { "比赛附件.bin" }
        if (cleaned.length <= 140 && cleaned.toByteArray(Charsets.UTF_8).size <= 240) return cleaned
        val extension = cleaned.substringAfterLast('.', "").takeIf { it.length in 1..10 }?.let { ".$it" }.orEmpty()
        val byteBudget = 240 - extension.toByteArray(Charsets.UTF_8).size
        val characterBudget = 140 - extension.length
        val source = if (extension.isEmpty()) cleaned else cleaned.removeSuffix(extension)
        val prefix = StringBuilder()
        var byteCount = 0
        val codePoints = source.codePoints().iterator()
        while (codePoints.hasNext()) {
            val point = String(Character.toChars(codePoints.nextInt()))
            val bytes = point.toByteArray(Charsets.UTF_8).size
            if (byteCount + bytes > byteBudget || prefix.length + point.length > characterBudget) break
            prefix.append(point)
            byteCount += bytes
        }
        return prefix.toString() + extension
    }

    private fun decode(value: String): String = runCatching {
        URLDecoder.decode(value.replace("+", "%2B"), "UTF-8")
    }.getOrDefault(value)

    private fun extensionFor(mime: String?): String = when (mime?.substringBefore(';')?.lowercase()) {
        "application/pdf" -> ".pdf"
        "application/msword" -> ".doc"
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" -> ".docx"
        "application/vnd.ms-powerpoint" -> ".ppt"
        "application/vnd.openxmlformats-officedocument.presentationml.presentation" -> ".pptx"
        "application/zip", "application/x-zip-compressed" -> ".zip"
        "image/png" -> ".png"
        "image/jpeg" -> ".jpg"
        "image/webp" -> ".webp"
        "video/mp4" -> ".mp4"
        else -> ".bin"
    }
}
