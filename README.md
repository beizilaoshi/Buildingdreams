# 筑梦启动器

Windows Minecraft Java 版启动器，开发者：杯艺宣。提供独立实例、原版和 Fabric / Quilt / Forge / NeoForge、Modrinth / CurseForge 资源搜索与安装、整合包导入、`.mrpack` 导出、Java 自动管理、微软/本地身份、开场动画和玻璃主题。首页采用指定的大背景与底部双卡片，支持读取官方玩家皮肤头像；版本与资源浏览按 PCL 交互扩展。

## 使用

当前发布包基于已独立审阅的 `4e9570f`（含生图 Logo 与先浮现标志、再从中心展开 UI 的开场），新增本地 Mod 批量管理、卡片式启动选项、所选游戏停止/取消及脱敏 PowerShell 启动脚本导出。版本修复与目录维护仍是未完成源码，不包含在本次包中。后续缺失功能优先按模块选择性移植 PCL 业务逻辑，再逐步调整；完整 PCL 对齐尚未完成。

发行文件位于 `release/`：`*-portable.exe` 双击运行，`*-nsis.exe` 为可选择目录的安装程序。`SHA256SUMS` 用于校验下载完整性。未配置代码签名，Windows 可能显示未知发布者；开发者名称属于产品信息，不代表签名认证。便携版指无需安装的程序，默认用户数据仍保存到 Windows 应用数据目录。可设置 `ZHUMENG_DATA_DIR` 将数据隔离到自己选择的目录。

1. Java 默认按游戏与加载器要求自动选择；缺少兼容运行环境时下载并校验官方 Temurin，保存在启动器数据目录，不修改系统 Java。设置中可关闭自动下载、指定全局或实例 Java，也可明确下载某个系列。当前自动获取支持 Windows x64；Java 7、部分旧 Forge 所需历史 Java 8 更新需手动提供。本程序安装包不附带 Java。
2. 创建本地身份，或配置微软应用客户端 ID 并完成设备代码授权。在“下载”顶部查看最新版本，或展开正式版、预览版、远古版、愚人节版；点击版本进入安装配置，选择加载器后确认安装。
3. 主页选择身份和实例后启动，游戏库可查看启动日志。也可导入已有包含 `versions` 的游戏资源目录。微软身份显示官方皮肤头像；本地身份、未提供皮肤或网络失败时明确显示默认头像。头像展示不代表修改游戏内皮肤。
4. 模组搜索显示项目图标、名称、作者与简介；支持 PCL / MC百科快照中的中文别名及中文标签，原名仍单独保留。点击进入详情，按 Minecraft / 加载器分组选择具体版本，也可继续查看前置项目。可另存为文件，或确认安装到指定游戏并自动处理必需依赖。本地 JAR、启停、删除与更新检查仍在模组页。同页的资源包、光影、数据包卡片支持搜索和独立安装；数据包需明确选择已有存档，光影需另有兼容的 Iris / OptiFine，资源安装只处理所选文件。
5. 整合包搜索同样先进入项目详情；选择版本后输入新游戏名称安装，另存为是独立操作。本地 `.mrpack` / CurseForge ZIP 可预览后导入。导出前查看路径与大小并明确勾选本地覆盖文件，默认不勾选；有下载来源且哈希匹配的文件保留为引用。账号、令牌等已知敏感文件名、日志与存档强制排除，但普通配置内容仍可能含隐私，分享前请自行检查。
6. 右上角“任务”可查看进度、取消或重试，下载页保留相同任务列表。“通知”可回看本次页面会话最近 30 条反馈；清除通知不会取消任务。浮动提示最多 3 条，错误没有定时消失，超出浮动数量后仍保留于记录。

## 微软登录与凭据

需自行注册并获准用于 Minecraft 登录的 Microsoft 公共客户端应用，将其 Application (client) ID 填入“设置 → 微软客户端 ID”，启用设备代码/公共客户端流程。输入的是公开客户端 ID，不是 client secret。按界面给出的固定验证网址和一次性代码在浏览器授权；启动器会依次验证 Microsoft、Xbox、Minecraft entitlement 与 Java profile。无游戏所有权不会登记成可用微软身份。具体许可及应用访问资格由服务提供方控制。

Windows 账号库通过 Electron safeStorage / DPAPI 加密保存；渲染页面只取得身份摘要。不要共享账号库、用户数据目录或授权代码。本地身份用于离线/本地场景，不能代替正版所有权或登录正版服务器。真实微软授权需用户交互，本次自动验收未使用真实微软账号；精确验收范围见 docs/verification.md。

## CurseForge 受限文件

搜索页可选择 Modrinth 或 CurseForge。使用 CurseForge 需在“设置 → 内容来源”输入自己的合法 API key，可仅本次会话使用或通过 Windows DPAPI 加密保存；提交后输入框清空，页面只显示配置状态。未配置时有明确提示。禁止分发、缺少下载链接或仅提供不支持的哈希时，会保留文件信息及官方页面入口；不会推算链接或跳过校验。实际发行包的加密保存/重启/清除已验证，真实授权 API 搜索安装尚未使用真实 key 验收。

未提供 API key 时，预览会列出所缺 projectID / fileID。自行从有权访问的项目页面获取对应文件，在每一行选择文件，并明确目标为模组、资源包或光影包（JAR 默认模组，ZIP 需明确类型）。程序计算 SHA1，检查普通文件、大小、重名和目标路径；所有必需文件补齐后才能安装。可选文件可以省略。

也可在本次导入中填写有效 CurseForge API key；它仅在主进程用于官方 API 请求，不写进设置或导出包。API 禁止下载或没有有效校验和时仍需手动补齐；不会绕过作者分发限制。不要把 key 写入代码、截图或提交记录。

## 开发、验证与打包

要求 Windows x64、Node.js 22.12+、npm 和网络访问。推荐使用锁文件安装：

```powershell
npm ci
npm run dev
npm run verify          # 类型、单元、生产构建、真实 Electron UI 测试
npm run smoke:shell     # IPC / 渲染隔离 smoke
npm run smoke:network   # 真实上游下载，隔离到 validation/live，可能占用数 GB
npm run dist            # release/ 下生成 portable 和 NSIS
npm run verify:package  # 检查 asar/资源/许可/产物并生成 SHA256SUMS
node scripts/smoke-package.cjs # 启动实际发行版、DPAPI/页面截图/禁用GPU/便携解压启动
node --test scripts/package-smoke-guards.test.cjs # 验收脚本的失败/端点碰撞回归（需已有发行版）
```

联网脚本只操作工作区 `validation/live`，不会触碰已有游戏。重跑可复用已发布的成功实例；下载仍执行服务校验。可用 `$env:SMOKE_STAGES='metadata,fabric,mods'` 只重跑对应阶段。完整阶段为 metadata、vanilla、fabric、quilt、forge、neoforge、mods、pack、launch；后一阶段依赖前一阶段产生的隔离实例。首次运行需要完整网络与磁盘空间。launch 使用临时本地身份启动真实原版 Java 子进程，达到初始化标记后仅停止此次返回的 PID。

`npm run dist` 使用仓库内已复制素材和图标，不读取原始美术来源。可选 `electron scripts/make-icon.cjs` 从许可开场图重新生成 ICO。不得将 `validation/` 或自己的账号数据打入发行版。

许可及来源见 THIRD-PARTY-NOTICES.md、ASSET-SOURCES.md、生成的 runtime-dependencies.json 与 licenses.txt；发行版附带 Electron/Chromium 完整通知。项目采用新架构；导入游戏的数据目录兼容规则参考 PCL 少量相关代码并以 TypeScript 实现，详见 docs/source-references.md。复用许可美术和 MIT XMCL。测试、真实联网、桌面截图与限制分别记录于 docs/verification.md。

主题、加载器等一般选项使用可见卡片；账号和游戏切换使用卡片选择对话框。Minecraft 与项目版本按最新截图要求使用可展开的分组列表，并支持搜索、筛选及分批显示。游戏库始终使用卡片，密度可在个性化页调整。

全部 PCL 功能的对照与后续进度见 [功能清单](docs/pcl-parity-inventory.md)。目前已完成指定首页、真实头像、版本分类、紧凑项目介绍卡片、双源五类资源浏览/安装、中文别名/标签搜索、Java 自动管理，以及参考 Cupbox 的任务和通知界面。完整功能对齐仍在继续；本地 Mod 批量管理、外置认证、额外加载器、联机等开放项不计为已完成。
