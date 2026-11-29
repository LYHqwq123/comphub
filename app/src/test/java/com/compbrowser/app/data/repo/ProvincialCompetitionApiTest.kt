package com.compbrowser.app.data.repo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.IOException
import java.time.LocalDateTime

class ProvincialCompetitionApiTest {
    @Test fun `parses captured public API records and preserves server pagination total`() {
        val json = requireNotNull(javaClass.getResourceAsStream("/fixtures/provincial-query-ongoing.json"))
            .bufferedReader().use { it.readText() }
        val page = ProvincialCompetitionApi.parse(json, LocalDateTime.of(2026, 11, 15, 0, 0))
        assertEquals(90, page.total)
        assertEquals(3, page.competitions.size)
        val first = page.competitions.first()
        assertEquals("2026年第一届辽宁省大学生外语综合技能创新挑战赛", first.title)
        assertEquals("https://cxcy.upln.cn/match/details?comId=178860d2256a6b34d3f2b4b5b9a9b2bd", first.url)
        assertNull(first.deadline)
        assertEquals("比赛时间：2026-11-08 00:00:00 至 2026-11-14 23:59:59", first.schedule)
        assertEquals("已结束", first.status)
        assertTrue(CompetitionPageParser.isDetailUrl(first.url, first.platform))
    }

    @Test(expected = IOException::class) fun `does not disguise an API login failure as an empty competition list`() {
        ProvincialCompetitionApi.parse("""{"success":false,"message":"请先登录","code":401}""")
    }

    @Test(expected = IOException::class) fun `reports changed response shape`() {
        ProvincialCompetitionApi.parse("""{"success":true,"result":{"data":[]}}""")
    }

    @Test(expected = IOException::class) fun `does not assume an unpaginated result when total is missing`() {
        ProvincialCompetitionApi.parse("""{"success":true,"result":{"records":[]}}""")
    }

    @Test(expected = IOException::class) fun `rejects contradictory pagination metadata`() {
        ProvincialCompetitionApi.parse("""{"success":true,"result":{"records":[{"id":"abc","name":"数学建模竞赛"}],"total":0}}""")
    }

    @Test fun `keeps an existing title year without duplicating it`() {
        val page = ProvincialCompetitionApi.parse("""
            {"success":true,"result":{"records":[{"id":"abc","name":"2026年数学建模竞赛","year":"2026"}],"total":1}}
        """.trimIndent())
        assertEquals("2026年数学建模竞赛", page.competitions.single().title)
    }
}
