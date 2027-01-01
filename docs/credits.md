# 来源与许可

[总目录](../AGENTS.md) · [开发与发布](development.md)

Shuttle Motion 安卓版基于 Bearcoder6 的 [《最后一拍 RALLY 21》](https://github.com/Bearcoder6/BadmintonWorld-Play)，经作者授权进行体感改编并分发安卓 APK。浏览器版在本机运行玩家选择的 App 内置球场，Pages 不另行托管原作游戏包。

本仓库自研的安卓体感层和适配器采用 [Apache-2.0](../LICENSE)。该许可不覆盖《最后一拍》的游戏代码或美术；原版内容不纳入本仓库源码，APK 保留原版的 [版权与第三方声明](https://bearcoder6.github.io/BadmintonWorld-Play/credits.txt)。发布衍生版本请自行取得相应授权。

- [MediaPipe 官方 Android 姿态示例](https://github.com/google-ai-edge/mediapipe-samples/tree/main/examples/pose_landmarker/android)：Apache-2.0，参考相机与姿态识别集成。
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision)：浏览器版从 jsDelivr 加载固定版本的 JS 和 WASM。
- [Pose Landmarker Lite 模型](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite)：Apache-2.0，构建时下载并打包。
- [世界羽联 Shuttle Time 教学手册](https://shuttletime.bwfbadminton.com/teacher-manual)：动作参考，不随游戏分发。
