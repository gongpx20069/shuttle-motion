package org.shuttlemotion

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View

internal data class PosePoint(val x: Float, val y: Float)

internal class PosePreview(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val area = RectF()
    private val density = resources.displayMetrics.density
    private var frame: Bitmap? = null
    private var arm: List<PosePoint?> = emptyList()
    private var label = "等待相机"
    private var frameRate = ""

    fun showFrame(bitmap: Bitmap, points: List<PosePoint?>, phase: String, speed: Float, fps: Int) {
        frame = bitmap
        arm = points
        label = if (speed > 0) "$phase  ${speed.toInt()} 肩宽/秒" else phase
        frameRate = if (fps > 0) "$fps FPS" else ""
        invalidate()
    }

    fun clear() {
        frame = null
        arm = emptyList()
        label = "等待相机"
        frameRate = ""
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(0xff102229.toInt())
        frame?.let { bitmap ->
            val scale = minOf(width.toFloat() / bitmap.width, height.toFloat() / bitmap.height)
            val dw = bitmap.width * scale
            val dh = bitmap.height * scale
            area.set((width - dw) / 2f, (height - dh) / 2f, (width + dw) / 2f, (height + dh) / 2f)
            canvas.save()
            canvas.scale(-1f, 1f, area.centerX(), area.centerY())
            paint.color = -1
            canvas.drawBitmap(bitmap, null, area, paint)
            paint.color = 0xff69ffda.toInt()
            paint.strokeWidth = 2f * density
            fun x(p: PosePoint) = area.left + p.x * dw
            fun y(p: PosePoint) = area.top + p.y * dh
            for (i in arm.indices) {
                val point = arm[i] ?: continue
                val previous = arm.getOrNull(i - 1)
                if (previous != null) canvas.drawLine(x(previous), y(previous), x(point), y(point), paint)
                canvas.drawCircle(x(point), y(point), 3f * density, paint)
            }
            canvas.restore()
        }
        paint.color = 0xc0102229.toInt()
        canvas.drawRect(0f, height - 23f * density, width.toFloat(), height.toFloat(), paint)
        paint.color = -1
        paint.textSize = 12f * density
        paint.typeface = Typeface.DEFAULT_BOLD
        canvas.drawText(frameRate, 7f * density, 15f * density, paint)
        val available = width - 14f * density
        if (paint.measureText(label) > available) paint.textSize *= available / paint.measureText(label)
        canvas.drawText(label, 7f * density, height - 7f * density, paint)
    }
}
