# 基岩版 Windows 登录工具

独立进程使用 [LeviLauncher v1.1.0](https://github.com/LiteLDev/LeviLauncher/tree/6835119045781f8489fb5ba11a3c40df81a35d2a) 的账号、Windows 窗口及 Xbox 模块。工具采用 GPLv3，参阅 COPYING。source.zip 包含构建使用的源码、依赖及许可声明。入口文件为 cmd/zm-login/main.go。

在 Windows x64 解压 source.zip 后，在解压目录使用 Go 1.27.5 编译。

```powershell
go build -mod=vendor -trimpath -buildvcs=false -ldflags="-s -w" -o login.exe ./cmd/zm-login
Get-FileHash login.exe -Algorithm SHA256
```

修改入口时同步更新压缩包、可执行文件和主进程校验值。启动器只接收登录结果或错误码，Windows 账号选择由系统完成。游戏许可仍由基岩版组件检查。
