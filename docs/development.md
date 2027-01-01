# 开发与发布

[总目录与源码入口](../AGENTS.md) · [玩法](play.md) · [许可](credits.md)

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
