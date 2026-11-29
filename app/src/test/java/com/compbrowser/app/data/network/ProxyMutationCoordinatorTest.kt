package com.compbrowser.app.data.network

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.*
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ProxyMutationCoordinatorTest {
    private val direct = ProxySettings()
    private val enabled = direct.copy(enabled = true)

    @Test fun `apply succeeds only after the driver acknowledges the override`() = runTest {
        val acknowledgement = CompletableDeferred<Unit>()
        val coordinator = ProxyMutationCoordinator { acknowledgement.await() }
        val operation = async { coordinator.apply(enabled) }
        runCurrent()
        assertFalse(operation.isCompleted)
        acknowledgement.complete(Unit)
        assertTrue(operation.await().isSuccess)
    }

    @Test fun `concurrent changes cannot pass an outstanding override`() = runTest {
        val acknowledgement = CompletableDeferred<Unit>()
        val configured = mutableListOf<ProxySettings>()
        val coordinator = ProxyMutationCoordinator {
            configured += it
            if (it.enabled) acknowledgement.await()
        }
        val first = async { coordinator.apply(enabled) }
        val second = async { coordinator.apply(direct) }
        runCurrent()
        assertEquals(listOf(enabled), configured)
        assertFalse(second.isCompleted)
        acknowledgement.complete(Unit)
        assertTrue(first.await().isSuccess)
        assertTrue(second.await().isSuccess)
        assertEquals(listOf(enabled, direct), configured)
    }

    @Test fun `cancellation waits for the pending change then restores the previous committed state`() = runTest {
        val acknowledgement = CompletableDeferred<Unit>()
        val configured = mutableListOf<ProxySettings>()
        val next = enabled.copy(port = 7890)
        val coordinator = ProxyMutationCoordinator {
            configured += it
            if (it == next) acknowledgement.await()
        }
        assertTrue(coordinator.apply(enabled).isSuccess)
        val operation = launch { coordinator.apply(next) }
        runCurrent()
        operation.cancel()
        runCurrent()
        assertEquals(listOf(enabled, next), configured)
        assertFalse(operation.isCompleted)
        acknowledgement.complete(Unit)
        operation.join()
        assertTrue(operation.isCancelled)
        assertEquals(listOf(enabled, next, enabled), configured)
    }

    @Test fun `a cancelled waiter never mutates the override`() = runTest {
        val acknowledgement = CompletableDeferred<Unit>()
        val configured = mutableListOf<ProxySettings>()
        val coordinator = ProxyMutationCoordinator {
            configured += it
            acknowledgement.await()
        }
        val first = async { coordinator.apply(enabled) }
        runCurrent()
        val waiter = launch { coordinator.apply(direct) }
        runCurrent()
        waiter.cancel()
        waiter.join()
        acknowledgement.complete(Unit)
        assertTrue(first.await().isSuccess)
        assertEquals(listOf(enabled), configured)
    }

    @Test fun `failed changes restore the committed state and release the lock`() = runTest {
        val configured = mutableListOf<ProxySettings>()
        val coordinator = ProxyMutationCoordinator {
            configured += it
            if (it.enabled) throw IllegalStateException("provider rejected endpoint")
        }
        val failed = coordinator.apply(enabled)
        assertTrue(failed.isFailure)
        assertEquals("provider rejected endpoint", failed.exceptionOrNull()?.message)
        assertEquals(listOf(enabled, direct), configured)
        assertTrue(coordinator.apply(direct).isSuccess)
    }

    @Test fun `invalid endpoints never reach the driver`() = runTest {
        var modifications = 0
        val coordinator = ProxyMutationCoordinator { modifications++ }
        assertTrue(coordinator.apply(enabled.copy(port = 0)).isFailure)
        assertEquals(0, modifications)
    }
}
