# Shuttle Motion

安卓体感羽毛球，基于 Bearcoder6 的 [《最后一拍 RALLY 21》](https://github.com/Bearcoder6/BadmintonWorld-Play)，其游戏和美术也是本项目的灵感来源。经作者授权进行体感改编并分发安卓 APK。手机前摄在本地追踪挥拍，相机视频不保存、不上传；使用系统镜像时，可隐藏预览以免把自己投到电视上。

## 开始练习

横放手机，固定在电视附近，前摄朝向自己。进入 **自由练习**，点 **开启体感** 并授权，确保两肩和挥拍手都入镜。可以在顶栏切换惯用手，按来球时机挥拍：

| 提示 | 体感输入 |
| --- | --- |
| **推** | 肩下在身前短促横送 |
| **挑** | 挥拍手从低处向上 |
| **杀** | 从头顶上方向前下方挥 |

开启体感后，右上角默认显示镜像相机预览、肩肘腕识别点和最近识别的动作。**单打比赛**和**自由练习**都支持体感；顶栏的「游戏已接收挥拍」表示动作已交给游戏，不代表一定打中。站位调好后，点 **隐藏预览** 即可关掉小窗，挥拍识别不会停止。

不需要真球拍；确保周围有空间。原版触屏操作和模式仍然可用；自由练习也可用键盘 `1` / `2` / `3` 测试体感入口。手势是游戏输入，不是专业动作评分；实际球路由原游戏根据来球决定。吊球没有额外体感手势。系统投屏的兼容性与延迟因设备而异，本项目没有内置 Cast 接收端。

## 构建

需要 JDK 17+、Android SDK 36。在 Android Studio 打开项目，或运行 `.\gradlew.bat :app:assembleDebug :app:testDebugUnitTest`（macOS/Linux 使用 `./gradlew`）。首次构建会下载、校验固定版本的原版试玩包与 Lite 模型，然后将它们打包进 APK；游戏运行不需要联网。APK 位于 `app/build/outputs/apk/debug/`。最低 Android 7.0，设备上的 Android System WebView 需要支持 WebGL 2。

安卓层用 Kotlin、CameraX 和 MediaPipe 跟踪挥拍，在独立线程中只处理最新帧；WebView 离线运行原版游戏，只接收离散的挥拍指令。补丁由 `app/rally21-motion.js` 提供，不绕过原游戏对出拍时机的判断。

## 发布安卓 APK

在 **Actions → Publish Android APK → Run workflow** 选择 `main` 并运行。流程检出当时最新的 `main`，构建并发布 `shuttle-motion-release.apk` 到 [GitHub Releases](https://github.com/gongpx20069/shuttle-motion/releases)。不会发布 debug 包。

## 参考与许可

- [MediaPipe 官方 Android 姿态示例](https://github.com/google-ai-edge/mediapipe-samples/tree/main/examples/pose_landmarker/android)：Apache-2.0，参考相机与姿态识别集成。
- [Pose Landmarker Lite 模型](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite)：Apache-2.0，构建时下载并打包。
- [世界羽联 Shuttle Time 教学手册](https://shuttletime.bwfbadminton.com/teacher-manual)：动作参考，不随游戏分发。

本仓库自研的安卓体感层和适配器采用 [Apache-2.0](LICENSE)。该许可不覆盖《最后一拍》的游戏代码或美术；原版内容不纳入本仓库源码，APK 保留原版的 [版权与第三方声明](https://bearcoder6.github.io/BadmintonWorld-Play/credits.txt)。发布衍生版本请自行取得相应授权。
