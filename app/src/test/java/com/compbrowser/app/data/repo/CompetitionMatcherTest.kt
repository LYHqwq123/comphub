package com.compbrowser.app.data.repo

import com.compbrowser.app.data.model.Competition
import com.compbrowser.app.data.model.CompetitionPlatform
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CompetitionMatcherTest {
    @Test fun `never matches competitions from different years`() {
        assertEquals(0.0, CompetitionMatcher.similarity("2026年数学建模竞赛", "2025年数学建模竞赛"), 0.0)
    }

    @Test fun `removes school provincial edition and announcement noise`() {
        val school = "关于举办辽东学院2026年第十一届大学生数学建模大赛校内选拔赛的通知"
        val province = "2026年辽宁省大学生数学建模竞赛"
        assertTrue(CompetitionMatcher.similarity(school, province) >= 0.65)
    }

    @Test fun `does not match titles composed entirely of noise or a short common word`() {
        assertEquals(0.0, CompetitionMatcher.similarity("2026年辽宁省大学生竞赛通知", "2026年全国高校大赛"), 0.0)
        assertEquals(0.0, CompetitionMatcher.similarity("2026年创新大赛", "2026年创新竞赛"), 0.0)
    }

    @Test fun `keeps unrelated competition names apart`() {
        assertTrue(CompetitionMatcher.similarity("2026年大学生数学建模竞赛", "2026年大学生电子商务创新创意创业挑战赛") < 0.65)
    }

    @Test fun `greedy assignment locks highest score one to one`() {
        val provincial = listOf(competition("p1", "2026年计算机设计竞赛", CompetitionPlatform.PROVINCIAL))
        val school = listOf(
            competition("s1", "2026年计算机设计创新大赛", CompetitionPlatform.SCHOOL),
            competition("s2", "2026年计算机设计竞赛", CompetitionPlatform.SCHOOL),
        )
        val result = CompetitionMatcher.match(school, provincial)
        assertEquals(1, result.size)
        assertEquals("s2", result.single().schoolComp.id)
        assertEquals(1.0, result.single().score, 0.0)
    }

    @Test fun `duplicate source URLs do not become duplicate matches`() {
        val school = competition("s1", "2026年计算机设计竞赛", CompetitionPlatform.SCHOOL)
        val provincial = competition("p1", "2026年计算机设计竞赛", CompetitionPlatform.PROVINCIAL)
        assertEquals(1, CompetitionMatcher.match(listOf(school, school), listOf(provincial, provincial)).size)
    }

    @Test fun `uses published schedule year when an archived school title omits it`() {
        val school = competition("s1", "计算机设计竞赛", CompetitionPlatform.SCHOOL)
            .copy(schedule = "比赛时间：2024-01-01 至 2024-02-01")
        val provincial = competition("p1", "2026年计算机设计竞赛", CompetitionPlatform.PROVINCIAL)
        assertTrue(CompetitionMatcher.match(listOf(school), listOf(provincial)).isEmpty())
    }

    private fun competition(id: String, title: String, platform: CompetitionPlatform) =
        Competition(id, title, "${platform.homeUrl}/$id", platform)
}
