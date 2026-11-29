package com.compbrowser.app.data.repo

import com.compbrowser.app.data.model.Competition
import com.compbrowser.app.data.model.CompetitionPlatform
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

data class ProvincialCompetitionPage(val competitions: List<Competition>, val total: Int)

/**
 * Verified against the platform's public scripts on 2026-11-15:
 * /js/app.6230d9a3.js: API_BASE_URL = https://cxcy.upln.cn/provincial
 * /js/chunk-0d59db06.473e0bfe.js: queryOngoing, code=3 (all), /match/details?comId=id
 * The b65a list mixin uses pageNo/pageSize, with result.records and result.total.
 */
object ProvincialCompetitionApi {
    const val ENDPOINT = "https://cxcy.upln.cn/provincial/match/competition/queryOngoing"
    private val timeFormat = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")

    fun parse(json: String, now: LocalDateTime = LocalDateTime.now(ZoneId.of("Asia/Shanghai"))): ProvincialCompetitionPage {
        val root = JSONObject(json)
        if (!root.optBoolean("success")) throw IOException(root.optString("message", "省赛接口返回失败").take(120))
        val result = root.optJSONObject("result") ?: throw IOException("省赛列表接口结构已变化")
        val records = result.optJSONArray("records") ?: throw IOException("省赛列表未包含 records")
        val total = result.optInt("total", -1)
        if (total < 0 || total < records.length()) throw IOException("省赛接口未返回有效分页总数")
        val items = buildList {
            for (i in 0 until records.length()) {
                val row = records.optJSONObject(i) ?: continue
                val id = row.optString("id").takeIf { it.isNotBlank() && it != "null" } ?: continue
                val rawTitle = row.optString("name").trim().takeIf { it.isNotBlank() && it != "null" } ?: continue
                val year = row.optString("year").takeIf { Regex("20\\d{2}").matches(it) }
                val title = if (year != null && !Regex("20\\d{2}").containsMatchIn(rawTitle)) "${year}年$rawTitle" else rawTitle
                val end = row.optString("endTime").takeUnless { it.isBlank() || it == "null" }
                val start = row.optString("startTime").takeUnless { it.isBlank() || it == "null" }
                val startTime = start?.let { runCatching { LocalDateTime.parse(it, timeFormat) }.getOrNull() }
                val endTime = end?.let { runCatching { LocalDateTime.parse(it, timeFormat) }.getOrNull() }
                val status = when {
                    endTime != null && now.isAfter(endTime) -> "已结束"
                    startTime != null && now.isBefore(startTime) -> "未开始"
                    startTime != null && endTime != null -> "进行中"
                    else -> null
                }
                add(Competition(
                    id = "provincial:$id",
                    title = title,
                    url = "https://cxcy.upln.cn/match/details?comId=${URLEncoder.encode(id, "UTF-8")}",
                    platform = CompetitionPlatform.PROVINCIAL,
                    status = status,
                    schedule = listOfNotNull(start, end).takeIf { it.isNotEmpty() }?.joinToString(" 至 ", prefix = "比赛时间："),
                ))
            }
        }.distinctBy { it.url }
        return ProvincialCompetitionPage(items, total)
    }
}
