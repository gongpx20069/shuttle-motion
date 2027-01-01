import groovy.json.JsonSlurper
import java.net.URI
import java.security.MessageDigest
import javax.inject.Inject
import org.gradle.api.file.ArchiveOperations
import org.gradle.api.file.FileSystemOperations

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

abstract class PrepareRallyGame @Inject constructor(
    private val archives: ArchiveOperations,
    private val files: FileSystemOperations,
) : DefaultTask() {
    @get:Input abstract val revision: Property<String>
    @get:Input abstract val sha256: Property<String>
    @get:InputFile @get:PathSensitive(PathSensitivity.NONE) abstract val adapter: RegularFileProperty
    @get:OutputDirectory abstract val assets: DirectoryProperty

    @TaskAction
    fun prepare() {
        val ref = revision.get()
        val root = "BadmintonWorld-Play-$ref"
        val zip = temporaryDir.resolve("upstream.zip")
        val connection = URI("https://codeload.github.com/Bearcoder6/BadmintonWorld-Play/zip/$ref")
            .toURL().openConnection().apply {
                connectTimeout = 30_000
                readTimeout = 60_000
            }
        val bytes = connection.getInputStream().use { it.readBytes() }
        check(MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) } == sha256.get()) {
            "RALLY 21 archive checksum mismatch."
        }
        zip.writeBytes(bytes)
        val game = assets.dir("rally21").get().asFile
        val bundlePath = "assets/index-B9espSh7.js"
        val upstream = archives.zipTree(zip)
        files.sync {
            from(upstream) {
                include("$root/**")
                exclude("$root/.nojekyll", "$root/$bundlePath")
                includeEmptyDirs = false
                eachFile { relativePath = RelativePath(true, *relativePath.segments.drop(1).toTypedArray()) }
            }
            into(game)
        }
        check(game.resolve("credits.txt").isFile &&
            game.resolve("index.html").readText().contains("./$bundlePath")) {
            "Unexpected RALLY 21 release layout; the motion adapter needs to be updated."
        }
        val original = upstream.matching { include("$root/$bundlePath") }.singleFile
        // These branch points are inside the pinned engine's simulation loop, not public methods.
        var source = original.readText()
        fun hook(before: String, after: String) {
            check(source.indexOf(before) >= 0 && source.indexOf(before) == source.lastIndexOf(before)) {
                "RALLY 21 duel hook changed: $before"
            }
            source = source.replace(before, after)
        }
        hook("if(this.catchAt&&e===-1&&!this.out)", "if(!this.duel&&this.catchAt&&e===-1&&!this.out)")
        hook("this.server===-1&&!i.swing", "!this.duel&&this.server===-1&&!i.swing")
        hook("e===1?.15:this.ai.delay", "(this.duel||e===1)?.15:this.ai.delay")
        hook("t.side===1?1:this.ai.precision", "this.duel||t.side===1?1:this.ai.precision")
        hook("t.side===1&&!this.setting.training&&!e&&this.readFinish", "!this.duel&&t.side===1&&!this.setting.training&&!e&&this.readFinish")
        hook("else if(t.side===-1){const p=this.tendency", "else if(!this.duel&&t.side===-1){const p=this.tendency")
        hook("submit(t){if(!this.canSubmit)return", "submit(t){if(this.duel||!this.canSubmit)return")
        hook("const t=yt;if(!t||!zt||Dn||Ki)return;", "const t=yt;if(!t||!zt||Dn||Ki)return;if(t.duel&&t.duelHeld()){si=n;return}")
        hook("s.side===1?this.plan=this.preview(this.queued,o)",
            "this.duel?this.plan=this.duelPlan(s,this.queued,o):s.side===1?this.plan=this.preview(this.queued,o)")
        hook("s.side===1&&this.out&&this.setting.assist===0", "(this.duel||s.side===1)&&this.out&&this.setting.assist===0")
        hook("t.side===-1&&r>.26", "!this.duel&&t.side===-1&&r>.26")
        hook("const s=ai===0&&!t.out&&t.phase===\"flight\"&&t.playerTurn",
            "const s=(t.duel||ai===0)&&!t.out&&t.phase===\"flight\"&&(t.duel||t.playerTurn)")
        game.resolve(bundlePath).writeText(source + "\n;\n" + adapter.get().asFile.readText())
    }
}

val prepareRallyGame = tasks.register<PrepareRallyGame>("prepareRallyGame") {
    revision.set("c23cec2f1ff3cbaa71066ac49591d2b00078b415")
    sha256.set("702d45354bf66b91e20600863f9f2d9895dfcff8f086be7482542982f341567d")
    adapter.set(layout.projectDirectory.file("src/main/js/game/rally21-motion.js"))
    assets.set(layout.buildDirectory.dir("generated/rally-assets"))
}

val poseModel = JsonSlurper().parse(rootProject.file("shared/pose-model.json")) as Map<*, *>
val preparePoseModel = tasks.register<PreparePoseModel>("preparePoseModel") {
    url.set(poseModel["url"] as String)
    sha256.set(poseModel["sha256"] as String)
    assets.set(layout.buildDirectory.dir("generated/pose-assets"))
}

android {
    namespace = "org.shuttlemotion"
    compileSdk = 36
    sourceSets.getByName("main").res.srcDir(rootProject.file("shared/res"))

    defaultConfig {
        applicationId = "org.shuttlemotion"
        minSdk = 24
        targetSdk = 36
        versionCode = 12
        versionName = "0.6.1"
    }

    androidResources.noCompress.add("task")
}

androidComponents.onVariants { variant ->
    variant.sources.assets?.addGeneratedSourceDirectory(preparePoseModel, PreparePoseModel::assets)
    variant.sources.assets?.addGeneratedSourceDirectory(prepareRallyGame, PrepareRallyGame::assets)
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
    implementation("androidx.camera:camera-camera2:1.4.2")
    implementation("androidx.camera:camera-lifecycle:1.4.2")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.mediapipe:tasks-vision:0.10.32")
    testImplementation("junit:junit:4.13.2")
}
