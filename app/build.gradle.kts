import java.net.URI
import java.security.MessageDigest

plugins {
    id("com.android.application") version "9.1.1"
}

abstract class PreparePoseModel : DefaultTask() {
    @get:Input abstract val url: Property<String>
    @get:Input abstract val sha256: Property<String>
    @get:OutputDirectory abstract val assets: DirectoryProperty

    @TaskAction
    fun download() {
        val connection = URI(url.get()).toURL().openConnection().apply {
            connectTimeout = 30_000
            readTimeout = 60_000
        }
        val bytes = connection.getInputStream().use { it.readBytes() }
        check(MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) } == sha256.get()) {
            "Pose Landmarker Lite download failed checksum verification."
        }
        assets.file("pose_landmarker_lite.task").get().asFile.apply { parentFile.mkdirs(); writeBytes(bytes) }
    }
}

val preparePoseModel = tasks.register<PreparePoseModel>("preparePoseModel") {
    url.set("https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite/resolve/105f65fd3484e46a25fe517a3722932d4392083c/pose_landmarker_lite.task")
    sha256.set("59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a")
    assets.set(layout.buildDirectory.dir("generated/pose-assets"))
}

android {
    namespace = "org.shuttlemotion"
    compileSdk = 36

    defaultConfig {
        applicationId = "org.shuttlemotion"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }
}

androidComponents.onVariants { variant ->
    variant.sources.assets?.addGeneratedSourceDirectory(preparePoseModel, PreparePoseModel::assets)
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
    implementation("androidx.camera:camera-camera2:1.4.2")
    implementation("androidx.camera:camera-lifecycle:1.4.2")
    implementation("com.google.mediapipe:tasks-vision:0.10.21")
    testImplementation("junit:junit:4.13.2")
}
