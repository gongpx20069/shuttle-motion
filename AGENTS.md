# Shuttle Motion 总目录

## 文档

| 要做什么 | 从这里开始 |
| --- | --- |
| 下载和开始游戏 | [README](README.md) |
| 在电脑上玩或部署 | [浏览器玩法](docs/play.md#浏览器版) · [构建与 Pages 发布](docs/development.md#网页版与-github-pages) |
| 了解玩法 | [单人](docs/play.md#单人练习) · [双人](docs/play.md#单摄双人对战) · [挥拍](docs/play.md#架拍与挥拍) · [投屏](docs/play.md#投屏) |
| 修改与发布 | [体感输入](docs/development.md#体感输入) · [本地构建](docs/development.md#本地构建) · [发布](docs/development.md#发布) |
| 确认授权范围 | [来源与许可](docs/credits.md) · [LICENSE](LICENSE) |

## 源码

`app/` 是安卓客户端，`web/` 是浏览器客户端，`desktop/` 是 Python 桌面客户端，`shared/` 存放客户端共用的资源。平台专用代码留在各自目录。

| 职责 | 入口 |
| --- | --- |
| 安卓入口、相机与模式切换 | [MainActivity.kt](app/src/main/java/org/shuttlemotion/MainActivity.kt) |
| 挥拍识别与双人分区 | [motion](app/src/main/java/org/shuttlemotion/motion) · [对应测试](app/src/test/java/org/shuttlemotion/motion) |
| 相机预览与骨架绘制 | [ui](app/src/main/java/org/shuttlemotion/ui) |
| 游戏接入 | [WebView 桥接](app/src/main/java/org/shuttlemotion/game/RallyView.kt) · [球路与双人对战](app/src/main/js/game/rally21-motion.js) |
| 共享资源 | [姿态模型地址与摘要](shared/pose-model.json) · [羽毛球矢量图](shared/res/drawable/shuttle.xml) |
| 浏览器界面与比赛 | [页面](web/index.html) · [样式](web/style.css) · [输入与相机](web/app.js) · [比赛控制](web/match.js) · [场馆](web/arena.js) · [球员模型](web/athlete.js) · [步法与挥拍](web/pose.js) |
| 浏览器体感与构建 | [后台推理](web/worker.js) · [挥拍与分区](web/motion.js) · [动作与球路测试](web/tests/motion.test.mjs) · [静态站构建](web/build.py) · [核心转译](web/compile.mjs) |
| 最后一拍体感网页版 | [原版球场外壳](web/rally/index.html) · [相机与游戏连接](web/rally/rally.js) · [构建](web/rally/build.py) |
| 最后一拍桌面版 | [运行和手机扫码](desktop/README.md) · [Python 窗口](desktop/play.py) · [首次启动准备](desktop/build.py) |
| 局域网手机手柄 | [HTTPS 配对服务](web/rally/serve.py) · [手机端](web/rally/phone.js) · [挥拍传感器判断](web/rally/sensor.js) |
| 原站单人体感插件 | [安装](docs/play.md#原站单人体感插件) · [相机与控制](web/plugin/controller.js) · [鼠标映射](web/plugin/swipe.js) · [脚本打包](web/plugin/build.py) |
| 安卓图标 | [自适应图标](app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml) · [旧版图标](app/src/main/res/mipmap-anydpi/ic_launcher.xml) |
| 应用配置、依赖和资源打包 | [AndroidManifest.xml](app/src/main/AndroidManifest.xml) · [build.gradle.kts](app/build.gradle.kts) |

README 只留玩家上手所需的信息。详细文档放在 `docs/`，新增或移动文档时同步更新本页和相关链接。
