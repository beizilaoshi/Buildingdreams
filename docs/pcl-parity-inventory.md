# PCL 2.12.7.3 功能对照清单

> 此文件为早期历史盘点，部分状态已经过时。当前差距与补齐进度见 [2026-11 功能对照](pcl-parity-2026-11.md)。

核查时间：2026-11-04。只读检查 `D:\下载\PCL-2.12.7.3.zip`，使用 Python `zipfile` 直接读取条目；未整包解压、修改或重打包原档案。本文是静态源代码盘点，不是端到端可用性认证。当前工程的状态以本次读取时的 `src` 为准，并行开发可能随后改变状态。没有运行测试套件。

## 状态定义及证据约定

- **已有**：当前代码存在对应服务、命令和可见入口；不代表本次已做真实账号、游戏或网络验证。
- **部分**：基本能力存在，但 PCL 的重要子功能或入口仍缺。
- **缺失**：当前共享命令、服务或视图未发现对应能力。
- **外部依赖**：功能需要 OAuth 应用、第三方认证端、联机二进制/节点或远端内容；不能把占位、下载链接或不可用服务算作实现。

下表 PCL 路径均相对于压缩包内 `PCL-2.12.7.3/Plain Craft Launcher 2/`。当前工程路径相对于 `E:\筑梦启动器`。依据是实际页面、设置选项和方法，未计算复用比例，也不对授权作判断。

## 对照矩阵

| 功能组 | PCL 源码证据 | 当前状态及工程证据 | 仍需完成的具体行为 |
|---|---|---|---|
| 首页选择账号、版本并启动 | `Pages/PageLaunch/PageLaunchLeft.xaml.vb`；`Modules/Minecraft/ModLaunch.vb: McLaunchStart` | **已有基础**：`views/home.ts` 调用 `launch.start`，可选账号/实例 | 恢复用户指定的旧电影感截图首页是本项目视觉需求；不能以 PCL XAML 或普通卡片首页冒充截图还原 |
| 自定义首页 | `Pages/PageLaunch/PageLaunchRight.xaml.vb: RefreshReal, OnlineLoaderSub, LoadContent, ForceRefresh, ClearCache`；`PageSetupUI.xaml` 空白/预设/本地/联网选项 | **缺失**：当前 `home.ts` 只有固定 DOM | 本地/远程内容、预设、刷新与缓存、错误回退、教程；跨技术栈需要限定能力的内容模型，不能直接执行任意 WPF XAML |
| 首页事件体系 | `Modules/ModEvent.vb: CustomEvent.EventType, Raise, EventSafetyConfirm` | **缺失**：无自定义事件解释器 | 打开网页/文件/帮助、命令、启动、复制、刷新、提示、导航、整合包、下载、设置/变量、加入房间、更新等；PCL 对执行类事件含确认逻辑 |
| 微软正版账号 | `ModLaunch.vb: McLoginMsStart, MsLoginStep1New, MsLoginStep1Refresh, MsLoginStep2…6` | **部分**：`services/accounts.ts: beginMicrosoftLogin, pollMicrosoftLogin, authenticate, getLaunchIdentity`；加密存储和刷新已存在 | 真实授权验证；需要有效 Microsoft client ID。账号摘要仅保存 name/uuid，profile 的 skins/capes 被丢弃 |
| 离线身份 | `PageLoginLegacy.xaml.vb: GetLoginData, IsVaild`；`ModLaunch.vb: McLoginLegacyStart, McLoginLegacyUuidWithCustomSkin` | **部分**：`accounts.addLocal` 及标准 OfflinePlayer UUID 已有 | 皮肤模式及用户选择，不能把离线账号误标为正版 |
| 外置认证 / LittleSkin | `PageLoginAuth*.xaml(.vb)`；`ModLaunch.vb: McLoginServerStart, McLoginRequestValidate, McLoginRequestRefresh, McLoginRequestLogin`；`PageInstanceSetup.xaml` | **缺失 + 外部依赖**：AccountSummary.kind 仅 local/microsoft | Yggdrasil 登录/刷新/验证、多角色选择、服务器 API/注册链接/名称、authlib injector 注入和实例登录限制 |
| 统一通行证 | `PageLoginNide*.xaml(.vb)`；`PageInstanceSetup.xaml` 服务器 ID、服主后台 | **缺失 + 外部依赖** | Nide 登录及皮肤；第三方端点是否继续可用须单独验证，源码存在不证明服务存续 |
| 真实玩家皮肤与披风 | `MySkin.xaml.vb: Load, Save, RefreshCache, ReloadCache, BtnSkinCape_Click`；`PageLoginMsSkin.xaml.vb: EditSkin, BtnSkinEdit_Click, BtnSkinSave_Click` | **缺失**：当前首页仅账号文本，AccountSummary 无 skin/cape 字段 | 取登录资料里的真实纹理、缓存及刷新、正确绘制头部外层/人物、保存 PNG、正版换肤与披风；无账号或网络失败必须明确回退，不能用固定假人冒充玩家 |
| 离线皮肤 | `PageSetupLaunch.xaml` 随机/Steve/Alex/正版玩家名/自定义及 1.19.2 以前适用提示 | **缺失** | 本地 PNG 选择、模型宽窄臂、缓存/重置；游戏内生效兼容性与 UI 展示分开验收 |
| Minecraft 启动、Java、参数 | `ModLaunch.vb: McLaunchPrecheck, McLaunchJava, McLaunchArgumentsJVM, McLaunchArgumentsGame, McLaunchNatives, McLaunchRun` | **部分（6A 自动 Java 已通过复审）**：共同版本/加载器兼容规则、已有 Java 自动选择、官方 Temurin 校验下载、明确系列、全局/实例手动覆盖及独立取消；真实17获取和21游戏初始化通过，发行版清单/重启复用通过 | 历史Java7/特定8更新仍手动，Windowsx64外自动分发未覆盖；游戏参数、窗口尺寸/全屏、窗口标题、自定义信息、服务器自动进入；不宣称完整PCL对齐 |
| 启动生命周期 | `ModLaunch.vb: McLaunchCustom, McLaunchWait, McLaunchEnd`；`Modules/Minecraft/ModWatcher.vb`；`PageSetupLaunch.xaml` | **部分**：launch.ts 有 spawn/log/exit；library.ts 日志入口 | 启动器隐藏/退出/恢复、进程优先级、高性能 GPU、启动前命令及等待、内存优化、GC 策略、Wrapper/Unsafe Agent 控制 |
| 崩溃诊断 | `Modules/Minecraft/ModCrash.vb: Collect, Import, Prepare, Analyze, AnalyzeCrit1/2/3, AnalyzeModName, Output` | **部分**：仅启动日志与异常退出码 | 崩溃日志/hs_err/最新日志收集、可解释原因分析、关联 Mod、手工导入和报告导出；不能把日志弹窗当作诊断 |
| 游戏目录与版本发现 | `PageSelectLeft.xaml.vb: AddFolder, CreateMcFolderInCurrentPath, Remove_Click, Delete_Click, Rename_Click, RefreshCurrent`；`PageSelectRight.xaml.vb` | **部分**：`instances.ts: importDirectory, mapGameDirectory, resolve` | 目录列表维护、创建、显示名、移除映射与删除文件区分、自动刷新；当前映射游戏数据路径不等于完整目录管理 |
| 版本列表、收藏、个性化 | `PageInstanceOverall.xaml(.vb): BtnDisplayRename_Click, BtnDisplayDesc_Click, BtnDisplayStar_Click, ComboDisplayLogo_SelectionChanged, ComboDisplayType_SelectionChanged` | **部分**：library.ts 搜索/收藏/选择/目录；Instance 无描述/图标/分类 | 重命名、描述、自定义图标、隐藏/常规/Mod/不常用/愚人节分类、删除版本及安全操作反馈 |
| 版本高级管理 | `PageInstanceOverall.xaml.vb: BtnManageScript_Click, BtnManageCheck_Click, BtnManageDelete_Click, BtnFolderSaves_Click, BtnFolderMods_Click` | **部分**：只有打开实例目录/日志 | 导出启动脚本、主动补全文件/修复、存档与模组目录快捷入口；launch.ts 缺文件报错不等于修复 |
| 独立设置/隔离 | `PageInstanceSetup.xaml`；全局 `PageSetupLaunch.xaml` | **部分**：实例 memoryMb/javaArgs/javaPath 与 gameDir 映射已有 | 跟随全局设置、隔离策略、游戏参数/标题/GC/前置命令、禁用更新、忽略兼容警告/关闭校验、实例服务器认证 |
| 原版安装与版本列表 | `ModDownload.vb: DlClientListMojangMain, DlClientListBmclapiMain, DlClientFix`；`ModDownloadLib.vb: McDownloadClientLoader` | **已有基础**：`install.versions, install.vanilla`、install.ts、download.ts | 分类/更新日志与官方/镜像选择仍需对照；补全校验策略不能只检查存在 |
| Forge/NeoForge/Fabric | `ModDownload.vb: DlForgeVersionMain, DlNeoForgeListMain, DlFabricListMain`；`ModDownloadLib.vb: McDownloadForgelikeLoader, McDownloadFabricLoader` | **已有基础**：loaders.ts 及 loaders.versions/install | PCL 推荐版本、更新日志、下载而不安装、复杂兼容矩阵需补齐 |
| OptiFine、LiteLoader、组合安装 | `ModDownload.vb: DlOptiFineListMain, DlLiteLoaderListMain`；`ModDownloadLib.vb: McDownloadOptiFineLoader, McDownloadLiteLoaderLoader, McInstallLoader, MergeJson, FabricApiDownloadListItem, OptiFabricDownloadListItem` | **缺失**：LoaderKind 只有 fabric/quilt/forge/neoforge | OptiFine、LiteLoader、Forge+OptiFine、Fabric API/OptiFabric 推荐及兼容条件，保留旧版支持 |
| Quilt | PCL `PageSetupSystem.xaml` 有忽略 Quilt 显示选项；实际安装器清单以 ModDownloadLib 为准 | 当前 **额外已有** Quilt loader | 不能因本项目有 Quilt 就代替 PCL 的 OptiFine/LiteLoader 范围 |
| 安装器和服务端文件单独下载 | `ModDownloadLib.vb: McDownloadMenuSaveServer, McDownloadMenuSave, OptiFineSave_Click, LiteLoaderSave_Click, ForgeSave_Click, NeoForgeSave_Click, McDownloadFabricLoaderSave` | **缺失** | 客户端/服务端 jar 和各 loader 安装器保存到指定位置 |
| 下载任务与网络策略 | `Modules/Base/ModNet.vb`、`ModLoader.vb`；`ModDownload.vb: DlSourceOrder, DlVersionListOrder, DlSourceAssetsGet, DlSourceLibraryGet`；`PageSpeed*.xaml` | **部分（4E 已复审）**：下载/哈希、真实进度/取消/重试；全局任务/通知面板、终态去重、30条会话记录及浮动反馈 | 来源优先级、超时换源、线程数、限速、跨目录复用、全局缓存与更完整任务详情；不宣称全部PCL网络调度 |
| Mod 搜索/详情/版本/安装 | `Pages/PageDownload/Resource/PageDownloadMod*`、`PageDownloadCompDetail*`；`ResourceSearcher.vb: GetCurseForgeAddress, GetModrinthAddress, Run` | **部分（4B 已复审）**：双源搜索/项目/版本/依赖安装，中文别名/标签、独立来源状态、紧凑图标/名称/作者/摘要卡片、主进程加密key | 真实授权CF联网仍需合法key验收；完整富文本介绍为可选后续；256项目边界重复依赖小项已由4C修复并覆盖256/重复边/257回归，不宣称完整PCL对齐 |
| 本地 Mod 管理 | `PageInstanceMod.xaml.vb: ReloadModList, InstallMods, EDMods, UpdateMods, DeleteMods, SearchRun` | **已实现本任务范围**：Task4C 实际 JAR 名称/版本/加载器、搜索、状态卡片、可见项批选/隐藏计数、原生多选导入、哈希快照批量启停/移除/更新与逐项报告 | 文件名始终为身份，不从文件名猜译名或兼容性。完整 TOML、任意加载器元数据及全量翻译仍不在此任务；证据见 Task4C 报告及 mods/local-mods-ui 测试 |
| 资源包 | `PageDownloadResourcePack.xaml(.vb)` 与 ResourceSearcher | **部分（4A/4B 已复审）**：双源搜索/图标作者/详情/MC版本/中文标签/另存为，校验ZIP到resourcepacks；MR Dark mode实网安装通过，CF真实字节事务fixture通过 | CF真实授权联网待验收；只安装明确所选文件，不宣称完整PCL对齐 |
| 光影包 | `PageDownloadShader.xaml(.vb)` 与 ResourceSearcher | **部分（4A/4B 已复审）**：双源搜索/详情/版本/中文标签/另存为，校验ZIP到shaderpacks；MR Complementary实网安装通过，CF事务fixture通过 | CF真实授权待验收；Iris/OptiFine需自行配置，不宣称已安装光影加载环境 |
| 数据包 | `PageDownloadDataPack.xaml(.vb)` 与 ResourceSearcher | **部分（4A/4B 已复审）**：双源逻辑datapack检索/中文名标签，ZIP到明确level.dat存档；MR Terralith实网安装、CF事务fixture通过 | CF真实授权待验收；最多200有效存档；不宣称全部必需依赖已安装 |
| 在线整合包 | `PageDownloadPack.xaml(.vb)`、ResourceSearcher | **部分（4B 已复审）**：双源搜索/紧凑详情/明确版本/另存为，新实例安装及受限文件清楚提示；CF受控base/loader/files事务通过 | 真实授权CF联网待验收，不以缺少文件注册成成功实例；其他包格式仍开放 |
| 本地整合包导入 | `ModModpack.vb: InstallPackCurseForge, InstallPackModrinth, InstallPackHMCL, InstallPackMMC, InstallPackMCBBS, InstallPackLauncherPack, InstallPackCompress` | **部分**：packs.ts: inspect/parsePack/install 支持 Modrinth/CurseForge | HMCL、MultiMC、MCBBS、PCL 启动器包、普通压缩包检测与安装；每种格式需真实样本验收 |
| 整合包导出 | `PageInstanceExport.xaml.vb: StartExport, ExportConfig, ImportConfig, GetAllRules, GetExtraFileLines` | **部分**：packs.previewExport/export，Modrinth 索引及文件选择已有 | PCL 启动器包、配置规则导入/导出、额外文件规则与联网检查，不能把一种 mrpack 导出算所有格式 |
| 联机 | `PageLinkMain.xaml.vb: JoinInternal, ValidateCodeFormat, InitConfig, InitPrepareDownload, InitLaunch, ProcessStart, RefreshPeer, GetPeerPing, TryExit` | **缺失 + 外部依赖**：当前无 link 命令/服务/视图 | EasyTier 房间创建/邀请码/加入/退出、端口与局域网游戏、IP复制、节点/延迟/NAT 状态、取消及崩溃恢复 |
| 联机设置 | `PageSetupLink.xaml` 优先直连/低延迟/自定义节点；PageLinkMain.GetTargetPeers | **缺失 + 外部依赖** | 配置 EasyTier 二进制版本及校验、公开节点/自定义节点。源码从 ServerConfig.Link 获取模块版本，公开节点来自 easytier.cn/meloong.com；不能假定 PCL 私有配置服务可沿用 |
| 主题、壁纸、动画 | `PageSetupUI.xaml`；`ModAnimation.vb` | **部分**：Settings 及 personalize.ts 有主题/壁纸/玻璃/动画/开场 | 多图轮换、更多定位/平铺、标题栏图文；本项目玻璃和电影感视觉为额外需求，非逐字复刻 PCL |
| 背景音乐 | `ModMusic.vb: MusicListInit, MusicControlPause, MusicControlNext, MusicRefreshPlay, MusicPause, MusicResume`；PageSetupUI | **缺失** | 文件夹播放列表、随机/顺序、音量、启动自动播放、游戏前后暂停/恢复 |
| 功能隐藏与隐私 | `PageSetupUI.xaml` 主页面/子页面/邮箱/Mod更新等隐藏，F12 临时显示 | **缺失** | 导航隐藏、临时显示、邮箱隐私；当前 navigationLabels 只是文字开关 |
| 系统设置 | `PageSetupSystem.xaml` | **部分**：settings.ts 读/写/reset | 下载源/版本源/社区源、线程/限速、缓存目录、设置导入导出、资源命名格式、游戏语言、更新提示、调试选项、多语言 |
| 帮助与文档 | `PageOtherHelp.xaml.vb`、`PageOtherHelpDetail.xaml.vb`、`Modules/Resource/WikiEntry.vb` | **缺失**：about.ts 及本地 README 不等价 | 帮助分类、搜索、详情、本地/远程帮助、刷新与页面事件 |
| 更新、公告与特殊服务 | `ModSecret.vb: UpdateCheckByButton, DownloadLatestPCL, UpdateRestart, UpdateReplace, InputPotatoCode, ThemeUnlock`；PageSetupSystem | **缺失 + 外部依赖** | 为筑梦自身设计签名更新/公告；PCL 更新包、赞助主题/土豆码/识别码的服务与权益不能拿本地空实现冒充可用，也不能随意指向 PCL 发布物替换筑梦 |
| 百宝箱 | `PageOtherTest.xaml.vb: StartCustomDownload, Jrrp, RubbishClear, MemoryOptimize, GetRandomCave, GetRandomHint` | **缺失** | 自定义下载、内存优化、垃圾清理、每日人品/提示/回声洞；远程内容是否可用另验 |
| 关于、反馈、投票 | `PageOtherAbout*`、`PageOtherLeft.xaml` | **部分**：about.ts、许可证展示、开发者入口已有 | 筑梦对应版本/反馈入口；原作者鸣谢和第三方通知须保留合理归属；PCL 专属投票与赞助不是自动继承的服务 |

## 建议中等规模工作组及验收

1. **首页与真实身份展示（最高优先）**：旧截图电影感布局、真实皮肤/头部外层、账号/版本选择与启动入口；分别验收有账号、离线、自定义皮肤、无网络与无实例。先扩展账号资料和缓存命令，再接 UI，禁止硬编码人物冒充登录皮肤。
2. **账号与服务器（最高优先）**：微软资料/皮肤/披风、外置 Yggdrasil、统一通行证、实例登录策略；真实服务及 OAuth client ID 属于独立外部验收条件。
3. **版本管理与修复（最高优先）**：重命名/描述/图标/收藏分类、目录管理、删除、文件补全、脚本导出、独立设置及全局继承。
4. **启动兼容性与运行状态**：窗口/GC/参数/前置命令、可见性、进程控制、诊断与报告；先定义持久化设置及 IPC 校验，再做真实进程验证。
5. **安装器完整性**：OptiFine/LiteLoader/组合安装、推荐 API、单独下载服务端/安装器；用新旧多个 Minecraft 样本防止只支持最新版本。
6. **资源中心扩展**：CurseForge+Modrinth、资源包/光影/数据包、详情版本/安装目标、模组批量管理；按资源类型明确目标目录和依赖。
7. **整合包兼容性**：HMCL/MMC/MCBBS/PCL/普通 zip 导入、导出规则与配置；每格式准备小型安全样本、失败回滚和路径验证。
8. **联机完整闭环**：EasyTier 二进制来源/校验、创建/加入/退出、节点/延迟、断线与进程恢复。与普通启动功能分开交付，不能用“打开网站”替代联机。
9. **个性化与内容**：自定义首页/事件/缓存、音乐、壁纸/标题栏、隐藏功能、帮助；执行型自定义内容需明确可信边界。
10. **系统、更新与支持**：网络策略/限速、设置导入导出/语言、筑梦自身更新与公告、百宝箱/帮助/反馈。无法继承的 PCL 私有服务明确标记服务依赖，避免假成功。

每组需由实现者完成源码变更后，交给独立审查者对照本矩阵检查服务、IPC、入口、持久化、错误处理与实际结果。本文只做盘点，未开始实现这些组，不能据此宣称全功能迁移完成。

## 后续实施记录（覆盖上表的初始快照）

- 2026-11-04，`084e682`：恢复用户指定电影感首页；游戏/账号卡片选择、官方皮肤头像与帽子外层、旧皮肤和失败默认状态、旧账号库兼容及异步切换保护已实现。Task1 独立审阅通过；实现者报告一次完整 120 项单元 + 12 项 Electron 回归通过，原始命令结果与源码断言已复审，最终批次仍会做控制器验收。此项仅覆盖头像展示，不包含完整换肤、披风、外置认证或离线游戏内皮肤注入。
- 2026-11-04，控制器实际联网调用生产 AppearanceService：公开玩家 Dinnerbone 的 UUID 对应官方 session profile → textures.minecraft.net → 合法 PNG 读取成功（归一化 5488 字节），证据 `validation/live-appearance.json`。这不使用账号凭据，不证明真实 Microsoft OAuth 已通过。
- `ab66e00` / `38c31d4`：版本分类、真实清单最新条目与发布日期、四类图标行、搜索和分批展示、独立安装配置及返回焦点已完成并通过独立审阅。控制器实际官方清单验证得到 922 条，正式版 112、预览版 740、愚人节版 9、远古版 61，最新为 26.3 / 26.4-snapshot-7；证据 `validation/live-catalog.json`。
- `d4fef61`：Modrinth 模组与整合包真实图标/名称/作者搜索、应用内项目详情、版本分组、前置项目、返回状态、明确文件另存为、捕获目标的模组安装、新名称整合包安装已完成并通过独立审阅。143 项单元与 16 项 Electron 回归通过；实际无模拟联网检查 Sodium 和 Fabulously Optimized 的图标、详情、21/12 个版本分组与返回状态通过，证据 `validation/content-live/report.json`。这不代表 CurseForge 搜索、其余资源类型或全部 PCL 功能已经完成；其余缺失行保持开放。

- Task4D (2026-11-04): selectively reused the original PCL / MC百科 Chinese-name snapshot and all five resource-page category mappings. Mod/datapack Chinese alias expansion now retains provider kind/MC/loader/tag facets, real IDs and original names; packs retain native names and never use the Mod dictionary. Visible tag cards/searchable more-tags dialog, Chinese badges, unavailable CF-only labels and main validation are implemented. Snapshot provenance/limits: docs/pcl-source-references.md and notices/pcl-content-data.txt. This does not add CurseForge credentials/search, database auto-updates, full-catalog translations or full PCL parity. Final verification and independent review evidence is recorded separately in the Task4D report.
