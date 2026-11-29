package com.compbrowser.app.ui.browser

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DownloadNamesTest {
    @Test fun rfc5987WinsOverAsciiFallbackAndPreservesPlus() {
        assertEquals("申报书+附件.pdf", DownloadNames.resolve(
            "https://example.org/download", "attachment; filename=download.bin; filename*=UTF-8''%E7%94%B3%E6%8A%A5%E4%B9%A6+%E9%99%84%E4%BB%B6.pdf", "application/pdf"))
    }

    @Test fun quotedFilenameCanContainSemicolon() {
        assertEquals("报名;材料.docx", DownloadNames.resolve(
            "https://example.org/download", "attachment; FILENAME=\"报名;材料.docx\"", null))
    }

    @Test fun percentEncodedPathIsDecodedWithoutChangingPlus() {
        assertEquals("比赛+A.zip", DownloadNames.resolve("https://example.org/%E6%AF%94%E8%B5%9B+A.zip?ticket=1", null, null))
    }

    @Test fun unsafePathsAndControlCharactersCannotEscapeDownloads() {
        val name = DownloadNames.resolve("https://example.org/", "attachment; filename=\"../../模板\u0000.pdf\"", null)
        assertFalse(name.contains('/'))
        assertFalse(name.contains('\\'))
        assertFalse(name.contains('\u0000'))
        assertTrue(name.endsWith(".pdf"))
    }

    @Test fun malformedPercentEscapeAndMimeFallbackDoNotThrow() {
        assertEquals("通知%ZZ.pdf", DownloadNames.resolve("https://example.org/", "attachment; filename=通知%ZZ.pdf", null))
        assertEquals("比赛附件.pdf", DownloadNames.resolve("blob:https://example.org/id", null, "application/pdf"))
    }

    @Test fun longFilenamePreservesShortExtension() {
        val name = DownloadNames.sanitize("材料".repeat(200) + ".docx")
        assertTrue(name.length <= 140)
        assertTrue(name.toByteArray(Charsets.UTF_8).size <= 240)
        assertTrue(name.endsWith(".docx"))
    }
}
