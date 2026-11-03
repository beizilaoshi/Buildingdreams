# 筑梦启动器 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付具有全新液态玻璃界面、启动动画、自定义、游戏与加载器安装、Mod/整合包管理的 Windows 筑梦启动器。

**Architecture:** Electron 主进程管理实例、联网下载、账户与 Java 子进程；TypeScript 服务封装每项能力，以类型明确的 IPC 暴露给无 Node 权限的渲染进程。优先评估 MIT 的 XMCL 核心/安装器库作为独立项目依赖，不复制 PCL 整套代码；UI 与动画独立编写。

**Tech Stack:** Electron、TypeScript、Vite、HTML/CSS、Vitest、Playwright、electron-builder；ZIP 处理库与 XMCL 依赖在实施时检查当前导出接口并锁定版本。

**Spec:** ../specs/2026-11-03-zhumeng-launcher-design.md

## Global Constraints

- 产品名为「筑梦启动器」；开发者卡片仅「杯艺宣」，GitHub 为 https://github.com/beizilaoshi。
- 原始压缩包与 E:\测试 不改动；仅将选用美术复制进新项目，发布后不依赖来源绝对路径。
- 加载器首版覆盖 Fabric、Quilt、Forge、NeoForge；Mod 平台首版为 Modrinth，整合包支持 .mrpack 与 CurseForge manifest ZIP。
- 真正完成校验及登记后才显示安装成功；账户、受限下载与联网失败必须如实显示。
- 主进程不通过 shell 拼接启动命令；渲染进程禁用 nodeIntegration，启用 contextIsolation 和 sandbox。
- 不使用 PCL 整体源码或发行资源；如确有少量复用，先记录具体来源和授权适用范围。

## Review Focus

- 中文、空格和长路径的实例目录：扫描、安装与启动均应成功，Java 参数保持原样。
- 断网、取消或哈希不符：任务结束状态准确，临时文件清理，旧实例继续可用。
- 恶意 ZIP 路径、符号链接、重复路径和解压炸弹：导入前拒绝，不能写出实例边界。
- Mod 依赖环、版本冲突和不匹配加载器：有可理解诊断，不无限递归或覆盖不兼容文件。
- 缺 Java、过期账户、损坏配置与 WebGL 不可用：显示修复入口，玻璃降级后仍可操作。

## 文件与接口

- `src/shared/types.ts`：Settings、Instance、AccountSummary、TaskSnapshot、LoaderKind 和 IPC 类型。
- `src/main/index.ts`、`src/main/preload.ts`、`src/main/ipc.ts`：窗口、安全桥与受限命令路由。
- `src/main/services/{settings,instances,java,launch,accounts}.ts`：配置、实例、Java、启动与账户。
- `src/main/services/{tasks,network,install,loaders}.ts`：任务、下载、原版与加载器安装。
- `src/main/services/{modrinth,mods,packs,archive}.ts`：在线内容、Mod 管理、整合包和受限解压。
- `src/renderer/{index.html,main.ts,styles.css}` 及 `views/`、`components/`：应用壳、页面与控件。
- `public/assets/`、`scripts/`、`tests/`、`README.md`、`THIRD-PARTY-NOTICES.md`、`ASSET-SOURCES.md`：美术、构建验证及来源。

所有服务接收可替换网络/文件操作依赖，测试不依赖在线平台稳定性。运行时类型、接口和依赖导出以 TypeScript 编译与安装库的声明文件共同校验。

## Task 1：安全桌面壳与持久配置

**Files:** package.json、tsconfig.json、vite.config.ts、electron-builder.yml、src/shared/types.ts、src/main/index.ts、src/main/preload.ts、src/main/ipc.ts、src/main/services/settings.ts、tests/settings.test.ts。

**Interfaces:** `SettingsStore.read(): Promise<Settings>`、`SettingsStore.patch(patch: Partial<Settings>): Promise<Settings>`；`window.launcher.invoke(command, payload)` 仅允许已声明命令；`window.launcher.onTask(callback)` 返回解除订阅函数。Settings 按设计覆盖所有外观选项及 Java、账户客户端配置；输入字段运行时验证。

- [ ] 写 `settings.test.ts`：非法透明度被限制在 0–1；减少动态效果保存后可读取；损坏 JSON 恢复默认并保留备份；并发更新不丢字段。
- [ ] 执行 `npx vitest run tests/settings.test.ts`，确认未实现时失败。
- [ ] 创建项目与服务，原子写入配置，启动受限 Electron 窗口；拒绝子框架和非应用页面发起的 IPC、未知命令及超界参数。
- [ ] 执行上述测试与 `npm run typecheck`，检查通过后提交该任务文件。

## Task 2：实例、Java 和真实游戏启动

**Files:** src/main/services/instances.ts、java.ts、launch.ts、tests/instances.test.ts、tests/launch.test.ts。

**Interfaces:** `InstanceService.list(): Promise<Instance[]>`、`importDirectory(path: string): Promise<Instance[]>`；`JavaService.detect(): Promise<JavaRuntime[]>`、`inspect(executable: string): Promise<JavaRuntime>`；`LaunchService.launch(instanceId: string, accountId: string): Promise<{pid:number}>`。实例记录隔离 gameDir、游戏版本、加载器、内存和参数；启动读取解析后的版本继承链及库平台规则。

- [ ] 写测试：中文含空格路径能扫描；继承版本解析正确；缺失父版本报错；Java 与内存要求不满足时不 spawn；fake Java 捕获参数验证不经过 shell；退出码和日志脱敏可观察。
- [ ] 运行 `npx vitest run tests/instances.test.ts tests/launch.test.ts`，先确认失败。
- [ ] 实现实例扫描、Java 发现/检查和 XMCL 适配层；使用受控假可执行文件验证实际子进程边界，避免仅断言拼接字符串。
- [ ] 重跑测试与 typecheck；测试通过后提交。

## Task 3：下载任务、原版和四种加载器

**Files:** src/main/services/tasks.ts、network.ts、install.ts、loaders.ts、tests/install.test.ts、tests/loaders.test.ts。

**Interfaces:** `TaskService.start(label: string, job: TaskJob): string`、`cancel(taskId: string): Promise<void>`、`retry(taskId: string): string`；任务快照含状态、进度、速率和错误。`InstallService.installVanilla(instanceName: string, version: string): string`；`LoaderService.versions(kind: LoaderKind, minecraft: string): Promise<LoaderVersion[]>`、`install(instanceId: string, kind: LoaderKind, version: string): string`。

- [ ] 测试：本地 HTTP fixture 返回清单、依赖与资源；损坏哈希拒绝登记；取消清理临时文件；重试能恢复；四种加载器选择正确安装器并补齐依赖；Forge 处理器失败不能标记成功。
- [ ] 运行 `npx vitest run tests/install.test.ts tests/loaders.test.ts`，先确认失败。
- [ ] 核对已安装 XMCL 声明文件，封装其原版、Fabric、Quilt、Forge、NeoForge 安装流程；联网仅访问明确的 HTTPS 源，校验目标路径和校验和，任务支持实际中断。
- [ ] 跑测试和 typecheck；通过后提交。后续联网检查至少安装一个原版和 Fabric 实例，其余流程使用固定 fixture 覆盖并如实报告联网验证范围。

## Task 4：Mod 搜索、依赖与本地管理

**Files:** src/main/services/modrinth.ts、mods.ts、tests/mods.test.ts。

**Interfaces:** `ModrinthService.search(query: string, filter: ContentFilter): Promise<SearchPage>`、`versions(projectId: string, filter: ContentFilter): Promise<ContentVersion[]>`；`ModService.install(instanceId: string, versionId: string): string`、`list(instanceId: string): Promise<LocalMod[]>`、`toggle(instanceId: string, fileName: string, enabled: boolean): Promise<void>`、`remove(instanceId: string, fileName: string): Promise<void>`、`checkUpdates(instanceId: string): Promise<ModUpdate[]>`。

- [ ] 测试：游戏/加载器筛选发送正确；必需依赖安装一次；依赖环不会无限循环；不兼容版本被拒绝；文件名穿越被拒绝；启停只在实例 mods 目录改名，删除只作用于指定文件；更新不覆盖已有文件直到校验通过。
- [ ] 运行 `npx vitest run tests/mods.test.ts`，确认失败。
- [ ] 实现 Modrinth v2 适配与递归依赖解析，安装来源信息落盘；本地 JAR 导入、启停、删除、更新操作均返回可诊断结果。
- [ ] 测试及 typecheck 通过后提交。

## Task 5：整合包导入、安装与导出

**Files:** src/main/services/archive.ts、packs.ts、tests/archive.test.ts、tests/packs.test.ts。

**Interfaces:** `validateArchive(entries: ArchiveEntry[]): void`；`PackService.inspect(file: string): Promise<PackPreview>`、`install(file: string, name: string): string`、`export(instanceId: string, destination: string): string`。CurseForge 解析器返回明确的 `missingFiles`，须补齐并验证后才能完成安装；在线 Modrinth 整合包文件下载后进入同一管线。

- [ ] 测试：拒绝 ../、盘符、反斜线穿越、符号链接、大小写碰撞和超过总大小上限的 ZIP；fixture .mrpack 安装基础版本/加载器/文件/overrides；客户端不支持文件跳过；CurseForge 无 key 显示待补齐；失败不登记、不污染原实例；导出不包含账户信息、日志或存档。
- [ ] 运行 `npx vitest run tests/archive.test.ts tests/packs.test.ts`，确认失败。
- [ ] 实现临时目录事务、下载哈希校验、受限 overrides 解压和原子实例登记；.mrpack 导出仅包含允许发布文件和用户明确选择的覆盖项。
- [ ] 跑测试与 typecheck，通过后提交。

## Task 6：微软登录与账户状态

**Files:** src/main/services/accounts.ts、tests/accounts.test.ts。

**Interfaces:** `AccountService.beginMicrosoftLogin(): Promise<DeviceLogin>`、`pollMicrosoftLogin(loginId: string): Promise<AccountSummary>`、`list(): Promise<AccountSummary[]>`、`addLocal(name: string): Promise<AccountSummary>`。刷新令牌只在主进程，使用 Electron safeStorage；渲染摘要不含 accessToken。

- [ ] 测试：缺客户端 ID 明确报错；设备码 pending/expired/cancelled 状态；无游戏所有权不标为可正版启动；刷新失败清除可用登录状态；摘要和日志不含令牌。
- [ ] 运行 `npx vitest run tests/accounts.test.ts`，确认失败。
- [ ] 实现设备授权、Xbox/XSTS/Minecraft 身份与所有权检查，客户端 ID 可配置；本地测试身份明确标识。
- [ ] 跑测试和 typecheck，通过后提交；真实微软授权只在有有效客户端配置时验证。

## Task 7：完整界面、美术、开场与自定义

**Files:** src/renderer/ 下应用壳、views/{home,library,download,mods,packs,personalize,settings,about}.ts、components/{glass,opening,toast,dialog}.ts、public/assets/、scripts/copy-assets.mjs、ASSET-SOURCES.md、tests/ui.spec.ts。

**Interfaces:** 所有页面只通过受限 bridge 访问上述服务；任务页面订阅真实 TaskSnapshot，设置页面通过 SettingsStore 实时保存；新开场组件 `playOpening(settings: Settings): Promise<void>` 支持 Esc/点击/初始化失败收束。

- [ ] 编写 UI 用例：空库引导、版本选择安装、Mod 兼容性筛选、整合包预览/缺失项、启动错误、设置重启保持、开场跳过、开发者链接及键盘焦点。
- [ ] 运行 `npx playwright test tests/ui.spec.ts`，确认缺失行为失败。
- [ ] 复制设计选定的壁纸、标识与开场背景并记录来源；独立构建布局、导航滑块、玻璃效果与 2.4 秒「梦境凝光」动画。使用背景位移/SVG 或单个 WebGL 合成实现局部折射，GPU 不可用时退化为模糊玻璃；不绑定来源目录。
- [ ] 完成所有页面及空/错误/加载状态，所有动作连接实际服务；按设计实现各个性化选项、主题预览、恢复默认、配置持久化。
- [ ] 跑 UI 用例、typecheck；截图检查 1280×820 与 960×640、浅/深主题、减少动态效果和低性能降级，通过后提交。

## Task 8：联网验收、发行与文档

**Files:** scripts/smoke-network.ts、scripts/verify-package.mjs、README.md、THIRD-PARTY-NOTICES.md、docs/verification.md。

**Interfaces:** `npm run verify` 汇总 typecheck、单元测试和 UI 检查；`npm run dist` 生成 Windows portable 与安装包；发行路径由 electron-builder 配置固定为 release/。

- [ ] 添加发行检查：资源都在包内，package 名称正确，开发者为杯艺宣，不含来源绝对路径、令牌和无用旧项目内容。
- [ ] 跑全部测试、生产构建及联网版本列表、原版/Fabric 安装、Mod 搜索和 .mrpack 导入测试；结果区分自动化 fixture、实际联网和人工启动验证。
- [ ] 检查失败使用 systematic-debugging 定位，修复后只重跑受影响及必要回归检查。
- [ ] 打包并启动发行程序，保存各页面截图及测试记录；核对游戏启动结果，缺 Java/账户凭据等真实限制逐项记录。
- [ ] 文档写明运行命令、功能、Java 需求、账户客户端配置、CurseForge 受限文件处理和所有来源许可。最后执行代码审阅，处理实质问题，再提交最终成果。

## 计划自审

已覆盖设计的全部页面、动效、个性化、下载/启动、四种加载器、Mod 与两类整合包；上述五类高风险输入均有归属任务与具体测试。共享接口以 types.ts 约束，实施时不让渲染进程接触账户令牌或任意文件系统 API。

建议执行方式：当前会话由主代理逐项实现，完成后使用独立审阅代理检查整体。这样共享的实例/任务接口可连续验证，也避免为每个小任务重复装载全部上下文。
