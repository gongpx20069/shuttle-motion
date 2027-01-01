# Shuttle Motion 总目录

## 文档

| 要做什么 | 从这里开始 |
| --- | --- |
| 下载和开始游戏 | [README](README.md) |
| 了解玩法 | [单人](docs/play.md#单人练习) · [双人](docs/play.md#单摄双人对战) · [挥拍](docs/play.md#架拍与挥拍) · [投屏](docs/play.md#投屏) |
| 修改与发布 | [体感输入](docs/development.md#体感输入) · [本地构建](docs/development.md#本地构建) · [发布](docs/development.md#发布) |
| 确认授权范围 | [来源与许可](docs/credits.md) · [LICENSE](LICENSE) |

## 源码

| 职责 | 入口 |
| --- | --- |
| 安卓入口、相机与模式切换 | [MainActivity.kt](app/src/main/java/org/shuttlemotion/MainActivity.kt) |
| 挥拍识别与双人分区 | [motion](app/src/main/java/org/shuttlemotion/motion) · [对应测试](app/src/test/java/org/shuttlemotion/motion) |
| 相机预览与骨架绘制 | [ui](app/src/main/java/org/shuttlemotion/ui) |
| 游戏接入 | [WebView 桥接](app/src/main/java/org/shuttlemotion/game/RallyView.kt) · [球路与双人对战](app/src/main/js/game/rally21-motion.js) |
| 应用图标 | [羽毛球矢量图](app/src/main/res/drawable/shuttle.xml) · [自适应图标](app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml) · [旧版图标](app/src/main/res/mipmap-anydpi/ic_launcher.xml) |
| 应用配置、依赖和资源打包 | [AndroidManifest.xml](app/src/main/AndroidManifest.xml) · [build.gradle.kts](app/build.gradle.kts) |

README 只留玩家上手所需的信息。详细文档放在 `docs/`，新增或移动文档时同步更新本页和相关链接。
