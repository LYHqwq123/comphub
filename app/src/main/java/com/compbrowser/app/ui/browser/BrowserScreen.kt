package com.compbrowser.app.ui.browser

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Message
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.SslErrorHandler
import android.net.http.SslError
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.compbrowser.app.data.network.ProxySettings
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BrowserScreen(
    initialUrl: String,
    proxySettings: ProxySettings,
    proxyBusy: Boolean,
    onToggleProxy: () -> Unit,
    onExit: () -> Unit,
) {
    val context = LocalContext.current
    val currentSettings by rememberUpdatedState(proxySettings)
    var uploadCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }
    val fileLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val callback = uploadCallback
        uploadCallback = null
        callback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data))
    }
    val downloads = remember(context) { DownloadHelper(context) }
    val session = remember(context) { BrowserSession(context, downloads) { currentSettings } }
    session.chooseFiles = { callback, params ->
        uploadCallback?.onReceiveValue(null)
        uploadCallback = callback
        try {
            val accepted = params.acceptTypes.map(String::trim).filter(String::isNotBlank).toTypedArray()
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = accepted.singleOrNull()?.takeIf { '/' in it } ?: "*/*"
                if (accepted.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, accepted)
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            fileLauncher.launch(intent)
        } catch (_: ActivityNotFoundException) {
            uploadCallback?.onReceiveValue(null)
            uploadCallback = null
            downloads.message("没有可用的文件管理器")
        } catch (_: Exception) {
            uploadCallback?.onReceiveValue(null)
            uploadCallback = null
            downloads.message("无法打开文件选择器，请重试")
        }
    }
    LaunchedEffect(initialUrl) {
        session.main.view.loadUrl(BrowserAddress.normalize(initialUrl) ?: initialUrl)
    }
    var appliedProxy by remember { mutableStateOf(proxySettings) }
    LaunchedEffect(proxySettings) {
        if (proxySettings != appliedProxy) {
            appliedProxy = proxySettings
            session.active.view.reload()
        }
    }
    DisposableEffect(session) {
        onDispose {
            uploadCallback?.onReceiveValue(null)
            uploadCallback = null
            session.destroy()
        }
    }
    BackHandler { if (!session.back()) onExit() }

    var editAddress by rememberSaveable { mutableStateOf(false) }
    var addressText by rememberSaveable { mutableStateOf(initialUrl) }
    var addressError by remember { mutableStateOf(false) }
    val page = session.active
    fun navigate() {
        val normalized = BrowserAddress.normalize(addressText)
        addressError = normalized == null
        if (normalized != null) {
            page.view.loadUrl(normalized)
            editAddress = false
        }
    }

    Scaffold(topBar = {
        Surface(color = MaterialTheme.colorScheme.surface, modifier = Modifier.windowInsetsPadding(WindowInsets.statusBars)) {
            Column {
                Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { if (!session.back()) onExit() }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "返回上一页")
                    }
                    Column(modifier = Modifier.weight(1f).clickable {
                        addressText = page.url
                        addressError = false
                        editAddress = true
                    }.padding(vertical = 10.dp)) {
                        Text(page.title.ifBlank { "竞赛浏览器" }, maxLines = 1, overflow = TextOverflow.Ellipsis,
                            style = MaterialTheme.typography.titleSmall)
                        Text(page.url, maxLines = 1, overflow = TextOverflow.Ellipsis,
                            style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    IconButton(onClick = { page.view.reload() }) {
                        Icon(Icons.Default.Refresh, contentDescription = "刷新网页")
                    }
                }
                Row(modifier = Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = proxySettings.enabled, onClick = onToggleProxy, enabled = !proxyBusy,
                        label = { Text(if (proxySettings.enabled) "校赛代理 · 开" else "校赛代理 · 关") },
                        leadingIcon = if (proxyBusy) { { CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp) } } else null)
                    FilterChip(selected = session.desktop, onClick = { session.setDesktopMode(!session.desktop) },
                        label = { Text("桌面版") }, leadingIcon = { Icon(Icons.Default.Computer, contentDescription = null, Modifier.size(16.dp)) })
                    if (session.popups.isNotEmpty()) {
                        Text("登录弹窗", modifier = Modifier.weight(1f), style = MaterialTheme.typography.labelSmall)
                        IconButton(onClick = { session.closePopup(page.view) }) {
                            Icon(Icons.Default.Close, contentDescription = "关闭登录弹窗")
                        }
                    }
                }
                if (page.progress < 100) LinearProgressIndicator(progress = { page.progress / 100f }, modifier = Modifier.fillMaxWidth())
                else HorizontalDivider()
            }
        }
    }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            // Each view stays attached while a child login window is on top, preserving form state.
            BrowserWebView(session.main)
            session.popups.forEach { child -> key(child) { BrowserWebView(child) } }
            page.error?.let { error ->
                Surface(modifier = Modifier.align(Alignment.TopCenter).fillMaxWidth(), color = MaterialTheme.colorScheme.errorContainer) {
                    Row(Modifier.padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(error, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                        TextButton(onClick = { page.error = null; page.view.reload() }) { Text("重试") }
                        IconButton(onClick = { page.error = null }) { Icon(Icons.Default.Close, "关闭提示", Modifier.size(16.dp)) }
                    }
                }
            }
        }
    }

    if (editAddress) AlertDialog(onDismissRequest = { editAddress = false }, title = { Text("前往网址") }, text = {
        OutlinedTextField(value = addressText, onValueChange = { addressText = it; addressError = false }, singleLine = true,
            label = { Text("比赛平台或报名链接") }, modifier = Modifier.fillMaxWidth(), isError = addressError,
            supportingText = if (addressError) { { Text("请输入有效的 http 或 https 网址") } } else null,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go),
            keyboardActions = KeyboardActions(onGo = { navigate() }))
    }, confirmButton = { TextButton(onClick = { navigate() }) { Text("前往") } },
        dismissButton = { TextButton(onClick = { editAddress = false }) { Text("取消") } })

    session.imageTarget?.let { target ->
        AlertDialog(onDismissRequest = { session.imageTarget = null }, title = { Text("保存图片") },
            text = { Text("将二维码或图片保存到相册，方便在微信中识别。") },
            confirmButton = { TextButton(onClick = {
                if (target.second.startsWith("blob:", true) || target.second.startsWith("data:", true))
                    target.first.bridge.export(target.first.view, target.second, asImage = true)
                else downloads.enqueue(target.second, target.first.view.settings.userAgentString,
                    null, null, currentSettings, target.first.url, asImage = true)
                session.imageTarget = null
            }) { Text("保存到相册") } },
            dismissButton = { TextButton(onClick = { session.imageTarget = null }) { Text("取消") } })
    }
    session.javascriptDialog?.let { dialog ->
        var prompt by remember(dialog) { mutableStateOf(dialog.defaultText ?: "") }
        fun dismiss() { dialog.result.cancel(); session.javascriptDialog = null }
        AlertDialog(onDismissRequest = { dismiss() }, title = { Text("网页提示") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(dialog.message)
                if (dialog.result is JsPromptResult) OutlinedTextField(value = prompt, onValueChange = { prompt = it }, modifier = Modifier.fillMaxWidth())
            } },
            confirmButton = { TextButton(onClick = {
                if (dialog.result is JsPromptResult) dialog.result.confirm(prompt) else dialog.result.confirm()
                session.javascriptDialog = null
            }) { Text("确定") } },
            dismissButton = if (dialog.cancelable) { { TextButton(onClick = { dismiss() }) { Text("取消") } } } else null)
    }
}

@Composable
private fun BrowserWebView(page: BrowserPage) {
    AndroidView(factory = {
        (page.view.parent as? ViewGroup)?.removeView(page.view)
        page.view
    }, modifier = Modifier.fillMaxSize())
}

private class BrowserPage(val view: WebView, val bridge: BlobDownloadBridge) {
    var url by mutableStateOf("")
    var title by mutableStateOf("")
    var progress by mutableIntStateOf(0)
    var canGoBack by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)
    var navigationGeneration = 0
    var provincialShell404 = false
}

private data class JavascriptDialog(val message: String, val result: JsResult, val cancelable: Boolean, val defaultText: String? = null)

private class BrowserSession(
    private val context: Context,
    private val downloads: DownloadHelper,
    private val proxySettings: () -> ProxySettings,
) {
    val popups = mutableStateListOf<BrowserPage>()
    var desktop by mutableStateOf(false)
        private set
    var imageTarget by mutableStateOf<Pair<BrowserPage, String>?>(null)
    var javascriptDialog by mutableStateOf<JavascriptDialog?>(null)
    var chooseFiles: ((ValueCallback<Array<Uri>>, WebChromeClient.FileChooserParams) -> Unit)? = null
    val main = createPage()
    val active: BrowserPage get() = popups.lastOrNull() ?: main
    private var destroyed = false

    @SuppressLint("SetJavaScriptEnabled")
    private fun createPage(): BrowserPage {
        val view = WebView(context)
        val bridge = BlobDownloadBridge(context, downloads)
        val page = BrowserPage(view, bridge)
        view.setBackgroundColor(android.graphics.Color.WHITE)
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            @Suppress("DEPRECATION")
            allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            allowUniversalAccessFromFileURLs = false
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = true
            builtInZoomControls = true
            displayZoomControls = false
            loadWithOverviewMode = true
            useWideViewPort = true
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            if (desktop) userAgentString = DESKTOP_USER_AGENT
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(view, true)
        }
        bridge.attach(view)
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                handleNavigation(page, request.url.toString())

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                bridge.onNavigation()
                page.url = url.orEmpty()
                page.error = null
                page.navigationGeneration++
                page.provincialShell404 = false
                page.canGoBack = view.canGoBack()
            }

            override fun onPageFinished(view: WebView, url: String?) {
                page.url = url.orEmpty()
                page.title = view.title.orEmpty()
                page.canGoBack = view.canGoBack()
                CookieManager.getInstance().flush()
                bridge.installPageHook(view)
                if (page.provincialShell404) verifyProvincialSpa(page, page.navigationGeneration)
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                page.url = url.orEmpty()
                page.canGoBack = view.canGoBack()
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) page.error = "页面加载失败，请检查网络或校赛代理设置。"
            }

            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
                if (request.isForMainFrame && errorResponse.statusCode >= 400) {
                    page.provincialShell404 = errorResponse.statusCode == 404 &&
                        request.url.host.equals("cxcy.upln.cn", true) && request.url.path?.trimEnd('/') == "/match"
                    page.error = "平台返回 HTTP ${errorResponse.statusCode}，可稍后重试。"
                }
            }

            override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
                handler.cancel()
                page.error = "网站证书验证失败，连接已停止。"
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) { page.progress = newProgress }
            override fun onReceivedTitle(view: WebView, title: String?) { page.title = title.orEmpty() }
            override fun onShowFileChooser(view: WebView, filePathCallback: ValueCallback<Array<Uri>>, fileChooserParams: FileChooserParams): Boolean {
                val chooser = chooseFiles
                if (chooser == null) filePathCallback.onReceiveValue(null) else chooser(filePathCallback, fileChooserParams)
                return true
            }

            override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
                if (popups.size >= 4 || destroyed) return false
                val child = createPage()
                val transport = resultMsg.obj as? WebView.WebViewTransport ?: run { destroyPage(child); return false }
                popups.add(child)
                transport.webView = child.view
                resultMsg.sendToTarget()
                return true
            }

            override fun onCloseWindow(window: WebView) { closePopup(window) }
            override fun onJsAlert(view: WebView, url: String, message: String, result: JsResult): Boolean {
                showDialog(JavascriptDialog(message, result, false)); return true
            }
            override fun onJsConfirm(view: WebView, url: String, message: String, result: JsResult): Boolean {
                showDialog(JavascriptDialog(message, result, true)); return true
            }
            override fun onJsPrompt(view: WebView, url: String, message: String, defaultValue: String?, result: JsPromptResult): Boolean {
                showDialog(JavascriptDialog(message, result, true, defaultValue)); return true
            }
        }
        view.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            if (url.startsWith("blob:", true) || url.startsWith("data:", true))
                bridge.export(view, url, if (contentDisposition.isNullOrBlank()) "" else DownloadNames.resolve(url, contentDisposition, mimeType))
            else downloads.enqueue(url, userAgent ?: view.settings.userAgentString, contentDisposition, mimeType, proxySettings(), view.url)
        }
        view.setOnLongClickListener {
            val hit = view.hitTestResult
            if (hit.type == WebView.HitTestResult.IMAGE_TYPE || hit.type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE) {
                val url = hit.extra.orEmpty()
                if (url.startsWith("http://", true) || url.startsWith("https://", true) || url.startsWith("blob:", true) || url.startsWith("data:image/", true)) {
                    imageTarget = page to url
                    true
                } else false
            } else false
        }
        return page
    }

    fun back(): Boolean {
        val page = active
        return when {
            page.view.canGoBack() -> { page.view.goBack(); true }
            popups.isNotEmpty() -> { closePopup(page.view); true }
            else -> false
        }
    }

    fun closePopup(window: WebView) {
        val index = popups.indexOfFirst { it.view === window }
        if (index < 0) return
        val closed = popups.subList(index, popups.size).toList()
        popups.removeAll(closed.toSet())
        closed.forEach(::destroyPage)
        CookieManager.getInstance().flush()
        // OAuth/SSO pages commonly finish with window.close(); refresh their opener's cookies.
        active.view.reload()
    }

    fun setDesktopMode(enabled: Boolean) {
        desktop = enabled
        (listOf(main) + popups).forEach { page ->
            page.view.settings.userAgentString = if (enabled) DESKTOP_USER_AGENT else WebSettings.getDefaultUserAgent(context)
        }
        active.view.reload()
    }

    fun destroy() {
        destroyed = true
        javascriptDialog?.result?.cancel()
        javascriptDialog = null
        chooseFiles = null
        popups.toList().forEach(::destroyPage)
        popups.clear()
        CookieManager.getInstance().flush()
        destroyPage(main)
    }

    private fun showDialog(dialog: JavascriptDialog) {
        javascriptDialog?.result?.cancel()
        javascriptDialog = dialog
    }

    /** The known /match route returns a 404 Vue shell. Suppress only after Vue actually mounts. */
    private fun verifyProvincialSpa(page: BrowserPage, generation: Int, attempt: Int = 0) {
        if (!page.provincialShell404 || page.navigationGeneration != generation || destroyed) return
        page.view.evaluateJavascript("""
            (() => {
              const app = document.getElementById('app');
              if (!app || !app.childElementCount || /404|not found|页面不存在/i.test(document.title)) return false;
              const mounted = !!(app.__vue__ || app.__vue_app__ || app.hasAttribute('data-v-app'));
              return mounted && (app.innerText || '').trim().length > 20;
            })()
        """.trimIndent()) { mounted ->
            if (destroyed || page.navigationGeneration != generation) return@evaluateJavascript
            if (mounted == "true") {
                page.provincialShell404 = false
                if (page.error == "平台返回 HTTP 404，可稍后重试。") page.error = null
            } else if (attempt < 4) page.view.postDelayed({ verifyProvincialSpa(page, generation, attempt + 1) }, 750)
        }
    }

    private fun handleNavigation(page: BrowserPage, value: String): Boolean {
        val uri = Uri.parse(value)
        return when (uri.scheme?.lowercase(Locale.ROOT)) {
            "http", "https", "about" -> false
            "blob", "data" -> { page.bridge.export(page.view, value); true }
            "javascript", "file", "content" -> true
            else -> {
                try {
                    val intent = if (uri.scheme.equals("intent", true)) Intent.parseUri(value, Intent.URI_INTENT_SCHEME)
                        else Intent(Intent.ACTION_VIEW, uri)
                    intent.addCategory(Intent.CATEGORY_BROWSABLE)
                    intent.component = null
                    intent.selector = null
                    val fallback = intent.getStringExtra("browser_fallback_url")
                    intent.removeExtra("browser_fallback_url")
                    intent.action = Intent.ACTION_VIEW
                    intent.flags = 0
                    try {
                        context.startActivity(intent)
                    } catch (_: ActivityNotFoundException) {
                        if (fallback != null && BrowserAddress.normalize(fallback) == fallback) page.view.loadUrl(fallback)
                        else downloads.message("未安装可打开此链接的应用")
                    }
                } catch (_: Exception) {
                    downloads.message("暂时无法打开外部应用")
                }
                true
            }
        }
    }

    private fun destroyPage(page: BrowserPage) {
        page.bridge.close(page.view)
        page.view.stopLoading()
        (page.view.parent as? ViewGroup)?.removeView(page.view)
        page.view.webChromeClient = null
        page.view.webViewClient = WebViewClient()
        page.view.destroy()
    }

    companion object {
        private const val DESKTOP_USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
    }
}
