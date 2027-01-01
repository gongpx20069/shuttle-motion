package org.shuttlemotion

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.util.Size
import android.view.Gravity
import android.view.KeyEvent
import android.view.Surface
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.LiveData
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.components.containers.NormalizedLandmark
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.hypot

class MainActivity : ComponentActivity() {
    private val worker = Executors.newSingleThreadExecutor()
    private val detector = StrokeDetector()
    private var landmarker: PoseLandmarker? = null
    private var lastTimestamp = -1L
    private var lastTracked: Boolean? = null
    private var previousOverhead = false
    private var provider: ProcessCameraProvider? = null
    private var analysis: ImageAnalysis? = null
    private var cameraState: LiveData<CameraState>? = null
    @Volatile private var generation = 0
    @Volatile private var leftHanded = false
    @Volatile private var previewGeneration = 0
    @Volatile private var previewVisible = false
    private var showPreview = true
    private var lastPreviewMs = -100L
    private var fpsStart = 0L
    private var fpsFrames = 0
    private var analysisFps = 0
    private val previewPending = AtomicBoolean()
    private var cameraEnabled = false
    private var resumeMotionAfterCast = false
    private lateinit var court: RallyView
    private lateinit var status: TextView
    private lateinit var cameraButton: Button
    private lateinit var previewButton: Button
    private lateinit var preview: PosePreview

    private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) enableCamera() else status.text = "未授予相机权限，可继续触屏挥拍"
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
        showPreview = savedInstanceState?.getBoolean("showPreview") ?: true
        resumeMotionAfterCast = savedInstanceState?.getBoolean("resumeMotionAfterCast") ?: false
        status = TextView(this).apply {
            text = "单打和自由练习支持体感，也可触屏挥拍"
            textSize = 14f
            setTextColor(0xffe6f4f1.toInt())
        }
        court = RallyView(this) { status.text = it }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xff102229.toInt())
        }
        val row = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
        cameraButton = button("开启体感") {
            when {
                cameraEnabled -> disableCamera("体感已关闭，可继续触屏挥拍")
                ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED ->
                    enableCamera()
                else -> permission.launch(Manifest.permission.CAMERA)
            }
        }
        row.addView(cameraButton)
        row.addView(button(if (leftHanded) "左手" else "右手") { button ->
            leftHanded = !leftHanded
            court.setOverheadReady(false)
            button.text = if (leftHanded) "左手" else "右手"
            previewGeneration++
            preview.clear()
        })
        previewButton = button("隐藏预览") {
            showPreview = !showPreview
            updatePreview()
        }
        row.addView(previewButton)
        row.addView(status, LinearLayout.LayoutParams(0, -2, 1f))
        row.addView(button("投屏") { openCastSettings() })
        root.addView(row)
        val game = FrameLayout(this)
        game.addView(court, FrameLayout.LayoutParams(-1, -1))
        preview = PosePreview(this).apply { importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }
        val dp = resources.displayMetrics.density
        val widthDp = (resources.configuration.screenWidthDp / 3).coerceIn(140, 200)
        game.addView(preview, FrameLayout.LayoutParams(
            (widthDp * dp).toInt(), (widthDp * .75f * dp).toInt(), Gravity.TOP or Gravity.END,
        ).apply {
            topMargin = (8 * dp).toInt()
            marginEnd = (8 * dp).toInt()
        })
        root.addView(game, LinearLayout.LayoutParams(-1, 0, 1f))
        updatePreview()
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bounds = insets.getInsets(WindowInsetsCompat.Type.displayCutout())
            view.setPadding(bounds.left, bounds.top, bounds.right, bounds.bottom)
            insets
        }
        setContentView(root)
    }

    private fun button(label: String, action: (Button) -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setOnClickListener { action(this) }
    }

    private fun openCastSettings() {
        try {
            startActivity(Intent(Settings.ACTION_CAST_SETTINGS))
            resumeMotionAfterCast = cameraEnabled
        } catch (error: ActivityNotFoundException) {
            showCastHelp(error)
        } catch (error: SecurityException) {
            showCastHelp(error)
        }
    }

    private fun showCastHelp(error: Exception) {
        Log.w("ShuttleMotion", "System cast settings unavailable", error)
        Toast.makeText(this, "请下拉手机控制中心，选择「投屏」或「无线显示」", Toast.LENGTH_LONG).show()
    }

    private fun updatePreview() {
        previewGeneration++
        previewVisible = cameraEnabled && showPreview
        preview.visibility = if (previewVisible) View.VISIBLE else View.GONE
        previewButton.visibility = if (cameraEnabled) View.VISIBLE else View.GONE
        previewButton.text = if (showPreview) "隐藏预览" else "显示预览"
        preview.clear()
    }

    private fun enableCamera() {
        val session = ++generation
        cameraEnabled = true
        updatePreview()
        cameraButton.text = "关闭体感"
        status.text = "正在启动相机…"
        val future = ProcessCameraProvider.getInstance(this)
        future.addListener({
            if (session != generation) return@addListener
            try {
                val cameraProvider = future.get()
                if (!cameraProvider.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA)) {
                    disableCamera("没有检测到前置相机，可继续触屏挥拍")
                    return@addListener
                }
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
                worker.execute {
                    detector.reset()
                    lastTracked = null
                    previousOverhead = false
                    fpsStart = 0L
                    fpsFrames = 0
                    analysisFps = 0
                }
                analyzer.setAnalyzer(worker) { frame ->
                    frame.use {
                        if (session != generation) return@setAnalyzer
                        try {
                            val hand = leftHanded
                            if (hand != previousHand) {
                                detector.reset()
                                previousHand = hand
                            }
                            val tracker = try {
                                landmarker ?: PoseLandmarker.createFromOptions(this,
                                    PoseLandmarker.PoseLandmarkerOptions.builder()
                                        .setBaseOptions(BaseOptions.builder().setModelAssetPath("pose_landmarker_lite.task").build())
                                        .setRunningMode(RunningMode.VIDEO)
                                        .build()).also { landmarker = it }
                            } catch (error: RuntimeException) {
                                cameraError(session, "体感模型初始化失败", error)
                                return@setAnalyzer
                            } catch (error: LinkageError) {
                                cameraError(session, "设备无法加载体感组件", error)
                                return@setAnalyzer
                            }
                            analyze(frame, session, hand, tracker)
                        } catch (error: RuntimeException) {
                            cameraError(session, "相机画面识别失败", error)
                        }
                    }
                }
                val camera = cameraProvider.bindToLifecycle(this, CameraSelector.DEFAULT_FRONT_CAMERA, analyzer)
                court.setMotionEnabled(true)
                val stateUpdates = camera.cameraInfo.cameraState
                cameraState = stateUpdates
                stateUpdates.observe(this) { state ->
                    if (session != generation) return@observe
                    val error = state.error ?: return@observe
                    val message = when (error.code) {
                        CameraState.ERROR_CAMERA_IN_USE, CameraState.ERROR_MAX_CAMERAS_IN_USE ->
                            "相机被占用，请关闭其他相机应用后重试"
                        CameraState.ERROR_CAMERA_DISABLED -> "相机已被系统停用，请检查系统相机访问开关"
                        else -> "前置相机启动失败（相机错误 ${error.code}）"
                    }
                    cameraError(session, message, error.cause)
                }
            } catch (error: Exception) {
                cameraError(session, "前置相机启动失败", error)
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun analyze(frame: ImageProxy, session: Int, left: Boolean, tracker: PoseLandmarker) {
        val bitmap = frame.toBitmap()
        val rotation = frame.imageInfo.rotationDegrees
        val upright = if (rotation == 0) bitmap else Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height,
            Matrix().apply { postRotate(rotation.toFloat()) }, false)
        val ms = maxOf(lastTimestamp + 1, frame.imageInfo.timestamp / 1_000_000)
        lastTimestamp = ms
        val previewVersion = previewGeneration
        try {
            BitmapImageBuilder(upright).build().use { image ->
                val points = tracker.detectForVideo(image, ms).landmarks().firstOrNull()
                processPose(upright, points, left, session, previewVersion, ms)
            }
        } finally {
            if (!upright.isRecycled) upright.recycle()
            if (upright !== bitmap) bitmap.recycle()
        }
    }

    private fun processPose(
        bitmap: Bitmap, points: List<NormalizedLandmark>?, left: Boolean,
        session: Int, previewVersion: Int, ms: Long,
    ) {
        val shoulder = points?.getOrNull(if (left) 11 else 12)
        val other = points?.getOrNull(if (left) 12 else 11)
        val elbow = points?.getOrNull(if (left) 13 else 14)
        val wrist = points?.getOrNull(if (left) 15 else 16)
        val aspect = bitmap.width.toFloat() / bitmap.height
        val span = if (shoulder != null && other != null)
            hypot((shoulder.x() - other.x()) * aspect, shoulder.y() - other.y()) else 0f
        val tracked = span > .06f && listOf(shoulder, other, elbow, wrist).all { it?.visibility()?.orElse(0f)?.let { v -> v >= .5f } == true }
        val stroke = if (tracked && wrist != null && shoulder != null && elbow != null) {
            detector.update(Arm(
                ms, (wrist.x() - shoulder.x()) * aspect / span, (wrist.y() - shoulder.y()) / span,
                (shoulder.z() - wrist.z()) * aspect / span,
                (elbow.x() - shoulder.x()) * aspect / span, (elbow.y() - shoulder.y()) / span,
            ))
        } else {
            detector.reset()
            null
        }
        val trackingChanged = tracked != lastTracked
        lastTracked = tracked
        if (fpsStart == 0L) fpsStart = ms
        fpsFrames++
        if (ms - fpsStart >= 1000) {
            analysisFps = (fpsFrames * 1000L / (ms - fpsStart)).toInt()
            fpsFrames = 0
            fpsStart = ms
        }
        if (previewVisible && ms - lastPreviewMs >= 83) {
            postPreview(bitmap, points, left, session, previewVersion, ms)
        }
        val overhead = detector.overheadReady
        val stanceChanged = overhead != previousOverhead
        previousOverhead = overhead
        if (trackingChanged || stroke != null || stanceChanged) {
            runOnUiThread {
                if (session != generation) return@runOnUiThread
                if (stanceChanged) court.setOverheadReady(overhead && left == leftHanded)
                if (trackingChanged) status.text = if (tracked) "自动跑位 · 先架拍，再挥拍" else "请让双肩、挥拍肘和手腕入镜"
                if (stroke != null && left == leftHanded) {
                    court.swing(stroke.stroke, stroke.direction) { result ->
                        if (session != generation || left != leftHanded) return@swing
                        status.text = when (result.substringBefore(':')) {
                            "queued" -> "自动跑位 · 已接收：${result.substringAfter(':')}"
                            "already" -> "本拍已接收 · 等待下一次来球"
                            "waiting" -> "识别到挥拍 · 等待对手出球"
                            "timing" -> "未出拍 · 请在对手出球后挥拍"
                            "no-game" -> "已识别挥拍 · 请先开始一局"
                            "unsupported" -> "当前模式不支持体感 · 请试单打或自由练习"
                            "blocked" -> "游戏暂不接收挥拍 · 请继续比赛或松开触屏"
                            else -> "游戏尚未准备好接收体感"
                        }
                    }
                }
            }
        }
    }

    private fun postPreview(
        bitmap: Bitmap,
        landmarks: List<NormalizedLandmark>?,
        left: Boolean,
        session: Int,
        version: Int,
        ms: Long,
    ) {
        if (!previewPending.compareAndSet(false, true)) return
        try {
            val scale = minOf(.5f, 240f / maxOf(bitmap.width, bitmap.height))
            val thumbnail = Bitmap.createScaledBitmap(
                bitmap, (bitmap.width * scale).toInt().coerceAtLeast(1),
                (bitmap.height * scale).toInt().coerceAtLeast(1), true,
            )
            val copy = if (thumbnail === bitmap) bitmap.copy(Bitmap.Config.ARGB_8888, false) else thumbnail
            val arm = (if (left) listOf(12, 11, 13, 15) else listOf(11, 12, 14, 16)).map { index ->
                landmarks?.getOrNull(index)?.takeIf { it.visibility().orElse(0f) >= .5f }
                    ?.let { PosePoint(it.x(), it.y()) }
            }
            lastPreviewMs = ms
            val phase = if (lastTracked == true) detector.phase else "请让肩肘腕入镜"
            val speed = detector.speed
            val fps = analysisFps
            runOnUiThread {
                previewPending.set(false)
                if (session == generation && previewVisible && version == previewGeneration && left == leftHanded) {
                    preview.showFrame(copy, arm, phase, speed, fps)
                }
            }
        } catch (error: RuntimeException) {
            previewPending.set(false)
            throw error
        }
    }

    private fun cameraError(session: Int, message: String, error: Throwable?) {
        Log.e("ShuttleMotion", message, error)
        runOnUiThread {
            if (session == generation) disableCamera(message)
        }
    }

    private fun disableCamera(message: String) {
        generation++
        cameraEnabled = false
        court.setMotionEnabled(false)
        updatePreview()
        cameraState?.removeObservers(this)
        cameraState = null
        analysis?.let { provider?.unbind(it) }
        analysis = null
        provider = null
        cameraButton.text = "开启体感"
        status.text = message
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        val stroke = when (keyCode) {
            KeyEvent.KEYCODE_1 -> Stroke.PUSH
            KeyEvent.KEYCODE_2 -> Stroke.LIFT
            KeyEvent.KEYCODE_3 -> Stroke.SMASH
            KeyEvent.KEYCODE_4 -> Stroke.SOFT
            else -> return super.onKeyDown(keyCode, event)
        }
        if (event.repeatCount == 0) court.swing(stroke)
        return true
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putBoolean("left", leftHanded)
        outState.putBoolean("showPreview", showPreview)
        outState.putBoolean("resumeMotionAfterCast", resumeMotionAfterCast)
        super.onSaveInstanceState(outState)
    }

    override fun onStop() {
        if (cameraEnabled) disableCamera("体感已暂停，点开启体感恢复")
        super.onStop()
    }

    override fun onPause() {
        court.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        court.onResume()
        if (resumeMotionAfterCast) {
            resumeMotionAfterCast = false
            if (!cameraEnabled && ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED) {
                enableCamera()
            }
        }
    }

    override fun onDestroy() {
        worker.execute { landmarker?.close() }
        worker.shutdown()
        (court.parent as? FrameLayout)?.removeView(court)
        court.destroy()
        super.onDestroy()
    }
}
