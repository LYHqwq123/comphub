package com.compbrowser.app.ui.browser

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BrowserAddressTest {
    @Test fun bareHostGetsHttpsWithoutLosingPathOrQuery() {
        assertEquals("https://example.org/path?q=竞赛", BrowserAddress.normalize("  example.org/path?q=竞赛  "))
    }

    @Test fun localHttpAndIpv6AddressesRemainUsable() {
        assertEquals("http://127.0.0.1:8080/test", BrowserAddress.normalize("http://127.0.0.1:8080/test"))
        assertEquals("https://[::1]:8443/", BrowserAddress.normalize("https://[::1]:8443/"))
    }

    @Test fun dangerousSchemesCredentialsAndMalformedPortsAreRejected() {
        listOf("javascript:alert(1)", "file:///sdcard/secret", "data:text/html,hello", "https://user:pass@example.org/",
            "https://example.org:70000/", "https://example.org:0/", "https://example.org/has space", "").forEach {
            assertNull("Must reject $it", BrowserAddress.normalize(it))
        }
    }
}
