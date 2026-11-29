package com.compbrowser.app.data.repo

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import com.compbrowser.app.data.model.Competition
import com.compbrowser.app.data.model.CompetitionLoadResult
import com.compbrowser.app.data.model.CompetitionPlatform
import com.compbrowser.app.data.network.ProxySettings
import com.compbrowser.app.data.network.RoutingPolicy
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.Call
import okhttp3.Callback
import okhttp3.Request
import okhttp3.Response
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.IOException
import java.net.URI
import java.text.DateFormat
import java.time.Year
import java.time.ZoneId
import java.util.Date
import java.util.Locale
import kotlin.coroutines.coroutineContext
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

class CompetitionRepository(context: Context) {
    private val appContext = context.applicationContext
    private val cache = appContext.getSharedPreferences("competition_cache_v2", Context.MODE_PRIVATE)

    suspend fun load(
        platform: CompetitionPlatform,
        settings: ProxySettings,
        forceRefresh: Boolean = false,
    ): CompetitionLoadResult {
        val cached = readCache(platform)
        val savedAt = cache.getLong("${platform.name}_time", 0)
        val cachedScope = cache.getString("${platform.name}_message", null)
        if (!forceRefresh && cached.isNotEmpty() && System.currentTimeMillis() - savedAt < CACHE_TTL_MS) {
            return CompetitionLoadResult(cached, fromCache = true, message = "显示最近同步的列表。${cachedScope.orEmpty()}")
        }
        var failure: String? = null
        var incompleteList = false
        val directResult = try {
            if (platform == CompetitionPlatform.PROVINCIAL) {
                try {
                    val items = loadProvincialApi(settings)
                    if (items.isEmpty()) {
                        writeCache(platform, emptyList())
                        return CompetitionLoadResult(emptyList(), message = "${Year.now(ZoneId.of("Asia/Shanghai")).value} 年暂无公开省赛")
                    }
                    CompetitionLoadResult(items, message = "${Year.now(ZoneId.of("Asia/Shanghai")).value} 年公开省赛，已同步 ${items.size} 项")
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    loadHttp(platform, settings)
                }
            } else {
                val school = loadSchoolComplete(settings)
                if (school.verifiedEmpty) {
                    writeCache(platform, emptyList(), school.result.message)
                    return school.result
                }
                school.result
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            failure = error.message
            incompleteList = error is IncompleteListException
            CompetitionLoadResult(emptyList())
        }
        if (directResult.competitions.isNotEmpty()) {
            writeCache(platform, directResult.competitions, directResult.message)
            return directResult
        }
        val rendered = if (incompleteList) emptyList() else try {
            loadRendered(platform)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            failure = error.message ?: failure
            emptyList()
        }
        if (rendered.isNotEmpty()) {
            val message = "由网页渲染提取，可能仅包含已加载赛事；更多比赛请打开平台核对。"
            writeCache(platform, rendered, message)
            return CompetitionLoadResult(rendered, message = message)
        }
        val label = if (platform == CompetitionPlatform.SCHOOL) "校赛" else "省赛"
        val explanation = "$label 列表暂未读取到；页面可能需要登录、网络不可达或结构已变化，请打开平台查看。"
        if (cached.isNotEmpty()) {
            val time = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT, Locale.CHINA).format(Date(savedAt))
            return CompetitionLoadResult(cached, fromCache = true, message = "$explanation 显示 $time 的缓存。${cachedScope.orEmpty()}")
        }
        // Errors remain visible and never get converted into fake/sample competitions.
        return CompetitionLoadResult(emptyList(), message = explanation + failure?.take(120)?.let { "（$it）" }.orEmpty())
    }

    private data class SchoolSync(val result: CompetitionLoadResult, val verifiedEmpty: Boolean = false)
    private class IncompleteListException(message: String) : IOException(message)

    private suspend fun loadSchoolComplete(settings: ProxySettings): SchoolSync = withContext(Dispatchers.IO) {
        val platform = CompetitionPlatform.SCHOOL
        val client = RoutingPolicy.client(settings)
        suspend fun fetch(url: String): Pair<String, String> = client.newCall(requestFor(url)).awaitResponse().use { response ->
            if (!response.isSuccessful) throw IOException("校赛 HTTP ${response.code}")
            rememberResponseCookies(response)
            (response.body?.string() ?: throw IOException("校赛页面为空")) to response.request.url.toString()
        }
        val (firstHtml, firstUrl) = fetch(platform.homeUrl)
        val pagination = CompetitionPageParser.schoolPagination(firstHtml, firstUrl)
        val firstItems = CompetitionPageParser.parse(firstHtml, firstUrl, platform)
        if (pagination == null) return@withContext SchoolSync(CompetitionLoadResult(firstItems,
            message = "已读取 ${firstItems.size} 项校赛；分页结构未识别，可能还有更多赛事，请打开平台核对。"))
        try {
            if (pagination.pages > 100) throw IOException("校赛超过 100 页，列表未完整，请打开平台查看")
            if (pagination.current != 1) throw IOException("校赛首页分页编号异常")
            val all = linkedMapOf<String, Competition>()
            firstItems.forEach { all[it.url] = it }
            if (firstItems.size != minOf(pagination.pageSize, pagination.total)) throw IOException("校赛首页条目数与分页声明不一致")
            for (batch in (2..pagination.pages).toList().chunked(4)) {
                coroutineContext.ensureActive()
                val parsedPages = coroutineScope {
                    batch.map { pageNo -> async {
                        val (html, finalUrl) = fetch(pagination.urlFor(pageNo))
                        val declared = CompetitionPageParser.schoolPagination(html, finalUrl)
                            ?: throw IOException("校赛第 $pageNo 页未包含分页信息")
                        if (declared.current != pageNo || declared.total != pagination.total || declared.pageSize != pagination.pageSize) {
                            throw IOException("校赛列表在同步时变化或分页未前进，请重新刷新")
                        }
                        val items = CompetitionPageParser.parse(html, finalUrl, platform)
                        val expected = minOf(pagination.pageSize, pagination.total - (pageNo - 1) * pagination.pageSize)
                        if (items.size != expected) throw IOException("校赛第 $pageNo 页条目数不完整")
                        items
                    } }.awaitAll()
                }
                parsedPages.flatten().forEach { all[it.url] = it }
            }
            if (all.size != pagination.total) throw IOException("校赛同步不完整：已读取 ${all.size}/${pagination.total} 项")
            SchoolSync(CompetitionLoadResult(all.values.toList(),
                message = "已同步全部 ${all.size} 项公开校赛（${pagination.pages} 页）"), verifiedEmpty = pagination.total == 0)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            throw IncompleteListException(error.message ?: "校赛分页未完整同步")
        }
    }

    private suspend fun loadProvincialApi(settings: ProxySettings): List<Competition> = withContext(Dispatchers.IO) {
        val client = RoutingPolicy.client(settings)
        val year = Year.now(ZoneId.of("Asia/Shanghai")).value
        val items = linkedMapOf<String, Competition>()
        var pageNo = 1
        while (true) {
            coroutineContext.ensureActive()
            val url = ProvincialCompetitionApi.ENDPOINT.toHttpUrl().newBuilder()
                .addQueryParameter("year", year.toString())
                .addQueryParameter("code", "3")
                .addQueryParameter("pageNo", pageNo.toString())
                .addQueryParameter("pageSize", "50")
                .addQueryParameter("column", "createTime")
                .addQueryParameter("order", "desc")
                .build().toString()
            val parsed = client.newCall(requestFor(url)).awaitResponse().use { response ->
                if (!response.isSuccessful) throw IOException("省赛接口 HTTP ${response.code}")
                rememberResponseCookies(response)
                ProvincialCompetitionApi.parse(response.body?.string() ?: throw IOException("省赛接口内容为空"))
            }
            val oldSize = items.size
            parsed.competitions.forEach { items[it.url] = it }
            if (items.size >= parsed.total) break
            if (parsed.competitions.isEmpty()) throw IOException("省赛接口分页未返回完整列表")
            if (items.size == oldSize) throw IOException("省赛接口分页未前进")
            // Prevent an unbounded server response from consuming the device; never silently mark a truncated list complete.
            if (++pageNo > 100) throw IOException("省赛列表超过 5000 条，请在平台内查看")
        }
        items.values.toList()
    }

    private suspend fun loadHttp(platform: CompetitionPlatform, settings: ProxySettings): CompetitionLoadResult = withContext(Dispatchers.IO) {
        val client = RoutingPolicy.client(settings)
        val items = linkedMapOf<String, Competition>()
        val visited = mutableSetOf<String>()
        var next: String? = platform.homeUrl
        // Only follow an actual next-page link from the server; never invent API/query parameters.
        while (next != null && visited.size < MAX_HTTP_PAGES) {
            coroutineContext.ensureActive()
            val url = next
            if (!visited.add(url)) break
            val request = requestFor(url)
            val response = client.newCall(request).awaitResponse()
            val html: String
            val finalUrl: String
            response.use {
                if (!it.isSuccessful) throw IOException("HTTP ${it.code}")
                finalUrl = it.request.url.toString()
                html = it.body?.string() ?: throw IOException("页面内容为空")
                rememberResponseCookies(it)
            }
            val parsed = CompetitionPageParser.parse(html, finalUrl, platform)
            parsed.forEach { items[it.url] = it }
            if (parsed.isEmpty() && visited.size == 1) {
                // Some sites advertise a JSON alternate/data-source in the actual HTML. Request only those URLs.
                for (endpoint in CompetitionPageParser.advertisedJsonUrls(html, finalUrl)) {
                    try {
                        client.newCall(requestFor(endpoint)).awaitResponse().use { api ->
                            if (api.isSuccessful) {
                                rememberResponseCookies(api)
                                parseJson(api.body?.string().orEmpty(), endpoint, platform).forEach { items[it.url] = it }
                            }
                        }
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (_: Exception) {
                        // A broken optional JSON alternate still permits rendered DOM extraction.
                    }
                }
            }
            next = CompetitionPageParser.nextPage(html, finalUrl)
        }
        val message = if (next != null) {
            "已读取 ${visited.size} 页、${items.size} 项；达到分页上限或分页重复，列表未完整，请打开平台查看其余比赛。"
        } else {
            "已同步网页可读取的 ${items.size} 项公开赛事；平台的动态分页可能包含更多比赛，请打开平台核对。"
        }
        CompetitionLoadResult(items.values.toList(), message = message)
    }

    private suspend fun requestFor(url: String): Request {
        // CookieManager is shared with the browser; capture cookies on its UI thread.
        val cookie = withContext(Dispatchers.Main.immediate) { CookieManager.getInstance().getCookie(url) }
        return Request.Builder().url(url).header("User-Agent", USER_AGENT).apply {
            if (!cookie.isNullOrBlank()) header("Cookie", cookie)
        }.build()
    }

    private suspend fun rememberResponseCookies(response: Response) = withContext(Dispatchers.Main.immediate) {
        val manager = CookieManager.getInstance()
        for (header in response.headers("Set-Cookie")) manager.setCookie(response.request.url.toString(), header)
        manager.flush()
    }

    private fun parseJson(json: String, baseUrl: String, platform: CompetitionPlatform): List<Competition> {
        val root = runCatching { JSONTokener(json).nextValue() }.getOrNull() ?: return emptyList()
        if (root is JSONObject && ((root.has("success") && !root.optBoolean("success")) || root.optInt("code", 0) in 400..599)) return emptyList()
        val output = mutableListOf<Competition>()
        fun visit(value: Any?, depth: Int) {
            if (depth > 8 || output.size >= 1000) return
            when (value) {
                is JSONArray -> for (i in 0 until minOf(value.length(), 1000)) visit(value.opt(i), depth + 1)
                is JSONObject -> {
                    fun first(vararg keys: String): String = keys.firstNotNullOfOrNull {
                        value.optString(it).takeIf { field -> field.isNotBlank() && field != "null" }
                    }.orEmpty()
                    val title = first("title", "name", "matchName", "competitionName", "compName", "contestName")
                    val rawUrl = first("detailUrl", "url", "href", "link")
                    if (title.isNotBlank() && rawUrl.isNotBlank()) {
                        val url = runCatching { URI(baseUrl).resolve(rawUrl).toString() }.getOrDefault("")
                        val item = CompetitionPageParser.fromFields(title, url, title, platform)
                        if (item != null) {
                            output += item.copy(
                                deadline = first("registrationDeadline", "signUpEndTime", "signupEndTime", "enrollEndTime").ifBlank { null },
                                status = first("statusName", "statusText").ifBlank { null },
                            )
                        }
                    }
                    value.keys().forEach { visit(value.opt(it), depth + 1) }
                }
            }
        }
        visit(root, 0)
        return output.distinctBy { it.url }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private suspend fun loadRendered(platform: CompetitionPlatform): List<Competition> = withContext(Dispatchers.Main.immediate) {
        var page: WebView? = null
        try {
            val webView = WebView(appContext)
            page = webView
            webView.settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                loadsImagesAutomatically = false
                userAgentString = USER_AGENT
                offscreenPreRaster = true
            }
            CookieManager.getInstance().apply {
                setAcceptCookie(true)
                setAcceptThirdPartyCookies(webView, true)
            }
            var pageError: String? = null
            webView.webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                    request.url.scheme !in setOf("http", "https")

                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
                    if (request.isForMainFrame) pageError = error.description.toString()
                }
            }
            // A measured viewport allows responsive and lazy-rendered lists to populate offscreen.
            webView.measure(
                android.view.View.MeasureSpec.makeMeasureSpec(1080, android.view.View.MeasureSpec.EXACTLY),
                android.view.View.MeasureSpec.makeMeasureSpec(1920, android.view.View.MeasureSpec.EXACTLY),
            )
            webView.layout(0, 0, 1080, 1920)
            webView.loadUrl(platform.homeUrl)
            val collected = linkedMapOf<String, Competition>()
            var unchanged = 0
            withTimeoutOrNull(RENDER_TIMEOUT_MS) {
                while (true) {
                    delay(1000)
                    if (pageError != null) throw IOException(pageError)
                    val raw = evaluate(webView, EXTRACT_LINKS)
                    val rows = decodeRows(raw)
                    val before = collected.size
                    for (index in 0 until rows.length()) {
                        val row = rows.optJSONObject(index) ?: continue
                        CompetitionPageParser.fromFields(
                            row.optString("title"), row.optString("url"), row.optString("text"), platform,
                        )?.let { collected[it.url] = it }
                    }
                    unchanged = if (before == collected.size) unchanged + 1 else 0
                    if (collected.isNotEmpty() && unchanged >= 3) break
                    if (collected.isNotEmpty()) {
                        // Scroll actual content for lazy lists; do not fabricate unobserved pagination routes.
                        webView.evaluateJavascript("window.scrollTo(0, document.documentElement.scrollHeight)", null)
                    }
                }
            }
            collected.values.toList()
        } finally {
            withContext(NonCancellable + Dispatchers.Main.immediate) {
                page?.apply {
                    stopLoading()
                    webChromeClient = null
                    webViewClient = WebViewClient()
                    destroy()
                }
            }
        }
    }

    private suspend fun evaluate(view: WebView, javascript: String): String = suspendCancellableCoroutine { continuation ->
        view.evaluateJavascript(javascript) { result ->
            if (continuation.isActive) continuation.resume(result ?: "null")
        }
    }

    private fun decodeRows(raw: String): JSONArray = runCatching {
        when (val decoded = JSONTokener(raw).nextValue()) {
            is String -> JSONArray(decoded)
            is JSONArray -> decoded
            else -> JSONArray()
        }
    }.getOrElse { JSONArray() }

    private suspend fun readCache(platform: CompetitionPlatform): List<Competition> = withContext(Dispatchers.IO) {
        runCatching {
            val array = JSONArray(cache.getString(platform.name, "[]"))
            buildList {
                for (i in 0 until array.length()) {
                    val row = array.getJSONObject(i)
                    val url = row.getString("url")
                    if (!CompetitionPageParser.isDetailUrl(url, platform)) continue
                    add(Competition(
                        id = row.getString("id"), title = row.getString("title"), url = url, platform = platform,
                        deadline = row.optString("deadline").ifBlank { null }, status = row.optString("status").ifBlank { null },
                        schedule = row.optString("schedule").ifBlank { null },
                    ))
                }
            }
        }.getOrElse { emptyList() }
    }

    private suspend fun writeCache(platform: CompetitionPlatform, competitions: List<Competition>, message: String? = null) = withContext(Dispatchers.IO) {
        val array = JSONArray()
        competitions.forEach { item ->
            array.put(JSONObject().apply {
                put("id", item.id); put("title", item.title); put("url", item.url)
                put("deadline", item.deadline.orEmpty()); put("status", item.status.orEmpty())
                put("schedule", item.schedule.orEmpty())
            })
        }
        cache.edit().putString(platform.name, array.toString()).putLong("${platform.name}_time", System.currentTimeMillis())
            .putString("${platform.name}_message", message).apply()
    }

    private suspend fun Call.awaitResponse(): Response = suspendCancellableCoroutine { continuation ->
        continuation.invokeOnCancellation { cancel() }
        enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                if (continuation.isActive) continuation.resumeWithException(e)
            }
            override fun onResponse(call: Call, response: Response) {
                try {
                    response.use {
                        // Keep cancellation attached to the socket until the entire small list/HTML
                        // response has arrived. Attachment streaming belongs to DownloadHelper.
                        val body = it.peekBody(MAX_PAGE_BYTES + 1)
                        if (body.contentLength() > MAX_PAGE_BYTES) {
                            body.close()
                            throw IOException("赛事页面超过 8 MiB，请在平台内查看")
                        }
                        val buffered = it.newBuilder().body(body).build()
                        continuation.resume(buffered) { _, value, _ -> value.close() }
                    }
                } catch (error: Exception) {
                    if (continuation.isActive) continuation.resumeWithException(error)
                }
            }
        })
    }

    companion object {
        private const val CACHE_TTL_MS = 5 * 60 * 1000L
        private const val RENDER_TIMEOUT_MS = 20_000L
        private const val MAX_HTTP_PAGES = 12
        private const val MAX_PAGE_BYTES = 8 * 1024 * 1024L
        private const val USER_AGENT = "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 CompBrowser/1.0"
        private val EXTRACT_LINKS = """
            (function() {
              var rows = Array.from(document.querySelectorAll('a[href],[data-href],[data-url]')).slice(0,1000).map(function(a) {
                var raw = a.getAttribute('href') || a.getAttribute('data-href') || a.getAttribute('data-url');
                if (!raw || /^(javascript:|mailto:|tel:)/i.test(raw)) return null;
                var url; try { url = new URL(raw, document.baseURI).href; } catch(e) { return null; }
                var heading = a.querySelector('h1,h2,h3,h4,[class*=title],[class*=name]');
                var title = a.getAttribute('title') || (heading && heading.textContent) || a.textContent || '';
                var scope = a.closest('li,article,[class*=item],[class*=card]') || a.parentElement || a;
                return { title: title.trim(), url: url, text: (scope.textContent || '').slice(0,3000) };
              }).filter(Boolean);
              // The verified provincial Vue list uses clickable LI cards rather than A elements.
              // Resolve its actual router route using each rendered record ID; never invent an ID.
              if (location.hostname === 'cxcy.upln.cn') {
                var root = document.getElementById('app');
                var queue = root && root.__vue__ ? [root.__vue__] : [];
                var visited = [];
                while (queue.length && visited.length < 200) {
                  var vm = queue.shift();
                  if (!vm || visited.indexOf(vm) >= 0) continue;
                  visited.push(vm);
                  queue = queue.concat(vm.${"$"}children || []);
                  if (!vm.url || vm.url.list !== '/match/competition/queryOngoing' || !Array.isArray(vm.dataSource)) continue;
                  if (!window.__compbrowserAllSelected && typeof vm.changeTab === 'function') {
                    window.__compbrowserAllSelected = true;
                    vm.changeTab(0);
                    continue;
                  }
                  if (vm.loading) continue;
                  if (!window.__compbrowserPageSizeSelected && typeof vm.onShowSizeChange === 'function') {
                    window.__compbrowserPageSizeSelected = true;
                    vm.onShowSizeChange(1, 50);
                    continue;
                  }
                  vm.dataSource.forEach(function(item) {
                    if (!item.id || !item.name || !vm.${"$"}router) return;
                    var route = vm.${"$"}router.resolve({path:'/match/details',query:{comId:item.id}});
                    var title = String(item.name);
                    if (item.year && !/20\d{2}/.test(title)) title = String(item.year) + '年' + title;
                    rows.push({title:title,url:new URL(route.href,location.href).href,text:'比赛时间：'+(item.startTime || '')+'至'+(item.endTime || '')});
                  });
                  var pagination = vm.ipagination;
                  if (pagination && pagination.current * pagination.pageSize < pagination.total && typeof vm.onChange === 'function') {
                    vm.onChange(pagination.current + 1, pagination.pageSize);
                  }
                }
              }
              return JSON.stringify(rows);
            })();
        """.trimIndent()
    }
}
