# 最后一拍 · Desktop

Python 桌面版。不需要打开电脑浏览器，不使用摄像头。原版《最后一拍》在窗口内运行；手机浏览器仅作为扫码手柄。

## 运行

安装 Conda 后，在仓库根目录执行两行命令。不需要打包，也不需要 JDK、Android SDK 或 APK；第一次启动会自动下载并校验固定版本的原版游戏。

```powershell
conda env create -f desktop\environment.yml
conda run --no-capture-output -n shuttle-motion-desktop python -m desktop.play
```

之后只运行第二行，不需要 `conda activate`。`desktop.play` 不会注册系统命令。不带参数时只在电脑上使用原版键鼠操作。本地游戏资源与界面生成在 `build/rally-desktop`，不需要部署网页版。

## 双手机扫码

电脑和手机连接同一个 Wi-Fi。准备一个匹配电脑局域网 IP 或主机名、且三台设备都信任的 HTTPS 证书，然后启动：

```powershell
conda run --no-capture-output -n shuttle-motion-desktop python -m desktop.play --origin https://192.168.1.10:8443 --cert C:\certs\lan.pem --key C:\certs\lan-key.pem
```

替换示例 IP 和证书路径。若使用本地 CA，安装的是 CA 的公有证书，不要把私钥复制到手机。只在专用网络放行对应端口。

点桌面窗口的「双手机扫码」，两部手机分别扫 P1 / P2。支持直接读取传感器的浏览器会自动连接；要求权限的浏览器（例如 iPhone Safari）提示后需要点一次「允许动作权限」。两边上线后自动倒数开球。保持手机页面在前台，小幅上挥、下挥、横挥分别发送高远、杀球、平推意图；原游戏决定实际球路。握紧手机，不要甩动或松手。
