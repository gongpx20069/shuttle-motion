package org.shuttlemotion

import kotlin.math.abs

internal enum class Stroke { PUSH, LIFT, SMASH }
internal enum class Feed { NET_HIGH, NET_LOW, OVERHEAD }

internal fun Feed.accepts(stroke: Stroke) = when (this) {
    Feed.NET_HIGH -> stroke == Stroke.PUSH
    Feed.NET_LOW -> stroke == Stroke.LIFT
    Feed.OVERHEAD -> stroke == Stroke.SMASH
}

// Position relative to the hitting shoulder, in shoulder widths; Y increases downwards.
internal data class Wrist(val x: Float, val y: Float, val ms: Long)

internal class StrokeDetector {
    private val samples = ArrayDeque<Wrist>()
    private var lastStroke = -500L

    fun reset() = samples.clear()

    fun update(point: Wrist): Stroke? {
        val last = samples.lastOrNull()
        if (last != null && point.ms - last.ms !in 1L..100L) reset()
        samples.addLast(point)
        while (point.ms - samples.first().ms > 180) samples.removeFirst()
        val start = samples.first()
        if (point.ms - lastStroke < 500 || point.ms - start.ms < 65) return null

        val dx = abs(point.x - start.x)
        val dy = point.y - start.y
        val stroke = when {
            start.y < -.35f && dy > .60f -> Stroke.SMASH
            start.y > .20f && dy < -.60f -> Stroke.LIFT
            abs(start.y) < .55f && abs(dy) < .28f && dx > .55f -> Stroke.PUSH
            else -> return null
        }
        lastStroke = point.ms
        reset()
        return stroke
    }
}
