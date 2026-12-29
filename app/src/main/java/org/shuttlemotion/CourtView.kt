package org.shuttlemotion

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import android.graphics.Typeface
import android.os.SystemClock
import android.view.View
import kotlin.math.min
import kotlin.math.sin

internal class CourtView(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val court = Path()
    private val dark = Color.rgb(9, 24, 32)
    private val mint = Color.rgb(173, 246, 214)
    private val white = Color.rgb(232, 247, 240)
    private val subtle = Color.rgb(163, 199, 193)
    private val amber = Color.rgb(255, 195, 106)
    private val ui = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    private val backdrop = LinearGradient(0f, 0f, 0f, 450f, Color.rgb(23, 55, 62), dark, Shader.TileMode.CLAMP)
    private var feed = Feed.NET_HIGH
    private var feedStart = SystemClock.uptimeMillis()
    private var outcomeAt = 0L
    private var good = false
    private var feedback = ""
    private var earlyUntil = 0L
    private var score = 0
    private var attempts = 0

    fun stroke(stroke: Stroke) {
        val now = SystemClock.uptimeMillis()
        if (outcomeAt != 0L) return
        val elapsed = now - feedStart
        when {
            elapsed < WINDOW_START -> earlyUntil = now + 450
            elapsed > WINDOW_END -> finish(now, false, "Too late")
            feed.accepts(stroke) -> finish(now, true, "Clean return")
            else -> finish(now, false, "Wrong stroke")
        }
        invalidate()
    }

    private fun finish(now: Long, hit: Boolean, label: String) {
        outcomeAt = now
        good = hit
        feedback = label
        attempts++
        if (hit) score++
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val now = SystemClock.uptimeMillis()
        if (outcomeAt != 0L && now - outcomeAt >= 1200) {
            feed = Feed.entries[attempts % Feed.entries.size]
            feedStart = now
            outcomeAt = 0L
        }
        val elapsed = now - feedStart
        if (elapsed > WINDOW_END && outcomeAt == 0L) finish(now, false, "Missed the shuttle")

        canvas.drawColor(dark)
        val available = (height - 72 * resources.displayMetrics.density).coerceAtLeast(1f)
        val scale = min(width / 960f, available / 450f)
        canvas.save()
        canvas.translate((width - 960 * scale) / 2f, (available - 450 * scale) / 2f)
        canvas.scale(scale, scale)
        paint.shader = backdrop
        canvas.drawRect(0f, 0f, 960f, 450f, paint)
        paint.shader = null

        text(canvas, "SHUTTLE MOTION", 40f, 47f, 29f, white)
        text(canvas, "PRACTICE  /  SHOT LAB", 42f, 72f, 14f, mint)
        text(canvas, "RETURNS", 801f, 43f, 14f, subtle)
        text(canvas, "$score / $attempts", 801f, 74f, 29f, white)

        court.reset()
        court.moveTo(350f, 145f)
        court.lineTo(610f, 145f)
        court.lineTo(785f, 360f)
        court.lineTo(175f, 360f)
        court.close()
        paint.color = Color.rgb(24, 111, 101)
        canvas.drawPath(court, paint)
        line(canvas, 350f, 145f, 610f, 145f, mint)
        line(canvas, 350f, 145f, 175f, 360f, mint)
        line(canvas, 610f, 145f, 785f, 360f, mint)
        line(canvas, 175f, 360f, 785f, 360f, mint)
        line(canvas, 305f, 200f, 655f, 200f, mint)
        line(canvas, 245f, 275f, 715f, 275f, mint)
        line(canvas, 480f, 145f, 480f, 200f, mint)
        line(canvas, 480f, 275f, 480f, 360f, mint)
        for (x in 278..682 step 12) line(canvas, x.toFloat(), 204f, x.toFloat(), 234f, subtle, .6f)
        line(canvas, 272f, 204f, 688f, 204f, white, 3f)
        line(canvas, 272f, 234f, 688f, 234f, subtle)
        line(canvas, 272f, 200f, 272f, 239f, white, 3f)
        line(canvas, 688f, 200f, 688f, 239f, white, 3f)

        val inWindow = elapsed in WINDOW_START..WINDOW_END && outcomeAt == 0L
        val contactY = when (feed) {
            Feed.NET_HIGH -> 277f
            Feed.NET_LOW -> 317f
            Feed.OVERHEAD -> 238f
        }
        val contactX = 512f
        val flight = (elapsed / WINDOW_START.toFloat()).coerceIn(0f, 1f)
        val flightX = 457f + (contactX - 457f) * flight
        val flightY = 152f + (contactY - 152f) * flight - sin(flight * Math.PI).toFloat() * 83f
        paint.color = if (inWindow) mint else subtle
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = if (inWindow) 4f else 1.5f
        canvas.drawCircle(contactX, contactY, if (inWindow) 21f else 15f, paint)
        paint.style = Paint.Style.FILL

        val hitProgress = if (good && outcomeAt != 0L) ((now - outcomeAt) / 600f).coerceIn(0f, 1f) else 0f
        if (outcomeAt == 0L || (good && hitProgress < 1f)) {
            val x = if (outcomeAt == 0L) flightX else contactX + 92 * hitProgress
            val y = if (outcomeAt == 0L) flightY else contactY + (153 - contactY) * hitProgress -
                sin(hitProgress * Math.PI).toFloat() * 57f
            paint.color = amber
            canvas.drawCircle(x, y, 7f, paint)
            line(canvas, x - 5, y - 4, x - 16, y - 12, white, 3f)
        }

        val instruction = when (feed) {
            Feed.NET_HIGH -> "PUSH  /  Short swipe across"
            Feed.NET_LOW -> "LIFT  /  Low to high"
            Feed.OVERHEAD -> "SMASH  /  High to low"
        }
        val cue = when {
            outcomeAt != 0L -> feedback
            inWindow -> "SWING NOW"
            now < earlyUntil -> "Too early"
            else -> "Get ready"
        }
        text(canvas, instruction, 40f, 404f, 23f, white)
        text(canvas, cue, 40f, 433f, 18f, if (inWindow || (outcomeAt != 0L && good)) mint else amber)
        canvas.restore()
        if (isShown && windowVisibility == VISIBLE) postInvalidateOnAnimation()
    }

    private fun line(canvas: Canvas, x: Float, y: Float, tx: Float, ty: Float, color: Int, width: Float = 2f) {
        paint.color = color
        paint.strokeWidth = width
        canvas.drawLine(x, y, tx, ty, paint)
    }

    private fun text(canvas: Canvas, label: String, x: Float, y: Float, size: Float, color: Int) {
        paint.color = color
        paint.textSize = size
        paint.typeface = ui
        canvas.drawText(label, x, y, paint)
    }

    private companion object {
        const val WINDOW_START = 1800L
        const val WINDOW_END = 2200L
    }
}
