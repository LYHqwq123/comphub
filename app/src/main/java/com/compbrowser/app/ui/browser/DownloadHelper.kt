package com.compbrowser.app.ui.browser

import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import android.webkit.CookieManager
import android.widget.Toast
import com.compbrowser.app.data.network.ProxySettings
import com.compbrowser.app.data.network.RoutingPolicy
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import okhttp3.Request
import okhttp3.Response
import java.io.File
import java.io.InputStream
import java.net.URI
import java.util.concurrent.TimeUnit

/** Active transfers outlive a browser page. DownloadManager owns ordinary direct downloads. */
class DownloadHelper(context: Context) {
    private val appContext = context.applicationContext

    fun enqueue(
        url: String,
        userAgent: String,
        disposition: String?,
        mimeType: String?,
        settings: ProxySettings,
        referer: String? = null,
        asImage: Boolean = false,
    ) {
        if (!url.startsWith("http://", true) && !url.startsWith("https://", true)) {
            message("此文件需要在原网页内导出")
            return
        }
        val name = DownloadNames.resolve(url, disposition, mimeType)
        if (!asImage && !RoutingPolicy.shouldProxy(url, settings)) {
            runCatching {
                val request = DownloadManager.Request(Uri.parse(url)).apply {
                    setTitle(name)
                    setDescription("正在下载比赛文件")
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
                    CookieManager.getInstance().getCookie(url)?.takeIf(String::isNotBlank)
                        ?.let { addRequestHeader("Cookie", it) }
                    addRequestHeader("User-Agent", userAgent)
                    referer?.takeIf { it.startsWith("http") }?.let { addRequestHeader("Referer", it) }
                    mimeType?.takeIf(String::isNotBlank)?.let(::setMimeType)
                }
                (appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
            }.onSuccess { message("开始下载：$name") }
                .onFailure { message("无法开始下载：${it.localizedMessage ?: "请检查下载服务"}") }
            return
        }
        message(if (asImage) "正在保存图片…" else "正在通过校赛代理下载…")
        downloadScope.launch {
            transfers.withPermit {
                try {
                    redirectedResponse(url, userAgent, referer, settings).use { response ->
                        check(response.isSuccessful) { "服务器返回 ${response.code}" }
                        val body = checkNotNull(response.body) { "文件内容为空" }
                        val actualType = response.header("Content-Type")?.substringBefore(';')
                            ?: mimeType ?: "application/octet-stream"
                        if (asImage) check(actualType.startsWith("image/")) { "该链接没有返回图片" }
                        if (!asImage && actualType.equals("text/html", true) &&
                            mimeType?.startsWith("text/html", true) != true &&
                            response.header("Content-Disposition").isNullOrBlank()
                        ) error("下载返回了网页，请先登录后重试")
                        val finalName = DownloadNames.resolve(
                            response.request.url.toString(),
                            response.header("Content-Disposition") ?: disposition,
                            actualType,
                        )
                        body.byteStream().use { stream -> writeToMediaStore(stream, finalName, actualType, asImage) }
                        message(if (asImage) "图片已保存至相册" else "下载完成：$finalName（Downloads）")
                    }
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (error: Exception) {
                    message("保存失败：${error.localizedMessage ?: "请检查网络与代理节点"}")
                }
            }
        }
    }

    /** Move a completed blob spool into the public collection, deleting partial rows on failure. */
    fun publishExport(file: File, name: String, mimeType: String, asImage: Boolean) {
        downloadScope.launch {
            try {
                transfers.withPermit {
                    file.inputStream().use { writeToMediaStore(it, DownloadNames.sanitize(name), mimeType, asImage) }
                }
                message(if (asImage) "图片已保存至相册" else "下载完成：${DownloadNames.sanitize(name)}（Downloads）")
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                message("导出失败：${error.localizedMessage ?: "无法写入下载目录"}")
            } finally {
                file.delete()
            }
        }
    }

    /** Never forward one host's Cookie header to a redirect target; choose proxy for each hop. */
    private suspend fun redirectedResponse(
        initialUrl: String,
        userAgent: String,
        referer: String?,
        settings: ProxySettings,
    ): Response {
        var nextUrl = initialUrl
        repeat(11) { hop ->
            val request = Request.Builder().url(nextUrl).header("User-Agent", userAgent)
            val cookie = withContext(Dispatchers.Main) { CookieManager.getInstance().getCookie(nextUrl) }
            cookie?.takeIf(String::isNotBlank)?.let { request.header("Cookie", it) }
            referer?.takeIf { sameOrigin(it, nextUrl) }?.let { request.header("Referer", it) }
            val client = RoutingPolicy.client(settings).newBuilder()
                .followRedirects(false).followSslRedirects(false)
                .readTimeout(90, TimeUnit.SECONDS).build()
            val response = client.newCall(request.build()).execute()
            val setCookies = response.headers("Set-Cookie")
            if (setCookies.isNotEmpty()) withContext(Dispatchers.Main) {
                setCookies.forEach { CookieManager.getInstance().setCookie(nextUrl, it) }
                CookieManager.getInstance().flush()
            }
            if (response.code !in setOf(301, 302, 303, 307, 308)) return response
            val location = response.header("Location")
            val resolved = location?.let { response.request.url.resolve(it) }
            response.close()
            check(hop < 10 && resolved != null) { "下载链接重定向异常" }
            nextUrl = resolved.toString()
        }
        error("下载链接重定向过多")
    }

    private fun writeToMediaStore(stream: InputStream, name: String, mimeType: String, asImage: Boolean) {
        val resolver = appContext.contentResolver
        val collection = if (asImage) MediaStore.Images.Media.EXTERNAL_CONTENT_URI else MediaStore.Downloads.EXTERNAL_CONTENT_URI
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
            put(MediaStore.MediaColumns.RELATIVE_PATH,
                if (asImage) "${Environment.DIRECTORY_PICTURES}/CompBrowser" else Environment.DIRECTORY_DOWNLOADS)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = checkNotNull(resolver.insert(collection, values)) { "无法创建文件" }
        try {
            checkNotNull(resolver.openOutputStream(uri)) { "无法写入文件" }.use { stream.copyTo(it) }
            val ready = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
            check(resolver.update(uri, ready, null, null) > 0) { "无法完成文件保存" }
        } catch (error: Exception) {
            resolver.delete(uri, null, null)
            throw error
        }
    }

    fun message(value: String) {
        downloadScope.launch(Dispatchers.Main) { Toast.makeText(appContext, value, Toast.LENGTH_LONG).show() }
    }

    companion object {
        private val downloadScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        private val transfers = Semaphore(3)
        private fun sameOrigin(first: String, second: String): Boolean = runCatching {
            val a = URI(first)
            val b = URI(second)
            a.scheme.equals(b.scheme, true) && a.host.equals(b.host, true) && a.port == b.port
        }.getOrDefault(false)
    }
}
