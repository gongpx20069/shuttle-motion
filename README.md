# Shuttle Motion

安卓体感羽毛球，基于 Bearcoder6 的 [《最后一拍 RALLY 21》](https://github.com/Bearcoder6/BadmintonWorld-Play)，其游戏和美术也是本项目的灵感来源。经作者授权进行体感改编并分发安卓 APK。手机前摄在本地追踪挥拍，相机视频不保存、不上传；使用系统镜像时，可隐藏预览以免把自己投到电视上。

## 开始练习

点顶栏右侧的 **投屏**，在系统投屏页选择电视并按提示确认，再返回游戏。若手机不提供该入口，请从控制中心打开「投屏」或「无线显示」。系统镜像也会显示相机小窗，不想投出自己时请先隐藏预览。

横放手机，固定在电视附近，前摄朝向自己。进入 **自由练习**，点 **开启体感** 并授权，确保两肩和挥拍手都入镜。可以在顶栏切换惯用手，按来球时机挥拍：

开启体感后，单打比赛和自由练习自动追球、回位，并在需要时尝试冲刺。无需操纵摇杆，关闭体感即恢复原来的跑位设置。角色仍有体力和速度限制，不会自动击球。对手触球前最多 350 毫秒的提前挥拍可以暂存；接到本拍指令后，不会用后续体感动作覆盖它。

想杀球时，先保持高位架拍，角色会在来球轨迹上寻找能赶到的更高击球点。看到对手出球后即可快速下挥，不需要本人起跳。后场来球足够高、角色有体力且来得及时会尝试跳杀；低球仍按实际高度处理。小窗的「杀球意图」是动作识别结果，顶栏显示游戏计划的球路。体感辅助对已接收的回球略微放宽距离和时间判定，不改变对手和触屏的击球范围。

先让肩、肘、腕入镜，架拍稍稳，看到小窗显示准备姿势再挥动。一次挥拍后会短暂进入收拍阶段，再重新架拍。下面是徒手游戏的操作约定，不是专业技术评分。

| 架拍和动作 | 按来球选择的球路 |
| --- | --- |
| 高位架拍，手腕高于肩和肘，向前上方伸展 | 高球打高远，低球挑高 |
| 高位架拍，快速向下压 | 高球杀球、网前扑球，低球按高度防守 |
| 高位架拍后轻缓下送，或身前短促轻放 | 高球轻吊、网前放网或防守挡网；发球时发短球 |
| 身前准备，再横挥或向前推 | 网前推球、中场平抽或接杀反抽。朝预览中的左、右挥可变线 |
| 低位准备，肘保持较低，向前上方挑 | 低球挑高；发球时发长球 |

右上角显示镜像预览、肩肘腕识别点、识别帧率、动作阶段和手腕相对速度。顶栏的「已接收」显示来球区域和游戏计划打出的球路，不代表一定打中。站位调好后，点 **隐藏预览** 即可关掉小窗，挥拍识别不会停止。

不需要真球拍；确保周围有空间。原版触屏操作和模式仍然可用；键盘 `1` / `2` / `3` / `4` 可分别测试横挥、上挥、下挥和轻放。手势是游戏输入，不是专业动作评分。系统投屏的兼容性与延迟因设备而异，本项目没有内置 Cast 接收端。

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
