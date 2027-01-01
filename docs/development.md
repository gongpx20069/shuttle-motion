# 开发与发布

[总目录与源码入口](../AGENTS.md) · [玩法](play.md) · [许可](credits.md)

## 网页版与 GitHub Pages

在仓库根目录使用 Python 3.9+ 和 Node.js 24，无需 Android SDK 或 npm 安装：

```powershell
python web\build.py
node --test web\tests\motion.test.mjs
python -m http.server 8080 --bind 127.0.0.1 --directory web\build
```

打开 `http://127.0.0.1:8080/`。相机只在本机或 HTTPS 下可用。浏览器通过 Worker 加载 MediaPipe，上一帧完成后再取下一帧。修改动作时检查 [Web 检测器](../web/motion.js) 和 [Android 检测器](../app/src/main/java/org/shuttlemotion/motion/Stroke.kt)；两端运行时不同，规则需同步维护。

网页独立运行，不依赖 APK。构建时核验固定版本的 Shuttle Rally 3D 和 Three.js，只转译 `src/core/` 中的比赛逻辑，保留两份 MIT 许可证。上游压缩包缓存在根目录 `build/web-deps/`，不发布上游画面、动画资源、界面或音频。

[比赛控制](../web/match.js) 分别绑定近场和远场。单人远场使用 AI，双人两侧都有独立输入。高位架拍只设置准备状态，不开启长按自动挥拍。按当前球权锁定动作，球路反馈使用实际击球事件。[球员](../web/athlete.js) 和 [球馆](../web/arena.js) 用 Three.js 程序化构建。

两端共用 [模型配置](../shared/pose-model.json) 和 [图标](../shared/res/drawable/shuttle.xml)。网页构建会复用校验通过的本地模型，否则下载并核对 SHA-256。Android 直接引用共享矢量图，网页构建将其转换为 SVG。

本地构建后，仅将 `web/build/` 的内容（含 `.nojekyll`）同步到独立的 `gh-pages` 分支根目录，提交并推送。不要把生成物提交到 `main`。Pages 从该分支发布到[游戏站点](https://gongpx20069.github.io/shuttle-motion/)，无需运行安卓发布流程。

## 体感输入

CameraX 只保留最新帧。MediaPipe 每帧推理一次，单人最多识别一人，双人按镜像画面中的肩部中心分区。每位玩家使用独立的挥拍检测器。预览在安卓端绘制，WebView 只接收动作、方向、玩家编号和准备状态，不接收相机图像。

游戏适配器将动作转换为球路。修改动作时，同步检查 [Kotlin 动作定义](../app/src/main/java/org/shuttlemotion/motion/Stroke.kt)、[JS 映射](../app/src/main/js/game/rally21-motion.js) 和[玩家操作表](play.md#架拍与挥拍)。

## 本地构建

安装 JDK 17+ 和 Android SDK 36。在项目根目录运行（macOS/Linux 将 `.\gradlew.bat` 换成 `./gradlew`）：

```powershell
.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug
```

调试 APK 位于 `app/build/outputs/apk/debug/`。首次构建会下载并校验固定版本的游戏和姿态模型，打包后可离线运行。更新上游版本时，检查[构建脚本](../app/build.gradle.kts)中的校验值、资源路径和游戏适配点，不要直接编辑 `app/build/` 中的生成物。

## 发布

1. 更新 `versionCode` 和 `versionName`，本地执行 `.\gradlew.bat :app:test :app:assembleRelease`。
2. 用原发布密钥签名 `app/build/outputs/apk/release/` 下的 APK，用 `apksigner verify --print-certs` 验证。密钥和密码不得放入仓库。
3. 将签名 APK 上传到对应版本的 [GitHub Releases](https://github.com/gongpx20069/shuttle-motion/releases)，核对 SHA-256。不发布调试包，不触发 Actions。
