package com.compbrowser.app.ui.browser

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

/**
 * Only an injected main-document click hook or a native download event receives a capability.
 * An iframe cannot write files by merely discovering the interface name. Bytes are spooled in
 * bounded chunks, with a sequence number, declared length, idle timeout, and one active transfer.
 */
class BlobDownloadBridge(context: Context, private val downloads: DownloadHelper) {
    private val cacheDir = context.applicationContext.cacheDir
    private val handler = Handler(Looper.getMainLooper())
    private var documentKey = ""
    private var nativeKey = ""
    private var transfer: Transfer? = null
    private var disposed = false

    private data class Transfer(
        val token: String,
        val file: File,
        val output: FileOutputStream,
        val name: String,
        val mime: String,
        val images: Boolean,
        val expectedSize: Long,
        var written: Long = 0,
        var sequence: Int = 0,
        var touched: Long = SystemClock.elapsedRealtime(),
    )

    fun attach(webView: WebView) {
        webView.addJavascriptInterface(this, INTERFACE_NAME)
    }

    @Synchronized
    fun onNavigation() {
        documentKey = ""
        nativeKey = ""
        cancelTransfer()
    }

    @Synchronized
    fun installPageHook(webView: WebView) {
        if (disposed) return
        documentKey = UUID.randomUUID().toString()
        webView.evaluateJavascript("""
            (() => {
              if (window.__compBrowserExportHook) document.removeEventListener('click', window.__compBrowserExportHook, true);
              $TRANSFER_FUNCTION
              const key = ${JSONObject.quote(documentKey)};
              const listener = event => {
                if (!event.isTrusted) return;
                const link = event.target && event.target.closest ? event.target.closest('a[download]') : null;
                if (!link || !/^(blob:|data:)/i.test(link.href)) return;
                event.preventDefault();
                transfer(link.href, link.download || '', false, key);
              };
              window.__compBrowserExportHook = listener;
              document.addEventListener('click', listener, true);
            })();
        """.trimIndent(), null)
    }

    @Synchronized
    fun export(webView: WebView, url: String, name: String = "", asImage: Boolean = false) {
        if (disposed || (!url.startsWith("blob:", true) && !url.startsWith("data:", true))) return
        nativeKey = UUID.randomUUID().toString()
        webView.evaluateJavascript("""
            (() => {
              $TRANSFER_FUNCTION
              transfer(${JSONObject.quote(url)}, ${JSONObject.quote(name)}, $asImage, ${JSONObject.quote(nativeKey)});
            })();
        """.trimIndent(), null)
    }

    @JavascriptInterface
    @Synchronized
    fun prepare(key: String, name: String, mimeType: String, size: Long, images: Boolean): String {
        if (disposed || key.isBlank() || (key != documentKey && key != nativeKey)) return ""
        if (transfer != null) return ""
        if (size < 0 || size > MAX_EXPORT_BYTES) {
            downloads.message("网页导出文件最大支持 512 MB")
            return ""
        }
        if (key == nativeKey) nativeKey = ""
        val mime = mimeType.takeIf { MIME_PATTERN.matches(it) } ?: "application/octet-stream"
        if (images && !mime.startsWith("image/")) return ""
        return try {
            val token = UUID.randomUUID().toString()
            val file = File.createTempFile("compbrowser-export-", ".part", cacheDir)
            val safeName = if (name.isBlank()) DownloadNames.resolve("", null, mime)
                .let { if (images) it.replace("比赛附件", "二维码") else it }
                else DownloadNames.sanitize(name)
            transfer = Transfer(token, file, FileOutputStream(file), safeName, mime, images, size)
            scheduleTimeout(token)
            token
        } catch (_: Exception) {
            downloads.message("无法创建导出文件")
            ""
        }
    }

    @JavascriptInterface
    @Synchronized
    fun append(token: String, sequence: Int, encoded: String): Boolean {
        val active = transfer?.takeIf { it.token == token } ?: return false
        if (encoded.length > 48_000 || sequence != active.sequence) {
            cancelTransfer()
            return false
        }
        return try {
            val bytes = Base64.decode(encoded, Base64.NO_WRAP)
            if (bytes.size > 32_768 || active.written + bytes.size > active.expectedSize) {
                cancelTransfer()
                false
            } else {
                active.output.write(bytes)
                active.written += bytes.size
                active.sequence++
                active.touched = SystemClock.elapsedRealtime()
                true
            }
        } catch (_: Exception) {
            cancelTransfer()
            false
        }
    }

    @JavascriptInterface
    @Synchronized
    fun finish(token: String): Boolean {
        val active = transfer?.takeIf { it.token == token } ?: return false
        if (active.written != active.expectedSize) {
            cancelTransfer()
            return false
        }
        return try {
            active.output.close()
            transfer = null
            downloads.publishExport(active.file, active.name, active.mime, active.images)
            true
        } catch (_: Exception) {
            cancelTransfer()
            false
        }
    }

    @JavascriptInterface
    @Synchronized
    fun fail(token: String) {
        if (transfer?.token == token) {
            cancelTransfer()
            downloads.message("网页文件导出失败，请在原页面重试")
        }
    }

    @JavascriptInterface
    @Synchronized
    fun reportFailure(key: String) {
        if (!disposed && key.isNotBlank() && (key == nativeKey || key == documentKey)) {
            downloads.message("无法读取网页导出文件，请在原页面重试")
        }
    }

    @Synchronized
    fun close(webView: WebView) {
        disposed = true
        onNavigation()
        webView.removeJavascriptInterface(INTERFACE_NAME)
    }

    private fun scheduleTimeout(token: String) {
        handler.postDelayed({
            synchronized(this) {
                val active = transfer?.takeIf { it.token == token } ?: return@synchronized
                if (SystemClock.elapsedRealtime() - active.touched >= IDLE_TIMEOUT_MS) {
                    cancelTransfer()
                    downloads.message("网页文件导出超时，请重试")
                } else scheduleTimeout(token)
            }
        }, IDLE_TIMEOUT_MS)
    }

    private fun cancelTransfer() {
        transfer?.let { active ->
            runCatching { active.output.close() }
            active.file.delete()
        }
        transfer = null
    }

    companion object {
        private const val INTERFACE_NAME = "CompBrowserExports"
        private const val MAX_EXPORT_BYTES = 512L * 1024 * 1024
        private const val IDLE_TIMEOUT_MS = 60_000L
        private val MIME_PATTERN = Regex("[a-zA-Z0-9!#$&^_.+-]+/[a-zA-Z0-9!#$&^_.+-]+")
        private val TRANSFER_FUNCTION = """
            async function transfer(url, name, images, key) {
              let token = '';
              try {
                const response = await fetch(url);
                if (!response.ok) throw new Error('读取文件失败');
                const blob = await response.blob();
                token = CompBrowserExports.prepare(key, name, blob.type || 'application/octet-stream', blob.size, images);
                if (!token) return;
                let sequence = 0;
                for (let offset = 0; offset < blob.size; offset += 32768) {
                  const bytes = new Uint8Array(await blob.slice(offset, offset + 32768).arrayBuffer());
                  let binary = '';
                  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
                  if (!CompBrowserExports.append(token, sequence++, btoa(binary))) throw new Error('导出中断');
                }
                if (!CompBrowserExports.finish(token)) throw new Error('保存失败');
              } catch (error) {
                if (token) CompBrowserExports.fail(token);
                else CompBrowserExports.reportFailure(key);
              }
            }
        """.trimIndent()
    }
}
