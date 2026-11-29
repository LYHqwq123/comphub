package com.compbrowser.app.data.repo

import com.compbrowser.app.data.model.CompetitionPlatform
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CompetitionPageParserTest {
    private val school = CompetitionPlatform.SCHOOL
    private val provincial = CompetitionPlatform.PROVINCIAL

    @Test fun `extracts actual school detail links and separates card metadata`() {
        // Shape based on the public school list, not a backend endpoint invented by the app.
        val html = """
            <nav><a href="/comp/front/comp/list">双创竞赛</a></nav>
            <ul><li><a href="/comp/front/comp/info?id=820">
              <h3>辽东学院2026年第九届高校机器人创意大赛校赛</h3>
              <p>比赛时间：2026.04.18至2026.04.20</p><p>主办方：东北大学</p>
            </a></li></ul>
        """.trimIndent()
        val result = CompetitionPageParser.parse(html, school.homeUrl, school)
        assertEquals(1, result.size)
        assertEquals("辽东学院2026年第九届高校机器人创意大赛校赛", result.single().title)
        assertEquals("https://sc.liaodongu.edu.cn/comp/front/comp/info?id=820", result.single().url)
        assertNull(result.single().deadline)
        assertEquals("比赛时间：2026.04.18 至 2026.04.20", result.single().schedule)
    }

    @Test fun `recognizes hash router details and rejects navigation labels`() {
        val html = """
            <a href="#/match/detail/42"><div class="title">2026年大学生数学建模竞赛</div><p>报名截止：2026-10-23 报名中</p></a>
            <a href="/match/list">全部赛事</a><a href="/match/42">查看详情</a>
        """.trimIndent()
        val result = CompetitionPageParser.parse(html, provincial.homeUrl, provincial)
        assertEquals(1, result.size)
        assertEquals("2026-10-23", result.single().deadline)
        assertEquals("报名中", result.single().status)
    }

    @Test fun `never treats a login page as a competition list`() {
        assertTrue(CompetitionPageParser.parse("<form><input name='user'><a href='/login'>登录</a></form>", school.homeUrl, school).isEmpty())
    }

    @Test fun `detail URLs must belong to exact platform host`() {
        assertFalse(CompetitionPageParser.isDetailUrl("https://sc.liaodongu.edu.cn.evil.test/comp/front/comp/info?id=820", school))
        assertFalse(CompetitionPageParser.isDetailUrl("javascript:alert(1)", provincial))
        assertFalse(CompetitionPageParser.isDetailUrl("https://other.test/match/1", provincial))
        assertTrue(CompetitionPageParser.isDetailUrl("https://cxcy.upln.cn/match/123", provincial))
    }

    @Test fun `follows only same-origin same-list next-page URLs`() {
        assertEquals("${school.homeUrl}?page=2", CompetitionPageParser.nextPage("<a rel='next' href='?page=2'>下一页</a>", school.homeUrl))
        assertNull(CompetitionPageParser.nextPage("<a rel='next' href='https://other.test/list?page=2'>下一页</a>", school.homeUrl))
        assertNull(CompetitionPageParser.nextPage("<a rel='next' href='/login'>下一页</a>", school.homeUrl))
    }

    @Test fun `uses only JSON URLs advertised by the actual page`() {
        val html = """<link type="application/json" href="/feed.json"><div data-api="https://evil.test/items"></div>"""
        assertEquals(listOf("https://cxcy.upln.cn/feed.json"), CompetitionPageParser.advertisedJsonUrls(html, provincial.homeUrl))
    }

    @Test fun `competition closing date is never substituted for registration deadline`() {
        val item = CompetitionPageParser.fromFields(
            "2026年数学建模竞赛", "https://cxcy.upln.cn/match/123",
            "比赛截止时间：2026-10-01 比赛时间：2026-09-01至2026-10-01", provincial,
        )!!
        assertNull(item.deadline)
        assertEquals("比赛时间：2026-09-01 至 2026-10-01", item.schedule)
    }

    @Test fun `parses captured school paginator with all 303 records across 44 pages`() {
        val html = requireNotNull(javaClass.getResourceAsStream("/fixtures/school-list.html"))
            .bufferedReader().use { it.readText() }
        val pagination = requireNotNull(CompetitionPageParser.schoolPagination(html, school.homeUrl))
        assertEquals(303, pagination.total)
        assertEquals(7, pagination.pageSize)
        assertEquals(1, pagination.current)
        assertEquals(44, pagination.pages)
        assertEquals("${school.homeUrl}?page=44&title=", pagination.urlFor(44))
        val items = CompetitionPageParser.parse(html, school.homeUrl, school)
        assertEquals(7, items.size)
        assertTrue(items.all { it.schedule != null && it.deadline == null })
    }

    @Test fun `rejects a paginator that redirects to another origin`() {
        val html = """
            <script>$('#pagelist').pagination({totalData:303, showData:7, current:1,
            callback:function(api){window.location.href='https://evil.test/comp/front/comp/list?page='+api.getCurrent()+'&title=';}});</script>
        """.trimIndent()
        assertNull(CompetitionPageParser.schoolPagination(html, school.homeUrl))
    }
}
