package com.compbrowser.app.data.model

enum class CompetitionPlatform(val homeUrl: String) {
    SCHOOL("https://sc.liaodongu.edu.cn/comp/front/comp/list"),
    PROVINCIAL("https://cxcy.upln.cn/match"),
}

data class Competition(
    val id: String,
    val title: String,
    val url: String,
    val platform: CompetitionPlatform,
    val deadline: String? = null,
    val status: String? = null,
    val schedule: String? = null,
)

data class MatchedCompetition(
    val displayTitle: String,
    val schoolComp: Competition,
    val provincialComp: Competition,
    val score: Double,
)

data class CompetitionLoadResult(
    val competitions: List<Competition>,
    val fromCache: Boolean = false,
    val message: String? = null,
)
