# Shuttle Motion

开源安卓体感羽毛球练习原型。手机前摄追踪持拍手，游戏画面可以通过手机系统镜像到电视。游戏无网络权限，摄像头画面不保存、不上传，也不会出现在游戏画面上。

## 开始练习

横放手机，固定在电视附近，前摄朝向自己。点 **Camera** 并授权，确保两肩和挥拍手都入镜。左撇子可以切换 **Hand**。等到 **SWING NOW** 时做对应动作：

| 提示 | 体感输入 |
| --- | --- |
| **Push / 推** | 肩下在身前短促横送 |
| **Lift / 挑** | 挥拍手从低处向上 |
| **Smash / 杀** | 从头顶上方向前下方挥 |

不需要真球拍；确保周围有空间。不打开摄像头也能用屏幕按钮或键盘 `1` / `2` / `3` 练习。手势是为单摄像头设计的游戏输入，不是专业动作评分。吊球不在此版范围。系统投屏的兼容性与延迟因设备而异，本项目没有内置 Cast 接收端。

## 构建

需要 JDK 17+、Android SDK 36。在 Android Studio 打开项目，或运行 `.\gradlew.bat :app:assembleDebug :app:testDebugUnitTest`（macOS/Linux 使用 `./gradlew`）。首次构建需要联网下载依赖和校验 Lite 模型，模型随后打进 APK；运行不需要下载。APK 位于 `app/build/outputs/apk/debug/`。最低 Android 7.0。

第一版用 Kotlin + Android Canvas 直接跑通练习循环，不依赖 Godot 或 WebView。相机分析在单独的执行器中运行，繁忙时只保留最新帧。

## 发布安卓 APK

在仓库的 **Settings → Secrets and variables → Actions** 添加发布签名所需的 repository secrets：

| Secret | 内容 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | 发布用 keystore 文件的 Base64 内容 |
| `ANDROID_KEYSTORE_PASSWORD` | keystore 密码 |
| `ANDROID_KEY_ALIAS` | 发布密钥的别名 |
| `ANDROID_KEY_PASSWORD` | 发布密钥的密码 |

在 **Actions → Publish Android APK → Run workflow** 选择 `main` 并运行。流程检出当时最新的 `main`，构建并验证签名后的 `shuttle-motion-release.apk`，再发布到 [GitHub Releases](https://github.com/gongpx20069/shuttle-motion/releases)。不会发布 debug 包。后续发布要使用同一把签名密钥，手机才能覆盖安装；请在仓库外妥善备份 keystore。

## 参考与许可

- [MediaPipe 官方 Android 姿态示例](https://github.com/google-ai-edge/mediapipe-samples/tree/main/examples/pose_landmarker/android)：Apache-2.0，参考相机与姿态识别集成。
- [Pose Landmarker Lite 模型](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite)：Apache-2.0，构建时下载并打包。
- [Capsule Badminton](https://github.com/mahjerion/Capsule-Badminton)：MIT，参考球员站位如何影响球路，以及推、挑、杀等球路的设计。
- [svetlyobg/badminton](https://github.com/svetlyobg/badminton)：MIT，参考羽球空气阻力、球网碰撞和落点物理。两个羽毛球项目的代码和素材都未引入本仓库。
- [Godot 官方示例](https://github.com/godotengine/godot-demo-projects)：MIT，后续 3D 球场和角色动画的参考，当前没有引入。
- [世界羽联 Shuttle Time 教学手册](https://shuttletime.bwfbadminton.com/teacher-manual)：动作参考，不随游戏分发。

项目代码采用 [Apache-2.0](LICENSE)。没有使用《最后一拍》的代码或素材。
