# 来源与许可

[总目录](../AGENTS.md) · [开发与发布](development.md)

网页版「光羽」使用 [Shuttle Rally 3D 的比赛核心](https://github.com/Haruu315/shuttle-rally-3d/tree/9e8112b2eae32f3b63291613d4583cbe2cfe0404/src/core)（[MIT，Haruu315](https://github.com/Haruu315/shuttle-rally-3d/blob/9e8112b2eae32f3b63291613d4583cbe2cfe0404/LICENSE)）和 [Three.js](https://github.com/mrdoob/three.js/blob/r180/LICENSE)（MIT）。场馆、虚构球员、动画和中文界面独立制作，不依赖安卓游戏包。

Shuttle Motion 安卓版基于 Bearcoder6 的 [《最后一拍 RALLY 21》](https://github.com/Bearcoder6/BadmintonWorld-Play)，经作者授权进行体感改编并分发安卓 APK。

本仓库自研的安卓体感层和适配器采用 [Apache-2.0](../LICENSE)。该许可不覆盖《最后一拍》的游戏代码或美术；原版内容不纳入本仓库源码，APK 保留原版的 [版权与第三方声明](https://bearcoder6.github.io/BadmintonWorld-Play/credits.txt)。发布衍生版本请自行取得相应授权。

- [MediaPipe 官方 Android 姿态示例](https://github.com/google-ai-edge/mediapipe-samples/tree/main/examples/pose_landmarker/android)：Apache-2.0，参考相机与姿态识别集成。
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision)：浏览器版从 jsDelivr 加载固定版本的 JS 和 WASM。
- [Pose Landmarker Lite 模型](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite)：Apache-2.0，构建时下载并打包。
- [世界羽联 Shuttle Time 教学手册](https://shuttletime.bwfbadminton.com/teacher-manual)：动作参考，不随游戏分发。
- 徒手动作参考：[正手平抽](https://badminton-insight.com/how-to-hit-the-forehand-drive-in-badminton/)、[杀球](https://badminton-insight.com/how-to-smash-in-badminton/)、[网前扑球](https://badminton-insight.com/how-to-play-a-net-kill-in-badminton/)。用肩、肘、腕的相对轨迹近似出拍，不能判断真实拍面、握拍或球的旋转。
- Badminton Insight：[高远球](https://badminton-insight.com/how-to-do-a-forehand-clear-in-badminton/)、[高远、吊球和杀球的共同准备](https://badminton-insight.com/how-to-play-an-attacking-punch-clear-in-badminton/)、[勾对角](https://badminton-insight.com/how-to-play-a-cross-court-net-shot-in-badminton/)、[挑球步法](https://badminton-insight.com/lifting-in-badminton/)。仅参考技术要点，动作阈值为游戏设定。
