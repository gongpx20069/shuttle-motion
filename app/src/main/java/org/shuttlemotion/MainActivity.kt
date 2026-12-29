package org.shuttlemotion

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.Bundle
import android.util.Log
import android.util.Size
import android.view.Gravity
import android.view.KeyEvent
import android.view.Surface
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import java.util.concurrent.Executors
import kotlin.math.hypot

class MainActivity : ComponentActivity() {
    private val worker = Executors.newSingleThreadExecutor()
    private val detector = StrokeDetector()
    private var landmarker: PoseLandmarker? = null
    private var lastTimestamp = -1L
    private var provider: ProcessCameraProvider? = null
    private var analysis: ImageAnalysis? = null
    @Volatile private var generation = 0
    @Volatile private var leftHanded = false
    private var cameraEnabled = false
    private lateinit var court: CourtView
    private lateinit var status: TextView
    private lateinit var cameraButton: Button

    private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) enableCamera() else status.text = "Camera permission denied. Tap Push, Lift or Smash to play."
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }

        leftHanded = savedInstanceState?.getBoolean("left") ?: false
        court = CourtView(this)
        status = TextView(this).apply {
            text = "Tap Camera for motion control, or use the stroke buttons."
            textSize = 14f
            setTextColor(0xffe6f4f1.toInt())
        }
        val root = FrameLayout(this)
        root.addView(court)
        val controls = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
        }
        val row = LinearLayout(this).apply { gravity = Gravity.CENTER }
        cameraButton = button("Camera") {
            when {
                cameraEnabled -> disableCamera("Camera off. Stroke buttons are still available.")
                ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED ->
                    enableCamera()
                else -> permission.launch(Manifest.permission.CAMERA)
            }
        }
        row.addView(cameraButton)
        row.addView(button(if (leftHanded) "Hand: Left" else "Hand: Right") { button ->
            leftHanded = !leftHanded
            button.text = if (leftHanded) "Hand: Left" else "Hand: Right"
        })
        Stroke.entries.forEach { stroke ->
            row.addView(button(stroke.name.lowercase().replaceFirstChar { it.uppercase() }) { court.stroke(stroke) })
        }
        controls.addView(status)
        controls.addView(row)
        root.addView(controls, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM).apply {
            bottomMargin = (8 * resources.displayMetrics.density).toInt()
        })
        setContentView(root)
    }

    private fun button(label: String, action: (Button) -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setOnClickListener { action(this) }
    }

    private fun enableCamera() {
        val session = ++generation
        cameraEnabled = true
        cameraButton.text = "Camera off"
        status.text = "Starting camera..."
        val future = ProcessCameraProvider.getInstance(this)
        future.addListener({
            if (session != generation) return@addListener
            try {
                val cameraProvider = future.get()
                val analyzer = ImageAnalysis.Builder()
                    .setTargetRotation(court.display?.rotation ?: Surface.ROTATION_0)
                    .setResolutionSelector(ResolutionSelector.Builder()
                        .setResolutionStrategy(ResolutionStrategy(Size(640, 480),
                            ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build())
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build()
                provider = cameraProvider
                analysis = analyzer
                var previousHand = leftHanded
                worker.execute { detector.reset() }
                analyzer.setAnalyzer(worker) { frame ->
                    frame.use {
                        if (session != generation) return@setAnalyzer
                        try {
                            val hand = leftHanded
                            if (hand != previousHand) {
                                detector.reset()
                                previousHand = hand
                            }
                            analyze(frame, session, hand)
                        } catch (error: RuntimeException) {
                            cameraError(session, error)
                        }
                    }
                }
                cameraProvider.bindToLifecycle(this, CameraSelector.DEFAULT_FRONT_CAMERA, analyzer)
            } catch (error: Exception) {
                cameraError(session, error)
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun analyze(frame: ImageProxy, session: Int, left: Boolean) {
        val tracker = landmarker ?: PoseLandmarker.createFromOptions(this,
            PoseLandmarker.PoseLandmarkerOptions.builder()
                .setBaseOptions(BaseOptions.builder().setModelAssetPath("pose_landmarker_lite.task").build())
                .setRunningMode(RunningMode.VIDEO)
                .build()).also { landmarker = it }
        val bitmap = frame.toBitmap()
        val rotation = frame.imageInfo.rotationDegrees
        val upright = if (rotation == 0) bitmap else Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height,
            Matrix().apply { postRotate(rotation.toFloat()) }, false)
        val ms = maxOf(lastTimestamp + 1, frame.imageInfo.timestamp / 1_000_000)
        lastTimestamp = ms
        val points = try {
            BitmapImageBuilder(upright).build().use { tracker.detectForVideo(it, ms).landmarks().firstOrNull() }
        } finally {
            if (upright !== bitmap) upright.recycle()
            bitmap.recycle()
        }
        val shoulder = points?.getOrNull(if (left) 11 else 12)
        val other = points?.getOrNull(if (left) 12 else 11)
        val wrist = points?.getOrNull(if (left) 15 else 16)
        val aspect = if (rotation % 180 == 0) frame.width.toFloat() / frame.height else frame.height.toFloat() / frame.width
        val span = if (shoulder != null && other != null)
            hypot((shoulder.x() - other.x()) * aspect, shoulder.y() - other.y()) else 0f
        val tracked = span > .06f && listOf(shoulder, other, wrist).all { it?.visibility()?.orElse(0f)?.let { v -> v >= .5f } == true }
        val stroke = if (tracked && wrist != null && shoulder != null) {
            detector.update(Wrist((wrist.x() - shoulder.x()) * aspect / span, (wrist.y() - shoulder.y()) / span, ms))
        } else {
            detector.reset()
            null
        }
        runOnUiThread {
            if (session != generation) return@runOnUiThread
            val label = if (tracked) "Tracking on device" else "Face the phone with both shoulders and your hitting wrist in view."
            if (status.text != label) status.text = label
            if (stroke != null && left == leftHanded) court.stroke(stroke)
        }
    }

    private fun cameraError(session: Int, error: Exception) {
        Log.e("ShuttleMotion", "Camera pose tracking failed", error)
        runOnUiThread {
            if (session == generation) disableCamera("Camera unavailable. Use the stroke buttons.")
        }
    }

    private fun disableCamera(message: String) {
        generation++
        cameraEnabled = false
        analysis?.let { provider?.unbind(it) }
        analysis = null
        provider = null
        cameraButton.text = "Camera"
        status.text = message
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        val stroke = when (keyCode) {
            KeyEvent.KEYCODE_1 -> Stroke.PUSH
            KeyEvent.KEYCODE_2 -> Stroke.LIFT
            KeyEvent.KEYCODE_3 -> Stroke.SMASH
            else -> return super.onKeyDown(keyCode, event)
        }
        if (event.repeatCount == 0) court.stroke(stroke)
        return true
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putBoolean("left", leftHanded)
        super.onSaveInstanceState(outState)
    }

    override fun onStop() {
        if (cameraEnabled) disableCamera("Camera paused. Tap Camera to resume.")
        super.onStop()
    }

    override fun onDestroy() {
        worker.execute { landmarker?.close() }
        worker.shutdown()
        super.onDestroy()
    }
}
