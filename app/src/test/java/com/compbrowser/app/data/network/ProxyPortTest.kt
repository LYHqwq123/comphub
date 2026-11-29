package com.compbrowser.app.data.network

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.InetAddress
import java.net.ServerSocket

class ProxyPortTest {
    @Test fun `an open local proxy port is reachable without requesting any platform`() = runBlocking {
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            assertTrue(ProxyManager.testPortReachable("127.0.0.1", server.localPort))
        }
    }

    @Test fun `a stopped local proxy client is reported unreachable`() = runBlocking {
        val closedPort = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { it.localPort }
        assertFalse(ProxyManager.testPortReachable("127.0.0.1", closedPort))
    }

    @Test fun `invalid endpoints are rejected without a socket request`() = runBlocking {
        assertFalse(ProxyManager.testPortReachable("", 10808))
        assertFalse(ProxyManager.testPortReachable("127.0.0.1", 0))
        assertFalse(ProxyManager.testPortReachable("127.0.0.1", 65536))
        assertFalse(ProxyManager.testPortReachable("127.0.0.1", 10808, 0))
    }
}
