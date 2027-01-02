# Shuttle Motion

用一个摄像头玩体感羽毛球。单人对战电脑，或两个人并排对打。

**[下载安卓 APK](https://github.com/gongpx20069/shuttle-motion/releases/latest)** · **网页版已暂停并下线**

项目使用《最后一拍》的原版球场、人物和比赛逻辑。[Bearcoder6 的原版入口](https://bearcoder6.github.io/BadmintonWorld-Play/)不包含我们的体感控制。

选择单人或双人，点「开启体感」并允许摄像头访问。请徒手玩，留出挥臂空间。

双人时，镜像左侧 P1 控制近场，右侧 P2 控制远场。角色自动跑位，先得 7 分获胜。

[挥拍与投屏指南](docs/play.md) · [来源与许可](docs/credits.md)

[双手机局域网手柄](docs/play.md#双人手机手柄局域网)需要电脑运行本地 HTTPS 服务，不使用摄像头。

## Python 桌面版

安装 Conda 后，在克隆下来的 `shuttle-motion` 仓库根目录执行：

```powershell
conda env create -f desktop\environment.yml
conda run --no-capture-output -n shuttle-motion-desktop python -m desktop.play
```

第一行只需执行一次，以后用第二行启动。首次启动会自动下载并校验原版游戏，不需要打包或使用摄像头。默认用键鼠；P1、P2 手机扫码挥拍需要配置局域网 HTTPS，见[桌面版扫码指南](desktop/README.md#双手机扫码)。
