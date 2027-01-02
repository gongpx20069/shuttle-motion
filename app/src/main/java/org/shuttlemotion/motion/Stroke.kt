package org.shuttlemotion.motion

import kotlin.math.abs
import kotlin.math.hypot

internal enum class Stroke(val label: String) {
    PUSH("横挥"), LIFT("挑球"), CLEAR("高远"), SMASH("杀球意图"), SOFT("轻放")
}

internal data class Swing(val stroke: Stroke, val direction: Int)

// Shoulder-relative coordinates in shoulder widths. Y is down, depth is towards the phone.
internal data class Arm(
    val ms: Long, val x: Float, val y: Float, val depth: Float,
    val elbowX: Float, val elbowY: Float, val elbowDepth: Float = 0f,
) {
    val reach = hypot(x, y)
    fun travel(from: Arm) = hypot(x - from.x, y - from.y)
}

internal class StrokeDetector {
    private enum class Ready(val label: String) { HIGH("高位架拍"), MID("身前准备"), LOW("低位准备") }
    private var ready: Ready? = null
    val overheadReady: Boolean get() = ready == Ready.HIGH
    private var anchor: Arm? = null
    private var previous: Arm? = null
    private var started: Arm? = null
    private var recoverUntil = 0L
    private var peakSpeed = 0f
    var phase = "身前可直接挥"
        private set
    var speed = 0f
        private set

    fun reset() {
        ready = null
        anchor = null
        previous = null
        started = null
        recoverUntil = 0
        speed = 0f
        phase = "身前可直接挥"
    }

    private fun position(p: Arm) = when {
        p.y < -.35f && p.elbowY < .34f && p.y < p.elbowY - .12f -> Ready.HIGH
        p.y < -.35f -> null
        p.y > .35f -> Ready.LOW
        else -> Ready.MID
    }

    fun update(p: Arm): Swing? {
        val last = previous
        if (last != null && p.ms - last.ms !in 1L..150L) reset()
        val prev = previous ?: p
        previous = p
        if (p.ms < recoverUntil) return null
        val start = anchor ?: p.also { anchor = it }
        val pose = position(p)
        if (ready == null) {
            phase = "身前可直接挥"
            speed = 0f
            if (position(start) == Ready.MID && pose != null && pose != Ready.HIGH && p.ms > start.ms &&
                (p.travel(start) > .12f || p.depth - start.depth > .15f)) {
                ready = Ready.MID
            } else if (pose == null || pose != position(start) || p.travel(start) > .20f) {
                anchor = p
                return null
            } else if (p.ms - start.ms >= 65) {
                ready = pose
                phase = pose.label
                anchor = p
                return null
            } else return null
        }

        val dx = p.x - start.x
        val dy = p.y - start.y
        val forward = p.depth - start.depth
        val elbowTravel = hypot(p.elbowX - start.elbowX, p.elbowY - start.elbowY)
        val extended = p.reach - start.reach > .18f || forward > .22f
        if (started == null) {
            if (p.travel(start) < .13f && forward < .20f) return null
            started = prev
            peakSpeed = 0f
            phase = "${ready?.label} · 引拍"
        }
        val elapsed = p.ms - (started ?: return null).ms
        val step = p.travel(prev) * 1000 / (p.ms - prev.ms).coerceAtLeast(1)
        speed = step
        peakSpeed = maxOf(peakSpeed, step)
        // Raising the elbow into an overhead preparation must not fire an underarm lift.
        val raising = start.elbowY - p.elbowY > .22f && p.elbowY < .34f && dy < -.24f
        if (elapsed > 440 || (ready != Ready.HIGH && (p.y < -.35f || raising))) {
            reset()
            anchor = p
            previous = p
            return null
        }
        if (elapsed < 55) return null
        phase = "${ready?.label} · 挥拍"
        val sweep = dx - (p.elbowX - start.elbowX)
        val press = dy - (p.elbowY - start.elbowY)
        val thrust = forward - (p.elbowDepth - start.elbowDepth)
        val stroke = when (ready) {
            Ready.HIGH -> when {
                dy > .53f && press > .2f && peakSpeed >= 4.2f -> Stroke.SMASH
                dy < -.34f && extended && (elbowTravel > .10f || forward > .22f) -> Stroke.CLEAR
                forward > .46f && extended && abs(dy) < .28f && elbowTravel > .12f -> Stroke.CLEAR
                elapsed >= 125 && dy > .26f && press > .1f && peakSpeed < 4.2f -> Stroke.SOFT
                else -> null
            }
            Ready.MID, Ready.LOW -> when {
                dy < -.48f && p.elbowY > .15f && (extended || abs(dx) > .28f) -> Stroke.LIFT
                abs(dx) > .36f && abs(sweep) > .18f && abs(dy) < .33f -> Stroke.PUSH
                forward > .32f && thrust > .12f && elbowTravel > .08f && abs(dy) < .28f -> Stroke.PUSH
                elapsed >= 110 && peakSpeed < 4.2f &&
                    ((dy > .26f && press > .12f) || (forward > .20f && thrust > .08f && elbowTravel > .06f)) -> Stroke.SOFT
                else -> null
            }
            null -> null
        } ?: return null
        val direction = if (abs(dx) < .28f) 0 else if (dx < 0) 1 else -1
        ready = null
        started = null
        anchor = null
        recoverUntil = p.ms + 260
        phase = "${stroke.label} · 收拍"
        return Swing(stroke, direction)
    }
}
