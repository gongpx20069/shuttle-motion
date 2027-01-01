# 开发与发布

[总目录与源码入口](../AGENTS.md) · [玩法](play.md) · [许可](credits.md)

## 网页版与 GitHub Pages

在仓库根目录使用 Python 3.9+，不需要 Android SDK 或 Node.js：

```powershell
python web\build.py
python -m http.server 8080 --bind 127.0.0.1 --directory web\build
```

打开 `http://127.0.0.1:8080/`。相机只在本机或 HTTPS 下可用。浏览器通过 Worker 加载 MediaPipe，上一帧完成后再取下一帧。修改动作时检查 [Web 检测器](../web/motion.js) 和 [Android 检测器](../app/src/main/java/org/shuttlemotion/motion/Stroke.kt)；两端运行时不同，规则需同步维护。

网页不维护第二套游戏。玩家在本机选择发布版 APK 后，[加载器](../web/court.js) 先核对文件大小和 SHA-256，再将 `assets/rally21/` 缓存在当前浏览器。[Service Worker](../web/court-sw.js) 只管理 `./rally21/` 下的资源。网页通过同源 iframe 调用 App 内已有的 `shuttleMotion*` 接口，双人使用 `?duel`，倒计时和球权都由游戏控制。

升级支持的 APK 时，同步更新加载器中的版本摘要与大小、网页下载链接及玩法说明。确认 APK 目录格式和资源类型仍匹配，在桌面浏览器检查单人发球、双人轮换、退出和缓存重载。不要放开对未知包的校验。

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
