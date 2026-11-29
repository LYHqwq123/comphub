package com.compbrowser.app.data.network

import okhttp3.Request
import okhttp3.Dns
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URI
import java.util.concurrent.TimeUnit

class RoutingPolicyTest {
    private val enabled = ProxySettings(enabled = true)

    @Test fun `school is the only proxied site including subdomains and case normalization`() {
        listOf(
            "https://sc.liaodongu.edu.cn/comp/front/comp/list",
            "http://SC.LIAODONGU.EDU.CN/path",
            "https://attachments.sc.liaodongu.edu.cn/file.pdf",
            "https://sc.liaodongu.edu.cn./file",
        ).forEach { assertTrue(it, RoutingPolicy.shouldProxy(it, enabled)) }
    }

    @Test fun `province WeChat third parties and lookalike domains always remain direct`() {
        listOf(
            "https://cxcy.upln.cn/match",
            "https://files.cxcy.upln.cn/a.pdf",
            "https://open.weixin.qq.com/connect/qrconnect",
            "https://qq.com/",
            "https://pan.baidu.com/",
            "http://127.0.0.1:7890/",
            "https://sc.liaodongu.edu.cn.attacker.example/",
            "https://not-sc.liaodongu.edu.cn/",
            "https://sc.liaodongu.edu.cn@attacker.example/",
            "https://attacker.example/?redirect=sc.liaodongu.edu.cn",
            "weixin://sc.liaodongu.edu.cn/",
            "not a URL",
        ).forEach { assertFalse(it, RoutingPolicy.shouldProxy(it, enabled)) }
    }

    @Test fun `disabled setting routes even school directly regardless of system proxy`() {
        val selector = SchoolProxySelector(enabled.copy(enabled = false))
        assertEquals(listOf(Proxy.NO_PROXY), selector.select(URI("https://${RoutingPolicy.SCHOOL_HOST}")))
    }

    @Test fun `selector recomputes route for each origin`() {
        val settings = enabled.copy(scheme = "http", host = "127.0.0.1", port = 7890)
        val selector = SchoolProxySelector(settings)
        val schoolProxy = selector.select(URI("https://${RoutingPolicy.SCHOOL_HOST}/" )).single()
        assertEquals(Proxy.Type.HTTP, schoolProxy.type())
        assertEquals(7890, (schoolProxy.address() as InetSocketAddress).port)
        assertEquals(listOf(Proxy.NO_PROXY), selector.select(URI("https://${RoutingPolicy.PROVINCIAL_HOST}/")))
    }

    @Test fun `redirect from proxied school reaches province directly and strips school credentials`() {
        MockWebServer().use { proxy ->
            MockWebServer().use { province ->
                proxy.start()
                province.start()
                proxy.enqueue(MockResponse().setResponseCode(302).addHeader(
                    "Location", "http://${RoutingPolicy.PROVINCIAL_HOST}:${province.port}/attachment.docx",
                ))
                province.enqueue(MockResponse().setBody("document bytes"))
                val client = RoutingPolicy.client(
                    enabled.copy(scheme = "http", host = "127.0.0.1", port = proxy.port),
                ).newBuilder()
                    .dns(object : Dns {
                        override fun lookup(hostname: String): List<InetAddress> =
                            listOf(InetAddress.getByName("127.0.0.1"))
                    })
                    .readTimeout(3, TimeUnit.SECONDS)
                    .build()
                val request = Request.Builder()
                    .url("http://${RoutingPolicy.SCHOOL_HOST}/download")
                    .header("Cookie", "school_session=secret")
                    .header("Authorization", "Bearer secret")
                    .build()
                client.newCall(request).execute().use { response ->
                    assertEquals("document bytes", response.body!!.string())
                }
                val initial = proxy.takeRequest(2, TimeUnit.SECONDS)!!
                assertEquals("school_session=secret", initial.getHeader("Cookie"))
                val redirected = province.takeRequest(2, TimeUnit.SECONDS)!!
                assertEquals("/attachment.docx", redirected.path)
                assertNull(redirected.getHeader("Cookie"))
                assertNull(redirected.getHeader("Authorization"))
                assertEquals(1, proxy.requestCount)
            }
        }
    }

    @Test fun `same origin redirects retain the login cookie`() {
        MockWebServer().use { server ->
            server.start()
            server.enqueue(MockResponse().setResponseCode(302).addHeader("Location", "/final"))
            server.enqueue(MockResponse().setBody("ok"))
            RoutingPolicy.client(ProxySettings()).newCall(
                Request.Builder().url(server.url("/start"))
                    .header("Cookie", "session=keep").build(),
            ).execute().use { assertEquals("ok", it.body!!.string()) }
            assertEquals("session=keep", server.takeRequest().getHeader("Cookie"))
            assertEquals("session=keep", server.takeRequest().getHeader("Cookie"))
        }
    }

    @Test fun `proxy endpoint validation supports IPv6 and rejects embedded URLs and invalid ports`() {
        assertEquals("socks5://[::1]:10808", enabled.copy(host = "[::1]").proxyUrl)
        assertNull(enabled.copy(host = "[::1]").validationError())
        assertEquals("socks5://127.0.0.1:10808", enabled.copy(scheme = "SOCKS").proxyUrl)
        assertNotNull(enabled.copy(host = "http://127.0.0.1").validationError())
        assertNotNull(enabled.copy(host = "127.0.0.1:7890").validationError())
        assertNotNull(enabled.copy(port = 0).validationError())
        assertNotNull(enabled.copy(port = 65536).validationError())
        assertNotNull(enabled.copy(scheme = "https").validationError())
    }
}
