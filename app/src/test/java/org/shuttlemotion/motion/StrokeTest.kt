package org.shuttlemotion.motion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StrokeTest {
    private val high = Arm(0, .3f, -.65f, 0f, .4f, .1f)
    private val low = Arm(0, .2f, .8f, 0f, .3f, .55f)

    private fun prepare(p: Arm) = StrokeDetector().apply {
        assertNull(update(p))
        assertNull(update(p.copy(ms = 75)))
    }

    @Test fun overheadIntentStartsAfterStablePreparationAndEndsOnReleaseOrLoss() {
        val detector = StrokeDetector()
        detector.update(high)
        assertEquals(false, detector.overheadReady)
        detector.update(high.copy(ms = 80))
        assertEquals(true, detector.overheadReady)
        detector.update(high.copy(ms = 120, y = -.41f))
        assertEquals(true, detector.overheadReady)
        detector.update(high.copy(ms = 165, y = .12f))
        assertEquals(false, detector.overheadReady)
        val lost = prepare(high)
        lost.reset()
        assertEquals(false, lost.overheadReady)
        assertEquals(false, prepare(low).overheadReady)
    }

    @Test fun raisingArmAndHoldingItIsNotALift() {
        val detector = prepare(low)
        assertNull(detector.update(low.copy(ms = 145, y = .18f, elbowY = .29f)))
        assertNull(detector.update(high.copy(ms = 210)))
        assertNull(detector.update(high.copy(ms = 290)))
        assertEquals(Swing(Stroke.SMASH, 0), detector.update(high.copy(ms = 370, y = .15f)))
        assertNull(detector.update(low.copy(ms = 460)))
        assertNull(detector.update(high.copy(ms = 540)))
    }

    @Test fun overheadPreparationSupportsClearAndControlledDrop() {
        val clear = prepare(high)
        assertEquals(Swing(Stroke.CLEAR, 1), clear.update(high.copy(ms = 165, x = -.15f, y = -1.24f, elbowY = -.2f)))
        val drop = prepare(high)
        assertNull(drop.update(high.copy(ms = 140, y = -.48f)))
        assertEquals(Swing(Stroke.SOFT, 0), drop.update(high.copy(ms = 225, y = -.25f)))
    }

    @Test fun lowElbowAllowsLiftAndMirroredHorizontalShots() {
        assertEquals(Swing(Stroke.LIFT, 0), prepare(low).update(low.copy(ms = 160, y = .12f, depth = .36f)))
        assertNull(prepare(low).update(low.copy(ms = 160, y = .12f)))
        val mid = low.copy(y = .1f)
        assertEquals(Swing(Stroke.PUSH, -1), prepare(mid).update(mid.copy(ms = 160, x = .85f)))
    }

    @Test fun compactFrontDriveNeedsNoHoldButWholeArmDriftIsIgnored() {
        val front = high.copy(y = .05f, elbowY = .25f)
        val detector = StrokeDetector()
        assertNull(detector.update(front))
        assertEquals(Swing(Stroke.PUSH, -1), detector.update(front.copy(ms = 75, x = .72f, elbowX = .48f)))
        detector.reset()
        assertNull(detector.update(front))
        assertNull(detector.update(front.copy(ms = 75, x = .72f, elbowX = .82f)))
        assertNull(prepare(high).update(high.copy(ms = 155, y = .05f, elbowY = .8f)))
    }

    @Test fun noOverheadSwingWithoutPreparationOrAfterTrackingGap() {
        val detector = StrokeDetector()
        assertNull(detector.update(high))
        assertNull(detector.update(low.copy(ms = 75)))
        assertNull(prepare(high).update(low.copy(ms = 500)))
        val reset = prepare(high)
        reset.reset()
        assertNull(reset.update(low.copy(ms = 165)))
    }
}
