package com.compbrowser.app.data.repo

import com.compbrowser.app.data.model.Competition
import com.compbrowser.app.data.model.CompetitionPlatform
import org.jsoup.Jsoup
import org.jsoup.nodes.Element
import java.net.URI
import java.security.MessageDigest

data class SchoolPagination(
    val total: Int,
    val pageSize: Int,
    val current: Int,
    private val baseUrl: String,
    private val prefix: String,
    private val suffix: String,
) {
    val pages: Int get() = if (total == 0) 1 else ((total.toLong() + pageSize - 1) / pageSize).toInt()
    fun urlFor(page: Int): String {
        require(page in 1..pages)
        return URI(baseUrl).resolve("$prefix$page$suffix").toString()
    }
}

/** Parse only actual links present in the response; no synthetic detail IDs or guessed endpoints. */
object CompetitionPageParser {
    private val metadataStart = Regex("(?:比赛时间|报名时间|报名截止|主办方|主办单位|二维码)\\s*[:：]?")
    private val date = Regex("20\\d{2}[-./年]\\d{1,2}[-./月]\\d{1,2}日?(?:\\s+\\d{1,2}:\\d{2})?")
    private val status = Regex("报名进行中|正在报名|报名中|报名结束|已截止|已结束|未开始|即将开始|进行中|已发布")

    fun parse(html: String, baseUrl: String, platform: CompetitionPlatform): List<Competition> {
        val document = Jsoup.parse(html, baseUrl)
        return document.select("a[href]").mapNotNull { anchor ->
            val url = anchor.absUrl("href")
            if (!isDetailUrl(url, platform)) return@mapNotNull null
            val scope = itemScope(anchor)
            val heading = anchor.selectFirst("h1,h2,h3,h4,[class*=title],[class*=name]")
            val rawTitle = sequenceOf(anchor.attr("title"), heading?.text().orEmpty(), anchor.text())
                .firstOrNull { it.isNotBlank() }.orEmpty()
            fromFields(rawTitle, url, scope.text(), platform)
        }.distinctBy { it.url }
    }

    fun fromFields(rawTitle: String, url: String, surroundingText: String, platform: CompetitionPlatform): Competition? {
        if (!isDetailUrl(url, platform)) return null
        val title = rawTitle.substringBeforeMetadata().replace(Regex("\\s+"), " ").trim()
        if (title.length < 4 || title.length > 300 || title in setOf("查看详情", "比赛详情", "赛事详情", "全部赛事", "双创竞赛", "立即报名", "了解更多")) return null
        // Generic provincial links must contain a competition-like title, rather than a navigation label.
        if (platform == CompetitionPlatform.PROVINCIAL && !Regex("赛|挑战杯|创青春|互联网\\+|创新创业").containsMatchIn(title)) return null
        return Competition(
            id = MessageDigest.getInstance("SHA-256").digest(url.toByteArray()).take(12).joinToString("") { "%02x".format(it) },
            title = title,
            url = url,
            platform = platform,
            deadline = deadlineFrom(surroundingText),
            status = status.find(surroundingText)?.value,
            schedule = scheduleFrom(surroundingText),
        )
    }

    fun advertisedJsonUrls(html: String, baseUrl: String): List<String> {
        val document = Jsoup.parse(html, baseUrl)
        val baseHost = runCatching { URI(baseUrl).host }.getOrNull()
        return document.select("link[type*=json][href], [data-api], [data-source]").mapNotNull { node ->
            val raw = node.attr("href").ifBlank { node.attr("data-api").ifBlank { node.attr("data-source") } }
            runCatching { URI(baseUrl).resolve(raw).toString() }.getOrNull()
        }.filter { candidate ->
            runCatching { val uri = URI(candidate); uri.host == baseHost && uri.scheme in setOf("http", "https") }.getOrDefault(false)
        }.distinct().take(3)
    }

    /** The actual school list declares its paginator inline; it does not render next-page A elements. */
    fun schoolPagination(html: String, baseUrl: String): SchoolPagination? = runCatching {
        val origin = URI(baseUrl)
        if (origin.host != URI(CompetitionPlatform.SCHOOL.homeUrl).host) return null
        val scripts = Jsoup.parse(html).select("script:not([src])").joinToString("\n") { it.data() }
        val block = Regex("\\.pagination\\s*\\(\\s*\\{([\\s\\S]*?)\\}\\s*\\)").find(scripts)?.groupValues?.get(1) ?: return null
        fun number(key: String): Int? = Regex("\\b$key\\s*:\\s*(\\d+)").find(block)?.groupValues?.get(1)?.toIntOrNull()
        val total = number("totalData") ?: return null
        val size = number("showData")?.takeIf { it > 0 } ?: return null
        val current = number("current")?.takeIf { it > 0 } ?: return null
        val route = Regex("window\\.location\\.href\\s*=\\s*['\"]([^'\"]*\\?page=)['\"]\\s*\\+\\s*api\\.getCurrent\\(\\)\\s*\\+\\s*['\"]([^'\"]*)['\"]")
            .find(block) ?: return null
        val prefix = route.groupValues[1]
        val suffix = route.groupValues[2]
        val target = origin.resolve("${prefix}1$suffix")
        if (target.scheme !in setOf("http", "https") || target.host != origin.host || target.path != origin.path) return null
        SchoolPagination(total, size, current, baseUrl, prefix, suffix)
    }.getOrNull()

    fun nextPage(html: String, baseUrl: String): String? {
        val document = Jsoup.parse(html, baseUrl)
        val next = document.select("a[href]").firstOrNull {
            it.attr("rel").split(' ').contains("next") || it.text().trim() in setOf("下一页", "下页", "Next", "next", "›", ">")
        } ?: return null
        val url = next.absUrl("href")
        return runCatching {
            val from = URI(baseUrl)
            val target = URI(url)
            url.takeIf { target.host == from.host && target.path == from.path && target.scheme in setOf("http", "https") && it != baseUrl }
        }.getOrNull()
    }

    fun isDetailUrl(url: String, platform: CompetitionPlatform): Boolean = runCatching {
        val uri = URI(url)
        if (uri.scheme !in setOf("http", "https") || uri.host.isNullOrBlank()) return false
        if (uri.host != URI(platform.homeUrl).host) return false
        if (platform == CompetitionPlatform.SCHOOL) {
            return uri.path.trimEnd('/') == "/comp/front/comp/info" && !uri.rawQuery.isNullOrBlank()
        }
        val route = (uri.path + (uri.fragment?.let { "#$it" } ?: "")).trimEnd('/')
        val pathLooksLikeDetail = Regex("(?i)/(?:match|competition|contest|race)(?:/|[-_])(?:[^/?#]+)").containsMatchIn(route) ||
            Regex("(?i)/(?:match|competition|contest|race)(?:info|detail)").containsMatchIn(route)
        val queryDetail = Regex("(?i)(?:^|&)(?:id|matchId|competitionId|contestId)=([^&]+)").containsMatchIn(uri.rawQuery.orEmpty())
        (pathLooksLikeDetail || queryDetail) && !Regex("(?i)/(?:list|index|search)$").containsMatchIn(route)
    }.getOrDefault(false)

    private fun itemScope(anchor: Element): Element {
        var current = anchor
        repeat(3) {
            if (current.tagName() in setOf("li", "article") || current.classNames().any { name ->
                    name.contains("item", ignoreCase = true) || name.contains("card", ignoreCase = true)
                }) return current
            val parent = current.parent() ?: return current
            if (parent.tagName() in setOf("body", "html") || parent.select("a[href]").size > 4) return current
            current = parent
        }
        return current
    }

    private fun String.substringBeforeMetadata(): String {
        val match = metadataStart.find(this) ?: return this
        return substring(0, match.range.first)
    }

    private fun deadlineFrom(text: String): String? {
        val deadlineMarker = Regex("(?:报名|注册)(?:截止|结束)(?:时间|日期)?").find(text)
        if (deadlineMarker != null) {
            date.find(text.substring(deadlineMarker.range.last + 1).take(80))?.value?.let { return it }
        }
        val registrationRange = Regex("报名时间\\s*[:：]?(.{0,100})").find(text)?.groupValues?.get(1)
        if (registrationRange != null) {
            val dates = date.findAll(registrationRange).take(2).map { it.value }.toList()
            if (dates.size == 2 && Regex("至|到|—|~|～").containsMatchIn(registrationRange)) return dates.last()
        }
        return null
    }

    private fun scheduleFrom(text: String): String? {
        val competitionTime = Regex("比赛时间\\s*[:：]?([^主]+)").find(text)?.groupValues?.get(1) ?: return null
        val dates = date.findAll(competitionTime.take(100)).map { it.value }.take(2).toList()
        return dates.takeIf { it.isNotEmpty() }?.joinToString(" 至 ", prefix = "比赛时间：")
    }
}
