# OptiFine / LiteLoader 组件切片验证（2026-11-13）

来源证据：本地 `D:/下载/PCL-2.12.7.3.zip` 中 `Modules/Minecraft/ModDownload.vb` 的 OptiFine/LiteLoader 列表，`Pages/PageDownload/ModDownloadLib.vb` 的保存/安装与组合选择。仅参照行为，新增实现未复制其源码。现有四种 LoaderKind 不变；独立 components IPC/model。

当前交付：下载页独立卡片，按 Minecraft 查询，用户选择后保存 JAR 与 provenance，或基于原版创建新的 owned 实例；OptiFine 经现 JavaService 选 Java、明确点击安装才执行 Java Patcher、shell:false、取消杀子进程并等关闭后回滚。LiteLoader 用已验证历史 MD5 的 JAR 与远端校验后的 Maven 依赖构造版本，不运行安装器。原实例不变，新实例的 game 目录为空。下载接全局并发/限速，64MB 上限，ZIP 读取大小限制。

官方资料：
- [XMCL Installer 主文档](https://xmcl.app/en/core/installer)，本地 @xmcl/installer 6.1.2 声明/实现已核对。复用其 `generateOptifineVersion`，没有调用其默认 HTTP LiteLoader manifest 或受安装器类常量控制输出路径的 OptiFine 安装流程。
- [BMCLAPI 文档](https://bmclapidoc.bangbang93.com/)；实际 HTTPS 查询验证与源文档交叉核对。
- [OptiFine Copyright](https://optifine.net/copyright)：专有软件，作者限制公开再分发。项目不打包或重新托管 OptiFine，只在用户选择时从 BMCLAPI 下载供个人使用；镜像来源和第三方执行在 UI 说明。OptiFine 镜像元数据未发布 digest，provenance 的 SHA256 只是本地记录，不冒称发布者验证。
- LiteLoader 的历史下载以 BMCLAPI 元数据 MD5 校验，只当作历史传输校验。未复制/打包 LiteLoader 源码或二进制，未对未经核实的源码许可作再授权承诺。

安全联网实测（仅获取元数据/二进制，不运行下载的 Java）：
- `/optifine/1.20.1`：HTTP 200，包含 HD_U:I6。
- `/liteloader/list?mcversion=1.12.2`：HTTP 200，1.12.2-SNAPSHOT，MD5 `1420785ecbfed5aff4a586c5c9dd97eb`。
- 文档旧 `/liteloader/download?mcversion=1.12.2&type=SNAPSHOT` 实测404；改走 `/maven/com/mumfrey/liteloader/1.12.2-SNAPSHOT/liteloader-1.12.2-SNAPSHOT.jar`，最终HTTPS USTC镜像，200，1680383 bytes，MD5与元数据一致，SHA256 `d7d6dbfb704e5e4393d4337c4af0ba21f680a6d42b36ddae4a2c7db59885d30e`。
- `/optifine/1.20.1/HD_U/I6`：最终HTTPS BMCLAPI Sakura节点，200，7145205 bytes，PK JAR，SHA256 `0b67cb670aedf2e55a982f3d52b6d53e46791a0c984aa1d2ee58100fc9bfc650`（本地观测，非信任根）。

自动验证：`npx vitest run tests/install-components.test.ts` 13 tests pass：严格IPC参数、元数据路径约束、owned独立发布、依赖失败回滚、MD5篡改、重命名/显式jar解析、OptiFine选择Java且禁shell、Patcher失败回滚、真实XMCL依赖URL解析、两种组件新profile客户端JAR字节及源文件保留、重命名继承profile客户端JAR复制。测试模拟Java执行；尚未以真实游戏JAR完成OptiFine修补或启动游戏。

补充回归：先观察到ASM URL错误及两种组件目标客户端JAR不存在的3项失败，再修复。LiteLoader ASM坐标明确设置 `https://maven.minecraftforge.net/`；本地官方 `@xmcl/core` 2.15.1 的 `resolveLibrary` 在无downloads时拼接 `lib.url || https://libraries.minecraft.net/`，测试经真实 `Version.parse` 断言最终ASM URL。两种组件在发布前从 `componentBaseJar` 解析的客户端JAR复制到新 `versions/<id>/<id>.jar`，符合启动路径 `pinVersionJar` 约定，避免离线启动因缺少新id JAR触发修复。

仍开放：Forge+OptiFine/LiteLoader 组合、多组件组合、Fabric API 自动搭配、OptiFine 官方源回退、LiteLoader 安装器本体（当前保存的是可安装的运行JAR）、真实各年代版本启动验收。现UI和服务明确拒绝已有加载器组合，不把组件切片当成整个PCL安装覆盖完成。

Fix round 2：新增真实 `Version.parse` 参数断言，先复现重命名继承profile丢失username/accessToken/gameDir占位符的失败。LiteLoader子profile现仅声明增量现代 `arguments.game`（tweakClass），由XMCL保留完整继承参数；不从直接parent拼接legacy字符串，也不字符串化条件规则对象。覆盖legacy继承链全部占位符、现代features条件参数对象及JVM参数原样保留。Focused验证14/14通过；等待原reviewer复审。
