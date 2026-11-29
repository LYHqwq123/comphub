# CompBrowser Android MVP 开发规格书（Codex 专用）

## 1. 项目概述与核心约束

构建一个极简干脆的 Android 原生竞赛浏览器 App（Kotlin + Jetpack Compose + Android WebView），以以下两个核心竞赛平台为主入口，同时支持打开其他第三方比赛平台与下载/上传比赛文件：

- **省赛平台**：`https://cxcy.upln.cn/match`（域名 `cxcy.upln.cn`）
- **校赛平台**：`https://sc.liaodongu.edu.cn/comp/front/comp/list`（域名 `sc.liaodongu.edu.cn`）

### 核心规则

1. **支持访问任意竞赛网址**：不限制仅访问上述两个网站，允许在浏览器内正常打开任意 `http://` / `https://` 第三方比赛平台、网盘或外部报名链接；遇到 `weixin://`、`alipays://` 等非 HTTP Scheme 时尝试唤起对应 App（未安装则优雅忽略，不崩溃）。并在首页与浏览器顶栏提供极简地址输入/跳转能力。
2. **仅校赛可手动开关代理环境（含端口连通性检测）**：
   - **省赛平台（`cxcy.upln.cn`）始终直连**，绝不走代理。
   - **校赛平台（`sc.liaodongu.edu.cn`）默认直连**，提供**用户手动开关**（首页顶栏与浏览器顶栏均可一键切换）。当国内网络无法打开校赛平台时，打开该开关即可通过 `androidx.webkit.ProxyController` 将流量路由到用户配置的代理/网桥节点（如 `socks5://127.0.0.1:10808` 或自定义 `http/socks5` 地址），同时 bypass 省赛域名、微信扫码域名及常见国内服务。
   - 切换或保存代理时先做本地 Socket 端口连通性探测，若端口未启动则提示用户先开启代理客户端。
3. **支持比赛文件上传与下载（含代理分流下载）**：完整支持报名时上传申报书/PPT/视频，以及下载比赛通知、附件模板、PDF/Word/压缩包等文件（携带登录态 Cookie 与 User-Agent，兼容 `blob:` 导出及中文文件名编码；开启校赛代理时，校赛附件走代理 `OkHttpClient` 流式下载，避免系统 `DownloadManager` 绕过代理导致超时）。
4. **校省双报单独列**：自动抓取并比对两个平台的比赛列表，把**校赛和省赛同时存在**的比赛单独提取到首页顶部的「校省双报专区」，方便一键核对与双端报名。

---

## 2. 技术栈与依赖

- **语言与 UI**：Kotlin + Jetpack Compose（Material 3 极简风格）
- **核心库**：
  - `androidx.webkit:webkit:1.12.1`（提供 `ProxyController` 局部代理）
  - `androidx.activity:activity-compose:1.9.3`（提供文件选择、返回键拦截与结果回调）
  - `androidx.navigation:navigation-compose:2.8.3`
  - `org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0`
  - `com.squareup.okhttp3:okhttp:4.12.0`（用于列表抓取及代理模式下流式下载附件）
  - `org.jsoup:jsoup:1.18.1`（若列表接口需要 HTML 解析兜底）

---

## 3. 工程目录结构

```text
app/src/main/
├── AndroidManifest.xml
└── java/com/compbrowser/app/
    ├── MainActivity.kt
    ├── data/
    │   ├── model/
    │   │   └── Competition.kt
    │   ├── network/
    │   │   ├── ProxyConfigStore.kt      # SharedPreferences 存储代理开关与节点配置
    │   │   └── ProxyManager.kt          # ProxyController 封装（省赛/微信强制直连 + 端口探测）
    │   └── repo/
    │       ├── CompetitionMatcher.kt    # 竞赛名称清洗与复合相似度匹配
    │       └── CompetitionRepository.kt # 抓取校赛/省赛列表（支持 SPA 离屏 WebView 兜底）
    └── ui/
        ├── home/
        │   ├── HomeScreen.kt            # 极简首页：双报专区 + 校赛/省赛 Tab + 网址直达 + 代理开关
        │   └── ProxySettingDialog.kt    # 代理地址配置弹窗（协议/IP/端口 + 连通性测试）
        └── browser/
            ├── DownloadHelper.kt        # 带 Cookie 下载（直连走 DownloadManager，代理走 OkHttp + MediaStore）
            └── BrowserScreen.kt         # WebView 容器：BackHandler、弹窗关闭、文件上传/下载、UA切换
```

---

## 4. 核心模块实现规范

### 4.1 仅校赛可开关的局部代理与端口探测（`ProxyManager.kt`）

```kotlin
package com.compbrowser.app.data.network

import androidx.webkit.ProxyConfig
import androidx.webkit.ProxyController
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.Executors

object ProxyManager {
    private val executor = Executors.newSingleThreadExecutor()

    /**
     * 探测代理端口是否可达，防止未启动代理客户端时开启开关导致白屏
     */
    suspend fun testPortReachable(host: String, port: Int, timeoutMs: Int = 1200): Boolean =
        withContext(Dispatchers.IO) {
            runCatching {
                Socket().use { socket ->
                    socket.connect(InetSocketAddress(host, port), timeoutMs)
                    true
                }
            }.getOrDefault(false)
        }

    /**
     * 应用校赛代理设置：
     * - enabled = true：开启代理，强制 bypass 省赛、微信登录与常见国内网盘/基础服务
     * - enabled = false：清除代理，全部直连
     */
    fun applySchoolProxy(
        enabled: Boolean,
        proxyUrl: String, // 例如 "socks5://127.0.0.1:10808" 或 "http://127.0.0.1:7890"
        onResult: (Boolean) -> Unit = {}
    ) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) {
            onResult(false)
            return
        }

        if (!enabled) {
            ProxyController.getInstance().clearProxyOverride(executor) {
                onResult(true)
            }
            return
        }

        val config = ProxyConfig.Builder()
            .addProxyRule(proxyUrl)
            // 省赛平台始终直连
            .addBypassRule("cxcy.upln.cn")
            .addBypassRule("*.cxcy.upln.cn")
            // 微信扫码与常见国内服务不走代理，防止风控或降速
            .addBypassRule("*.qq.com")
            .addBypassRule("*.weixin.qq.com")
            .addBypassRule("*.baidu.com")
            .addBypassRule("localhost")
            .addBypassRule("127.0.0.1")
            .build()

        ProxyController.getInstance().setProxyOverride(config, executor) {
            onResult(true)
        }
    }
}
```

### 4.2 比赛文件下载实现（`DownloadHelper.kt`）

需同时处理三个现实问题：
1. **带 Cookie 与 User-Agent**（否则高校平台常把附件下载重定向成登录页 HTML）。
2. **中文文件名解析**：优先解析 `Content-Disposition` 里的 `filename*=UTF-8''...` 与 `filename="..."`，避免 `URLUtil.guessFileName` 将文件名猜成 `downloadfile.bin`。
3. **代理分流**：Android 系统 `DownloadManager` **不走 `ProxyController`**。因此当开启校赛代理且下载 URL 属于 `sc.liaodongu.edu.cn` 时，必须改用挂载了相同 `java.net.Proxy` 的 `OkHttpClient` 流式下载并通过 `MediaStore.Downloads`（Android 10+）写入系统下载目录；直连文件再交给系统 `DownloadManager`。

```kotlin
package com.compbrowser.app.ui.browser

import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.widget.Toast
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URLDecoder
import java.util.concurrent.TimeUnit

object DownloadHelper {

    fun downloadFile(
        context: Context,
        url: String,
        userAgent: String,
        contentDisposition: String?,
        mimeType: String?,
        isSchoolProxyEnabled: Boolean,
        proxyType: Proxy.Type,
        proxyHost: String,
        proxyPort: Int
    ) {
        if (url.startsWith("blob:", ignoreCase = true)) {
            Toast.makeText(context, "正在导出文件...", Toast.LENGTH_SHORT).show()
            return
        }

        val fileName = resolveFileName(url, contentDisposition, mimeType)
        val isSchoolUrl = url.contains("sc.liaodongu.edu.cn", ignoreCase = true)

        // 若开启校赛代理且下载校赛附件，走代理 OkHttp 流式下载（系统 DownloadManager 不走 ProxyController）
        if (isSchoolProxyEnabled && isSchoolUrl) {
            Toast.makeText(context, "正在通过代理下载：$fileName", Toast.LENGTH_SHORT).show()
            CoroutineScope(Dispatchers.IO).launch {
                val success = downloadViaProxyOkHttp(
                    context = context,
                    url = url,
                    fileName = fileName,
                    mimeType = mimeType ?: "application/octet-stream",
                    userAgent = userAgent,
                    proxy = Proxy(proxyType, InetSocketAddress(proxyHost, proxyPort))
                )
                withContext(Dispatchers.Main) {
                    val msg = if (success) "下载完成：$fileName（已存至 Downloads）" else "代理下载失败，请检查节点"
                    Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                }
            }
            return
        }

        // 直连情况交给系统 DownloadManager
        val cookie = CookieManager.getInstance().getCookie(url)
        val request = DownloadManager.Request(Uri.parse(url)).apply {
            setTitle(fileName)
            setDescription("正在下载比赛文件")
            if (!cookie.isNullOrBlank()) addRequestHeader("Cookie", cookie)
            addRequestHeader("User-Agent", userAgent)
            if (!mimeType.isNullOrBlank()) setMimeType(mimeType)
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
        }

        val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        dm.enqueue(request)
        Toast.makeText(context, "开始下载：$fileName", Toast.LENGTH_SHORT).show()
    }

    private fun resolveFileName(url: String, contentDisposition: String?, mimeType: String?): String {
        if (!contentDisposition.isNullOrBlank()) {
            // 优先匹配 RFC 5987 filename*=UTF-8''xxx
            Regex("""filename\*=(?:UTF-8''|utf-8'')([^;]+)""")
                .find(contentDisposition)?.groupValues?.get(1)?.let { encoded ->
                    return runCatching { URLDecoder.decode(encoded.trim('"'), "UTF-8") }
                        .getOrDefault(encoded)
                }
            // 其次匹配普通 filename="xxx"
            Regex("""filename="?([^";]+)"?""")
                .find(contentDisposition)?.groupValues?.get(1)?.let { name ->
                    return runCatching { URLDecoder.decode(name.trim(), "UTF-8") }
                        .getOrDefault(name.trim())
                }
        }
        val guessed = URLUtil.guessFileName(url, contentDisposition, mimeType)
        return runCatching { URLDecoder.decode(guessed, "UTF-8") }.getOrDefault(guessed)
    }

    private fun downloadViaProxyOkHttp(
        context: Context,
        url: String,
        fileName: String,
        mimeType: String,
        userAgent: String,
        proxy: Proxy
    ): Boolean = runCatching {
        val client = OkHttpClient.Builder()
            .proxy(proxy)
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .build()

        val cookie = CookieManager.getInstance().getCookie(url)
        val reqBuilder = Request.Builder().url(url).header("User-Agent", userAgent)
        if (!cookie.isNullOrBlank()) reqBuilder.header("Cookie", cookie)

        client.newCall(reqBuilder.build()).execute().use { resp ->
            if (!resp.isSuccessful) return false
            val bodyStream = resp.body?.byteStream() ?: return false

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: return false
                context.contentResolver.openOutputStream(uri)?.use { out ->
                    bodyStream.copyTo(out)
                } ?: return false
            } else {
                @Suppress("DEPRECATION")
                val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                if (!dir.exists()) dir.mkdirs()
                File(dir, fileName).outputStream().use { out ->
                    bodyStream.copyTo(out)
                }
            }
            true
        }
    }.getOrDefault(false)
}
```

### 4.3 校赛与省赛列表抓取（`CompetitionRepository.kt`）

- 抓取省赛列表 `https://cxcy.upln.cn/match` 时，使用**直连**；抓取校赛列表 `https://sc.liaodongu.edu.cn/comp/front/comp/list` 时，跟随「校赛代理开关」。
- **SPA 渲染兜底**：由于现代高校系统多为 Vue/React 单页应用（直接 `OkHttp + Jsoup` 可能只拿到空 `<div id="app"></div>`），优先请求真实后端 JSON 列表接口；若未找到接口或页面为前端动态渲染，则使用**不可见的离屏 WebView** 加载列表页并等待 DOM 渲染完成后，通过 `evaluateJavascript` 提取赛事标题、时间、状态与详情链接（天然复用 `ProxyController` 与登录 Cookie）。

### 4.4 校省双报清洗与匹配算法（`CompetitionMatcher.kt`）

1. **年份防跨年误配**：提取标题中的 `20\d{2}` 年份，若两边均有年份且不一致则跳过。
2. **噪声词剥离**：去掉年份、`第X届`、标点空格，以及 `关于举办/辽东学院/辽宁省/普通高等学校/全国/大学生/高校/校内选拔/校赛/省赛/实施方案/通知/大赛/竞赛` 等修饰词。
3. **复合相似度**：取 `max(子串包含加权, 0.65 * Bigram Dice + 0.35 * 归一化编辑距离)`，阈值设为 `0.65`，按分数降序进行 1 对 1 贪心锁定，输出 `MatchedCompetition(displayTitle, schoolComp, provincialComp, score)`。

### 4.5 极简首页与浏览器页要求（`HomeScreen.kt` & `BrowserScreen.kt`）

1. **首页（`HomeScreen.kt`）**：
   - **顶部栏**：App 标题 + **「校赛代理」Switch 开关** + 设置图标（代理配置弹窗，含「测试连通性」按钮）+ 刷新按钮。
   - **快捷网址栏**：一个极简输入框（支持粘贴或输入任意比赛平台网址直接打开，默认占位提示「输入其他比赛网址...」）。
   - **「校省双报专区」**：置顶卡片列表，只展示 `CompetitionMatcher` 匹配出的同时存在的比赛。每张卡片简洁展示比赛名称、截止时间（如有），并提供两个并排按钮：**「去校赛」** 和 **「去省赛」**。
   - **下方 Tab**：`校赛全部` / `省赛全部`，点击列表项直接跳转内置浏览器页；Tab 顶部放「打开平台首页」快捷按钮。
2. **浏览器页（`BrowserScreen.kt`）**：
   - **极简顶栏**：返回按钮、可点击编辑的地址/标题栏（支持临时输入其他比赛网址）、**校赛代理状态徽标（点击快捷开关）**、**桌面版 UA 切换图标**、刷新图标。
   - **系统返回键拦截**：接入 Compose `BackHandler(enabled = canGoBack) { webView.goBack() }`，在网页可后退时优先网页后退，防止侧滑手势直接退出浏览器导致已填写的报名表单丢失。
   - **WebView 核心配置**：
     - `javaScriptEnabled = true`、`domStorageEnabled = true`、`allowFileAccess = true`
     - `CookieManager` 开启持久化与第三方 Cookie，保持登录态
     - `shouldOverrideUrlLoading` 放行所有 `http://` / `https://` 链接；遇到非 HTTP Scheme（如 `weixin://`）时用 `Intent.ACTION_VIEW` 尝试拉起外部 App 并加 `try-catch` 兜底
     - `setDownloadListener` 调用 `DownloadHelper.downloadFile(...)`；并注册 `@JavascriptInterface` 兜底处理 `blob:` 导出文件写入 `Downloads` 目录
     - `onShowFileChooser` 接入 `ActivityResultContracts.StartActivityForResult` 上传申报书/PPT/视频（取消时必须回调 `onReceiveValue(null)`）
     - `setSupportMultipleWindows(true)`：成对实现 `onCreateWindow` 与 `onCloseWindow`，处理微信扫码或统一认证弹窗，并在弹窗调用 `window.close()` 时自动关闭弹窗并刷新主 WebView 登录态
     - 长按图片支持保存二维码到相册（方便微信扫一扫登录）

---

## 5. AndroidManifest.xml 关键配置

```xml
<uses-permission android:name="android.permission.INTERNET" />

<application
    android:usesCleartextTraffic="true"
    ...>
</application>
```

> 注：Android 10+（API 29+）写入公共 `Downloads` 目录无需申请存储权限；若需兼容 Android 9 及以下，可加上 `WRITE_EXTERNAL_STORAGE`（`android:maxSdkVersion="28"`）。

---

## 6. 验收标准

1. **网络隔离与端口检测**：开启「校赛代理」前可检测本地端口存活；开启后访问 `sc.liaodongu.edu.cn` 走代理，而 `cxcy.upln.cn` 与微信扫码始终直连。
2. **全网网址可用**：点击比赛详情里的外部报名链接、网盘链接，或在地址栏输入其他比赛网站均可正常打开。
3. **文件下载与上传闭环**：无论直连还是校赛代理状态下，均可带着登录态正常下载中文命名的比赛通知与附件；报名时可正常调用文件管理器上传附件。
4. **交互防误触**：侧滑返回优先网页后退不丢表单，微信扫码弹窗登录后自动关闭并同步登录态。
5. **双报专区清晰**：首页顶部独立列出校赛与省赛同时存在的比赛，界面简洁干脆。