package org.shuttlemotion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StrokeTest {
    @Test fun distinguishesThreePracticeGestures() {
        assertEquals(Stroke.PUSH, stroke(Wrist(0f, 0f, 0), Wrist(-.7f, .05f, 80)))
        assertEquals(Stroke.LIFT, stroke(Wrist(0f, .55f, 0), Wrist(.15f, -.25f, 80)))
        assertEquals(Stroke.SMASH, stroke(Wrist(0f, -.75f, 0), Wrist(.1f, 0f, 80)))
    }

    @Test fun ignoresStaleTrackingAndSmallMovements() {
        assertNull(stroke(Wrist(0f, -.75f, 0), Wrist(.1f, 0f, 300)))
        assertNull(stroke(Wrist(0f, -.75f, 0), Wrist(.05f, -.65f, 80)))
    }

    @Test fun followThroughDoesNotDoubleFire() {
        val detector = StrokeDetector()
        detector.update(Wrist(0f, 0f, 0))
        assertEquals(Swing(Stroke.PUSH, -1), detector.update(Wrist(.7f, 0f, 80)))
        detector.update(Wrist(0f, 0f, 160))
        assertNull(detector.update(Wrist(-.7f, 0f, 240)))
    }

    @Test fun slowShortDescentIsSoftButFastStartDoesNotPreemptSmash() {
        val detector = StrokeDetector()
        detector.update(Wrist(0f, -.8f, 0))
        assertNull(detector.update(Wrist(0f, -.42f, 75)))
        assertEquals(Swing(Stroke.SOFT, 0), detector.update(Wrist(0f, -.35f, 155)))
        detector.update(Wrist(0f, -.8f, 600))
        assertNull(detector.update(Wrist(0f, -.42f, 675)))
        assertEquals(Swing(Stroke.SMASH, 1), detector.update(Wrist(-.4f, 0f, 740)))
    }

    private fun stroke(start: Wrist, end: Wrist): Stroke? =
        StrokeDetector().apply { update(start) }.update(end)?.stroke
}
