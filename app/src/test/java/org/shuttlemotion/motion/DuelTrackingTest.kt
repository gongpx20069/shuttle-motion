package org.shuttlemotion.motion

import org.junit.Assert.*
import org.junit.Test

class DuelTrackingTest {
    @Test fun mirroredSlotsIgnoreDetectionOrderAndRejectOverlap() {
        assertEquals(listOf(1, 0), duelSlots(listOf(.2f, .8f)))
        assertEquals(listOf(0, 1), duelSlots(listOf(.8f, .2f)))
        assertEquals(listOf(null, 0), duelSlots(listOf(.2f)))
        assertEquals(listOf(null, null), duelSlots(listOf(.6f, .8f)))
        assertEquals(listOf(null, null), duelSlots(listOf(.49f, .51f)))
    }

    @Test fun briefDropoutDoesNotRestartCountdownButLeavingDoes() {
        val presence = DuelPresence()
        assertFalse(presence.update(true, 0))
        assertTrue(presence.update(true, 500))
        assertFalse(presence.update(false, 700))
        assertTrue(presence.ready)
        assertTrue(presence.update(false, 1000))
        assertFalse(presence.ready)
        assertFalse(presence.update(true, 1200))
        assertTrue(presence.update(true, 1700))
    }
}
