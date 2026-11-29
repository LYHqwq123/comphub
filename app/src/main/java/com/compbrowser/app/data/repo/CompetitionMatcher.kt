package com.compbrowser.app.data.repo

import com.compbrowser.app.data.model.Competition
import com.compbrowser.app.data.model.MatchedCompetition
import java.text.Normalizer
import kotlin.math.max

/** Conservative title matching. A match is a shortcut for checking both registrations, not proof of eligibility. */
object CompetitionMatcher {
    private val year = Regex("20\\d{2}")
    private val edition = Regex("第[0-9〇零一二三四五六七八九十百千万两]+届")
    private val noise = listOf(
        "关于举办", "关于开展", "普通高等学校", "校内选拔赛", "校内选拔", "辽东学院", "辽宁省",
        "实施方案", "大学生", "全国", "高校", "校赛", "省赛", "通知", "大赛", "竞赛",
    ).sortedByDescending(String::length)

    fun normalize(title: String): String {
        var result = Normalizer.normalize(title, Normalizer.Form.NFKC).lowercase()
        result = Regex("20\\d{2}年?").replace(result, "")
        result = edition.replace(result, "")
        noise.forEach { result = result.replace(it, "") }
        return result.replace(Regex("[^\\p{L}\\p{N}]"), "")
    }

    fun similarity(first: String, second: String): Double {
        val firstYears = year.findAll(first).map { it.value }.toSet()
        val secondYears = year.findAll(second).map { it.value }.toSet()
        if (firstYears.isNotEmpty() && secondYears.isNotEmpty() && firstYears != secondYears) return 0.0
        val a = normalize(first)
        val b = normalize(second)
        // Very short residual words (or a title made entirely of boilerplate) are not identities.
        if (a.length < 3 || b.length < 3) return 0.0
        if (a == b) return 1.0
        val ratio = minOf(a.length, b.length).toDouble() / maxOf(a.length, b.length)
        val containment = if (a.contains(b) || b.contains(a)) 0.5 + 0.5 * ratio else 0.0
        return max(containment, 0.65 * bigramDice(a, b) + 0.35 * editSimilarity(a, b))
    }

    fun match(school: List<Competition>, provincial: List<Competition>): List<MatchedCompetition> {
        data class Candidate(val school: Competition, val provincial: Competition, val score: Double)
        val candidates = buildList {
            school.distinctBy { it.url }.forEach { schoolItem ->
                provincial.distinctBy { it.url }.forEach provincialLoop@ { provincialItem ->
                    val schoolYears = competitionYears(schoolItem)
                    val provincialYears = competitionYears(provincialItem)
                    if (schoolYears.isNotEmpty() && provincialYears.isNotEmpty() && schoolYears != provincialYears) return@provincialLoop
                    val score = similarity(schoolItem.title, provincialItem.title)
                    if (score >= 0.65) add(Candidate(schoolItem, provincialItem, score))
                }
            }
        }.sortedWith(compareByDescending<Candidate> { it.score }.thenBy { it.school.id }.thenBy { it.provincial.id })
        val usedSchool = mutableSetOf<String>()
        val usedProvincial = mutableSetOf<String>()
        return buildList {
            for (candidate in candidates) {
                if (candidate.school.url in usedSchool || candidate.provincial.url in usedProvincial) continue
                usedSchool += candidate.school.url
                usedProvincial += candidate.provincial.url
                add(MatchedCompetition(candidate.provincial.title, candidate.school, candidate.provincial, candidate.score))
            }
        }
    }

    private fun competitionYears(item: Competition): Set<String> {
        val titleYears = year.findAll(item.title).map { it.value }.toSet()
        if (titleYears.isNotEmpty()) return titleYears
        // The school archive includes years of editions whose titles omit a year. Their actual
        // published competition period prevents an old edition being matched to this year's API.
        return year.findAll(item.schedule ?: item.deadline.orEmpty()).map { it.value }.toSet()
    }

    private fun bigramDice(a: String, b: String): Double {
        fun grams(value: String) = value.windowed(2).groupingBy { it }.eachCount()
        val first = grams(a)
        val second = grams(b)
        val common = first.entries.sumOf { (gram, count) -> minOf(count, second[gram] ?: 0) }
        return 2.0 * common / (a.length + b.length - 2)
    }

    private fun editSimilarity(a: String, b: String): Double {
        var previous = IntArray(b.length + 1) { it }
        for (i in a.indices) {
            val current = IntArray(b.length + 1)
            current[0] = i + 1
            for (j in b.indices) {
                current[j + 1] = minOf(current[j] + 1, previous[j + 1] + 1, previous[j] + if (a[i] == b[j]) 0 else 1)
            }
            previous = current
        }
        return 1.0 - previous[b.length].toDouble() / maxOf(a.length, b.length)
    }
}
