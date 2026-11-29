package com.compbrowser.app.ui.browser

import android.content.ContentUris
import android.content.Context
import android.os.SystemClock
import android.provider.MediaStore
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONTokener
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/** Real WebView JavaScript/Java bridge and public storage, without any network fixtures. */
@RunWith(AndroidJUnit4::class)
class BlobDownloadBridgeTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context: Context get() = instrumentation.targetContext
    private lateinit var webView: WebView
    private lateinit var bridge: BlobDownloadBridge
    private lateinit var settled: CountDownLatch
    private val createdNames = mutableListOf<String>()

    @Before fun createOfflinePage() {
        val loaded = CountDownLatch(1)
        settled = CountDownLatch(1)
        instrumentation.runOnMainSync {
            webView = WebView(context)
            webView.settings.javaScriptEnabled = true
            bridge = BlobDownloadBridge(context, DownloadHelper(context))
            bridge.attach(webView)
            webView.addJavascriptInterface(ProgressProbe(settled), "TestProbe")
            webView.webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String?) { loaded.countDown() }
            }
            webView.loadDataWithBaseURL(
                "https://offline.compbrowser.invalid/",
                "<!doctype html><html><body>Offline export fixture</body></html>",
                "text/html", "UTF-8", null,
            )
        }
        assertTrue("Local fixture did not load", loaded.await(20, TimeUnit.SECONDS))
    }

    @After fun cleanUp() {
        if (::webView.isInitialized) instrumentation.runOnMainSync {
            if (::bridge.isInitialized) bridge.close(webView)
            webView.stopLoading()
            webView.destroy()
        }
        createdNames.forEach { name -> findCompletedDownload(name)?.let { context.contentResolver.delete(it, null, null) } }
    }

    @Test fun blobLargerThanOneChunkPreservesAllBytesInDownloads() {
        val name = uniqueName()
        val count = 70_123
        val blobUrl = evaluate("""
            (() => {
              const bytes = new Uint8Array($count);
              for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31) & 255;
              return URL.createObjectURL(new Blob([bytes], {type: 'application/octet-stream'}));
            })()
        """.trimIndent())
        instrumentation.runOnMainSync { bridge.export(webView, blobUrl, name) }
        assertTrue("Export never completed", eventually { findCompletedDownload(name) != null })
        val uri = findCompletedDownload(name)
        assertNotNull(uri)
        val actual = context.contentResolver.openInputStream(uri!!)?.use { it.readBytes() }
        val expected = ByteArray(count) { ((it * 31) and 255).toByte() }
        assertArrayEquals(expected, actual)
    }

    @Test fun navigatingAwayDeletesPartialFileAndRejectsLateChunks() {
        val name = uniqueName()
        val previousFiles = exportSpools()
        val blobUrl = evaluate("""
            (() => {
              const original = Blob.prototype.arrayBuffer;
              Blob.prototype.arrayBuffer = function() {
                const chunk = this;
                return new Promise(resolve => {
                  window.resumeChunk = () => original.call(chunk).then(bytes => {
                    resolve(bytes);
                    setTimeout(() => TestProbe.done(), 0);
                  });
                });
              };
              return URL.createObjectURL(new Blob([new Uint8Array(65536)], {type: 'application/octet-stream'}));
            })()
        """.trimIndent())
        instrumentation.runOnMainSync { bridge.export(webView, blobUrl, name) }
        assertTrue("Transfer did not create its private spool", eventually { (exportSpools() - previousFiles).isNotEmpty() })
        instrumentation.runOnMainSync { bridge.onNavigation() }
        assertTrue("Navigation left an orphaned partial file", (exportSpools() - previousFiles).isEmpty())
        evaluate("window.resumeChunk(); 'resumed'")
        assertTrue("Delayed JavaScript did not settle", settled.await(10, TimeUnit.SECONDS))
        assertNull("Cancelled export unexpectedly reached Downloads", findCompletedDownload(name))
        assertFalse((exportSpools() - previousFiles).isNotEmpty())
    }

    private fun evaluate(script: String): String {
        val completed = CountDownLatch(1)
        val result = AtomicReference<String>()
        instrumentation.runOnMainSync {
            webView.evaluateJavascript(script) { value ->
                result.set(value)
                completed.countDown()
            }
        }
        assertTrue("JavaScript evaluation timed out", completed.await(10, TimeUnit.SECONDS))
        return JSONTokener(result.get()).nextValue().toString()
    }

    private fun uniqueName(): String = "compbrowser-test-${UUID.randomUUID()}.bin".also(createdNames::add)

    private fun exportSpools(): Set<String> = context.cacheDir.listFiles()
        ?.filter { it.name.startsWith("compbrowser-export-") }?.map { it.absolutePath }?.toSet().orEmpty()

    private fun findCompletedDownload(name: String): android.net.Uri? {
        context.contentResolver.query(
            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
            arrayOf(MediaStore.Downloads._ID),
            "${MediaStore.MediaColumns.DISPLAY_NAME} = ? AND ${MediaStore.MediaColumns.IS_PENDING} = 0",
            arrayOf(name), null,
        )?.use { cursor ->
            if (cursor.moveToFirst()) return ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cursor.getLong(0))
        }
        return null
    }

    private fun eventually(predicate: () -> Boolean): Boolean {
        val deadline = SystemClock.elapsedRealtime() + 20_000
        while (SystemClock.elapsedRealtime() < deadline) {
            if (predicate()) return true
            SystemClock.sleep(50)
        }
        return predicate()
    }

    class ProgressProbe(private val latch: CountDownLatch) {
        @JavascriptInterface fun done() { latch.countDown() }
    }
}
