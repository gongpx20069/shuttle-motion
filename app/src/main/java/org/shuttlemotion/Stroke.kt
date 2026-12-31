package org.shuttlemotion

import kotlin.math.abs

internal enum class Stroke { PUSH, LIFT, SMASH, SOFT }
internal data class Swing(val stroke: Stroke, val direction: Int)

// Position relative to the hitting shoulder, in shoulder widths; Y increases downwards.
internal data class Wrist(val x: Float, val y: Float, val ms: Long)

internal class StrokeDetector {
    private val samples = ArrayDeque<Wrist>()
    private var lastStroke = -500L

    fun reset() = samples.clear()

    fun update(point: Wrist): Swing? {
        val last = samples.lastOrNull()
        if (last != null && point.ms - last.ms !in 1L..100L) reset()
        samples.addLast(point)
        while (point.ms - samples.first().ms > 180) samples.removeFirst()
        val start = samples.first()
        if (point.ms - lastStroke < 350 || point.ms - start.ms < 65) return null

        val dx = abs(point.x - start.x)
        val dy = point.y - start.y
        val stroke = when {
            start.y < -.35f && dy > .60f -> Stroke.SMASH
            start.y > .20f && dy < -.60f -> Stroke.LIFT
            abs(start.y) < .55f && abs(dy) < .28f && dx > .55f -> Stroke.PUSH
            point.ms - start.ms >= 130 && dy in .32f.. .60f && dx < .30f -> Stroke.SOFT
            else -> return null
        }
        lastStroke = point.ms
        reset()
        // Camera landmarks are unmirrored; use the direction seen in the selfie preview.
        val direction = if (dx < .30f) 0 else if (point.x < start.x) 1 else -1
        return Swing(stroke, direction)
    }
}
