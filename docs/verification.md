# Windows 发行验收（最新2026-11-05）
## 当前生图 Logo / 开场发布（4e9570f）

用户要求生图制作 Logo，并明确先浮现 Logo 再出现 UI。新 Logo 使用内置 image_gen 实际生成的 PNG，导航、开场、原生窗口和七尺寸 ICO 一致；原图未手绘替换，来源及最终提示词见同目录 superpowers/specs/2026-11-05-brand-imagegen.md。默认纯淡入600ms、保持至1250ms，随后真实UI/壁纸从中央向左右揭开1150ms，文字未缩放。关闭、减少动态效果、Esc、点击跳过、预览重入均有清理与焦点回归覆盖。

独立规格/质量审阅通过；唯一无关CSS小项已撤回复审，0未解决项。类型检查/构建及相关真实Electron5/5通过，未重复无关后端全套。真实启动28帧和采样视频在隔离worktree的validation/brand-opening；视频已复制到release/启动动画预览.mp4。当前source已快进整合到主工作目录，既有Task5未完成WIP保留且未入包；发布只从干净的品牌worktree构建。

最终validation-brand-{dist,package,desktop,animation,nsis}.log退出0；789asar项、33依赖清单、63编译文件逐字节相同（validation/brand-release/dist-asar.json）。实际发行EXE验证logo先出现/中段对称裁切/结束无clip或inert残留；桌面/DPAPI重启/禁用GPU/便携自解压通过。NSIS静态84文件/4目录/404498524字节通过，未执行系统安装。root release的EXE/app.asar与验收worktree哈希已逐项比较一致；包哈希见当前表。旧ca2bea5完整快照仍在validation/release-ca2bea5。

以下均为此前批次记录，以本节与当前哈希为准。

## 前一批发布验收（ca2bea5，2026-11-05）

按用户最新要求先发布已审阅的可用版本，后续缺失功能优先选择性移植 PCL。Task4C 与6B均经过独立审阅及修复复审；Task5版本维护源码未完成，未混入发行包。以下旧批次段落是历史验收记录，以本节及当前哈希表为准。

隔离 `git archive ca2bea5` 快照在 `validation/release-ca2bea5` 构建。共享依赖链接首次使许可清单路径不正确，检查明确失败，记录 `validation-launch-{dist,package}-preflight.log`；以 Node `--preserve-symlinks` 重新生成后完整重打包，未修改产品源码。最终 `validation-launch-{dist,package,desktop}.log` 均成功。788项asar、33项依赖清单、62个编译文件逐字节一致（`validation/release-ca2bea5/validation/dist-asar.json`）。实际EXE的DPAPI、本地身份重启、禁用GPU、运行许可及便携包所有权/隔离检查通过；NSIS静态84文件/4目录/403393531字节通过（`validation-launch-nsis.log`），未执行系统安装/卸载。

实际发行EXE的卡片设置保存/重载、空闲状态IPC和本地脱敏脚本导出通过（`validation-launch-feature.log`、快照下`validation/launch-feature/report.json`）。保存对话框受控替换，未启动游戏；真实游戏证据为源码阶段1.21.1以1100×700初始化并停止owned PID33456，非真实微软账号游玩认证。脚本只导出实际argv，不包含前命令或窗口编排；显卡路由仍由系统决定。

4C最终覆盖39单测/3Electron；6B修复覆盖25单测/1Electron及真实960×640双主题上下滚动与Save可达性。6B一次全量记录为311/312单测（旧内容安装5秒超时，定向11/11通过）、29/30Electron（发现原生select，修为卡片后定向2/2通过），未虚称一次全绿。最终类型检查/构建通过。完整报告及独立结论在SDD任务4C/6B报告中。

发布目录EXE和app.asar与验收快照哈希一致；先前9882aed包保留在`validation/release-previous-9882aed`。原始档案、美术和参考项目未改动。原PCL两张截图已保留原release路径。真实微软OAuth、授权CF联网、完整PCL功能仍未全部验收。


## 历史紧凑卡片与任务/通知发行验收（9882aed）

Task4B 双源浏览/安装及紧凑项目卡片、Task4E 全局任务/通知、Task4F 构建清理分别通过独立规格和质量审阅。卡片实测约95像素高、44像素图标，查询/版本/搜索同排；1280×820首条结果顶部约523像素，960×640约512像素，未出现横向溢出。首页保持原布局；任务/通知390像素面板、30条会话记录、3条浮动提示，实际取消/重试、终态去重、计时暂停、键盘/焦点均有回归。未知来源 Java 取消文案及进度过度播报小项已关闭。

源码证据：`scratch/pcl-curseforge-verify.log` 276单测、类型/构建通过，Electron21/22后恢复旧提示文字，受影响3/3通过；随后流错误回归38/38、事务11/11通过。任务/通知最终7单测及4新Electron通过，原有内容/中文/CF/Java回归4/4、最终Java1/1通过，详见 `scratch/pcl-feedback-*-final*.log` 和 `pcl-feedback-regression.log`。未把不同运行拼成一次全套全绿。4F单次构建清除80个过期bundle，31个后端文件哈希和14个public复制文件均匹配。

最终 `npm run dist -- --config.electronDist=node_modules/electron/dist`、包检查和实际桌面/便携启动均退出0，日志 `validation-feedback-{dist,package,desktop}.log`。782个asar项、33项许可清单，全部56个构建文件与asar逐字节一致（`validation/feedback-dist-asar.json`）；当前JS/CSS仅2个，不再累积旧bundle。实际EXE的DPAPI、本地身份重启、禁用GPU、完整运行许可及便携所有权/隔离检查通过。NSIS静态84文件/4目录/403340533字节通过（`validation-feedback-nsis.log`），预期尾部数据警告保留，未执行系统安装/卸载，未签名。

实际网络与程序边界：`validation/feedback-chinese-package/report.json` 使用真实公开Modrinth，包内中文快照返回钠/Sodium、真实图标和24个版本组；`validation/feedback-package/provider-report.json` 使用非凭据测试标记验证真实DPAPI密文、重启/清除及缺少key提示，未发起授权CF请求。`validation/java-package/reuse-report.json` 验证已校验官方17的清单/选择/重启复用，并通过实际任务与通知面板展示完成状态（`validation-feedback-runtime.log`），未声称新联网获取。此前发行版Java在线获取的两次失败仍保留。

完整PCL对齐仍开放。真实微软OAuth、真实授权CF联网仍未验收；CF256项目依赖图边界的重复边小项已排入后续Mod批量任务。原始美术、压缩包及参考项目保持只读，用户两张参考图在最终封包后恢复原release路径。

## 此前 Java 自动管理发行验收（02c87cc）

Java 自动选择、全局/实例手动配置、关闭自动获取、明确系列下载、已管理运行环境校验均已实现，独立规格和代码复审通过。复审发现的“下载17误用21”和共享下载取消等待问题已修复；每个订阅者独立取消，全部取消才中止底层传输。仍有首页针对未知来源 Java 取消的文案小项，随任务/通知改造处理，完整 PCL 对齐仍开放。

源码完整验证 `scratch/pcl-java-auto-verify.log`：222 单测、21 真实 Electron、类型检查与构建通过；随后修复只重跑覆盖测试，`scratch/pcl-java-fix1-covering.log` 91/91、Java Electron 1/1、类型检查与构建通过，未重复无关全套。真实官方 Temurin 17.0.21+9 下载 43860024 字节，SHA256 `fe4656bd78fb09812dc38c49da777f79cc33e7ee435a254be82f9e7f40d9d117`，完整校验、执行版本检查和重启识别通过（`scratch/pcl-java-live.json`）。真实 Minecraft 1.21.1 自动选择已安装 Java 21，初始化音频/纹理后停止此次精确 PID（`scratch/pcl-java-game-launch.json`），未声称完整游玩。

发行包检查 `validation-java-package.log`、实际 EXE 的 DPAPI/重启/禁用 GPU/便携解压检查 `validation-java-desktop.log` 通过；842 个 asar 项、33 项运行依赖许可，116 个构建文件逐字节一致（`validation/java-dist-asar.json`）。原始打包停在 Electron 网络获取，记录保留为 `validation-java-network-stall-dist.log`；使用已安装的相同 Electron 45.2.1（`electron-builder --win --config.electronDist=node_modules/electron/dist`）完成构建，成功日志 `validation-java-dist.log`。首次配置参数引用错误另存，未算成功。

实际发行版全新 Java 下载检查两次分别遇到网络 `terminated` / `fetch failed`，保留 `validation/java-package/first-network-failure.json` 和 `report.json`，不计为下载成功。另将此前实际校验的官方 Java 目录复制到隔离数据目录，实际 `app.asar` 的清单校验、明确17选择、ensure复用及重启后相同路径识别通过（`validation/java-package/reuse-report.json` / `validation-java-reuse.log`）；该项只证明复用，不证明本次联网获取。NSIS 静态检查84文件/4目录通过（`validation-java-nsis.log`），未执行系统安装/卸载，未签名。用户两张参考图已恢复到 release 原路径。

自动获取当前仅支持 Windows x64；Java 7 和特定旧 Forge 的历史8u320需手动配置。用户系统 Java/PATH 未更改。CurseForge 与新任务/通知 UI 继续开发，不包含于本发行检查点。

## 此前资源与中文搜索发行验收（c0aa149）

本次发行基于 `c0aa149`，新增 Modrinth 资源包、光影、数据包的搜索、详情、严格目标安装，以及 PCL / MC百科中文别名与中文分类标签。两项均通过独立规格及代码审阅；此前世界默认选择和负面测试覆盖的小项已修复并复审。分类标签遇到继承对象属性名的字面量回退有一个非阻断显示小项，已记入后续 provider 任务。Java 自动选择/下载正在单独开发，未计入这个包；完整 PCL 功能仍未全部完成。

资源批次 `scratch/pcl-resources-verify.log`：类型检查、158 项单元测试、构建、17 项 Electron 检查全部通过。实际生产服务联网安装 Dark mode 资源包、Complementary Reimagined 光影和 Terralith 数据包，三份文件的 SHA1 与上游一致；证据 `validation/resource-live/run-alra3G/evidence.json` / `scratch/pcl-resources-live.log`。使用隔离游戏和存档标记，不代表已进入游戏验收效果。

中文批次 `scratch/pcl-chinese-search-verify.log`：类型检查、176/176 单元测试、构建通过；完整 Electron 首轮 19/20，唯一失败是旧断言仍要求英文标题 Sodium。更新为中文标题并另行断言精确原名后，受影响用例 2/2、最小尺寸专项 1/1 通过，最终类型检查通过；定向日志 `scratch/pcl-chinese-ui-regression.log` / `scratch/pcl-chinese-ui-layout.log`。没有把这次结果写成一次全绿的完整运行。

内置原始压缩快照 SHA256 `12cd763062f0cc361f38db5f370e2725257a2a8d59f301a1fd1c5b59b63fb644`，含 22109 条映射、8225 个非空中文名；保留完整来源与原始自定义许可通知，不将其推断为 MIT。字典只为 Mod/数据包提供名称，整合包保留原生名称并提供中文标签。缺失/损坏时原词搜索和明确提示已验证。960×640 无横向页面溢出；结果需垂直滚动，截图 `validation/pcl-*-min.png`。

当前 `npm run dist`、`npm run verify:package`、`node scripts/smoke-package.cjs` 退出码均为 0：`validation-chinese-dist.log`、`validation-chinese-package.log`、`validation-chinese-desktop.log`。新包 **834** 项、33 项解析许可清单，全部 **108** 个构建文件与 asar 逐字节相同（`validation/chinese-dist-asar.json`）。实际 EXE 的 DPAPI、重启恢复、禁用 GPU、许可、portable 自解压及所有权/隔离检查通过。

额外的真实发行版公开网络检查 `validation/chinese-package/report.json` / `validation-chinese-runtime.log`：确认运行 `app.asar`，读取包内快照后，钠 +1.21.1+Fabric+性能优化返回真实 Sodium `AANobbMI`；原名、中文名、真实图标、详情与 24 个版本分组通过。无网络替身、无凭据，未执行文件下载或游戏安装。NSIS 静态检查 81 文件、4 目录、405240191 字节通过（`validation-chinese-nsis.log`）；预期安装器尾部数据警告保留，未执行系统安装/卸载，仍未签名。用户两张参考截图已恢复原 release 路径。

下方源码/联网历史记录保留；当前发行物大小、哈希和包检查章节已更新到本批。

## 此前首页与 PCL 浏览交互扩展验收（d4fef61）

当前源码交付基于 `d4fef61`，包含指定电影感首页、官方皮肤头像、PCL 式 Minecraft 版本分类、模组与整合包图标/名称/作者搜索、项目详情及版本分组。三项实现均经独立规格与代码审阅通过，版本页返回焦点的唯一小项已修复并复审。一般选项仍为卡片；版本浏览分组按最新截图允许展开/折叠。完整 PCL 功能仍在按 [对照清单](pcl-parity-inventory.md) 扩展，不将后续开放项计为已完成。

`npm run verify` 退出码 0，完整原始输出 `scratch/pcl-content-verify.log`：类型检查、**143/143 单元测试（14 文件）**、生产构建、**16/16 真实 Electron 测试（56.4s）**通过。覆盖既有启动/导入/账号/皮肤/加载器竞态/导出清单，以及项目图标、前置浏览、分组/分页/焦点/返回状态、搜索乱序、捕获的安装目标、整合包名称与并发冲突、明确文件另存为和取消/哈希失败保留原文件。外部打开、剪贴板和保存对话框在自动化中使用受控替身，不改用户剪贴板或打开浏览器。

控制器额外执行实际公开网络检查，均不使用账号凭据：

- `validation/live-catalog.json`：官方清单 **922** 条，最新正式版 **26.3**、预览版 **26.4-snapshot-7**，全部保留有效发布日期；按移植的规则分为正式版 112、预览版 740、愚人节版 9、远古版 61。
- `validation/live-appearance.json`：公开玩家 Dinnerbone 的 UUID 对应官方 session profile 与纹理读取成功，归一化 PNG 5488 字节；不代表真实 Microsoft OAuth 已验证。
- `validation/content-live/report.json` / `validation-content-live.log`：真实 Electron、未替换网络请求，Sodium 与 Fabulously Optimized 的实际搜索、图标解码、项目详情、当前筛选的 21/12 个版本分组、返回后查询保留通过。截图在 `validation/content-live/`；该检查不安装游戏或下载 Mod 文件。
- `validation/parity-audit.json`：当前生产依赖审计总漏洞数 0，生产依赖计数 33；未据此宣称开发工具依赖不存在问题。

本批 `npm run dist`、`npm run verify:package`、`node scripts/smoke-package.cjs` 均退出码 0，日志为 `validation-parity-dist.log`、`validation-parity-package.log`、`validation-parity-desktop.log`。当前包 **823** 项、33 项解析许可清单；全部 **98** 个 `dist` 文件与 `app.asar` 逐字节相同（`validation/current-dist-asar.json`）。真实发行版的 DPAPI 加密/无明文、账号重启恢复、禁用 GPU、许可证查看、实际 portable 自解压启动与端点所有权/桥/Node 隔离检查通过。当前两个 EXE 的大小/哈希见下表和 `release/SHA256SUMS`。

当前包截图位于 `validation/package/`，首页 `home-installed.png` 已恢复参考图的大背景、标题和底部双卡片。用户提供的两张 PCL 截图已先保存在 `docs/references/`，打包后也恢复原 `release/win-unpacked/` 文件位置。NSIS 静态内容测试 79 文件、4 目录、404382634 字节，退出码 0；`Everything is Ok` 与安装器尾部数据警告均记录在 `validation-parity-nsis.log`。未执行系统安装/卸载，未配置代码签名。此前九阶段真实游戏/加载器/Mod/整合包验证作为下方历史证据保留，本批不重复下载全部资源。

## 午夜卡片工作区修订（历史记录）

新界面说明见 [卡片工作区修订](card-workspace.md)。本次 `npm run verify` 的类型检查、108 项单元测试与生产构建通过；Electron 首轮 9/10，唯一失败为旧 Mod 版本文本定位同时匹配新选择摘要与卡片。改用精确 radio 定位后，最终 `npx playwright test tests/ui.spec.ts` **10/10 通过（32.0s）**。新增覆盖 921 个版本仅首批渲染 24 个、搜索/选择、搜索输入方向键不改变选项、最小尺寸导航常显、主题/填充/密度/开场持久化、游戏/账号切换、运行配置范围隔离与全部页面无 select/details。原有导入数据、导出清单、包文件校验、账号与异步加载器响应回归保留。

实际 Electron 截图读取此前联网验收的七个游戏实例，使用独立临时配置与新建本地身份；未启动或修改游戏文件。首页、库、下载、个性化、设置、整合包、关于共 7 页 × 2 尺寸（1280×820、960×640）× 深/浅主题，**28/28** 截图完成；逐页断言全部导航位于视口内、无横向内容溢出、无 select/details。证据位于 `.superpowers/sdd/2026-11-03-zhumeng-launcher/card-*.png` 与 `card-screenshot-checks.json`，日志为 `card-layout-verify.log` / `card-layout-electron-final.log`。

卡片修订 `8c507e5` 已通过独立的规格与代码审阅，无待处理发现；前一轮核心修复 `60db7c6` 的 Java 默认值、原有数据目录映射、明确导出选择、外部 Mod 文件冲突保护与退出信息也经独立复审通过。源码截图验收与发行版验收分别记录，以下联网结果仍为此前实际执行的记录，本轮没有重复下载全部游戏。

2026-11-04 午夜曾执行 `npm run dist`、`npm run verify:package`、`node scripts/smoke-package.cjs`，全部退出码 0。历史日志为 `validation-card-dist.log`、`validation-card-package.log`、`validation-card-desktop.log`；当时比较了 68 个构建文件，包中 766 项、许可清单 32 项。这版卡片首页已被上方当前电影感首页替代，不是本次交付的界面。

当时包的七个实例读取、DPAPI、重启、禁用 GPU 与 portable 启动均通过。这些相同验收在本批新包重新执行，`validation/package/` 已由当前记录和截图更新，当前结果以上方章节及下表为准。

环境：Windows 11（10.0.26100）、x64，Node 25.6.0、Java 21.0.10、Electron 45.2.1。工作区 `E:\筑梦启动器`。所有联网游戏/账号测试使用 `validation/` 内隔离目录，未使用用户实际游戏、微软账户或 CurseForge key。源码来源说明：新架构，少量 PCL 数据目录兼容规则参考，详见 [兼容规则](source-references.md)；复用用户许可美术与 MIT XMCL，详见 [来源清单](source-inventory.md)。

## 首次自动化 fixture 与桌面功能（历史记录）

`npm run verify`（输出 `E:\筑梦启动器\validation-verify.log`）：

- TypeScript 类型检查：通过。
- Vitest：10 files / **92 tests passed**。
- 生产 TypeScript + Vite 构建：通过。
- Playwright：**7 tests passed (24.5s)**，实际启动 Electron、真实 IPC 与服务/磁盘操作。需要稳定上游响应的安装/账户状态测试使用 HTTP fixtures；不能把这些测试当成真实上游或真实微软登录。

`electron scripts/smoke-shell.cjs`：`DESKTOP_SMOKE_PASS {"bridge":true,"nodeIsolated":true,"persistence":true,"validation":true}`。两个有意触发的 IPC 拒绝仍被断言，只过滤 Electron 对这两个预期错误的重复控制台栈。Electron 45.2.1 会输出 safeStorage 同步可用性 API 的弃用提示；当前加密可用且实测成功，未来 Electron 升级应迁移该 API。

`npm audit --omit=dev`：**found 0 vulnerabilities**。未声称开发工具依赖没有审计问题。

## 实际联网验证

首次执行 `node scripts/smoke-network.ts`（先已有生产构建）；可复现命令为 `npm run smoke:network`。后续用 `SMOKE_STAGES` 只补测 mods、launch。阶段逐次生成带时间戳的 `validation/live/results-*.json`，单次 `latest-results.json` 会随重跑更新；**跨重跑完整结果以 `validation/live/cumulative-results.json` 为准**。本次已将九阶段累积结果固化到 [live-verification-results.json](live-verification-results.json)，方便审阅。原始完整运行日志为 `validation-network.log`，依赖补测为 `validation-mod-dependencies-final.log`。

| 阶段 | 实际结果 |
| --- | --- |
| Mojang metadata | 921 个版本，真实 HTTPS 官方清单；检测到 Java 21.0.10 x64 |
| 原版 | Minecraft 1.21.1 安装通过；客户端、日志配置、库、资源索引与资源哈希校验后登记 |
| Fabric | 0.20.1，实际下载、解析、补齐依赖，通过 |
| Quilt | 0.20.0-beta.9，实际下载、解析、补齐依赖，通过（此上游版本未标 stable） |
| Forge | 52.1.21，真实上游 installer JAR、前置安全检查、XMCL 处理器与依赖，通过 |
| NeoForge | 21.1.265，真实上游 installer JAR、前置安全检查、XMCL 处理器与依赖，通过 |
| Modrinth | 真实 `1.21.1` + `fabric` 搜索；Fabric API、Sodium、Mod Menu 安装；Mod Menu 必需项目依赖自动解析出 Placeholder API，并复用已匹配的 Fabric API，通过 |
| `.mrpack` | 用实际 API/Sodium 文件 URL、大小和哈希建立小包；完整原版 + Fabric 安装管线导入，导出后再次完整导入；两个 JAR SHA1 与 config/validation.txt 均匹配，通过 |
| Java 游戏启动 | 原版真实 Java PID 40384 达到 LWJGL、OpenAL、sound engine、texture atlas 初始化；已停止且 `process.kill(pid,0)` 确认 PID 不再存活，通过 |

真实模组版本：Fabric API `Mys3P7lK`（0.116.17+1.21.1），Sodium `SMxNOGZ6`（0.8.13+mc1.21.1），Mod Menu `6lgOkclV`（11.0.5），依赖 Placeholder API `U5bhVym2`（2.4.2+1.21）。成功文件及 SHA1 均记录在累积 JSON。

实际整合包：`validation/live/live-small.mrpack`、`validation/live/live-roundtrip.mrpack`。独立原版/加载器资源与两个包实例均位于 `validation/live/installations/`。原版资源约 0.8 GB，独立实例会复制/下载各自资源，需预留数 GB。

游戏验证为自动化实际初始化，**不是人工游玩、进入存档或正版联网验证**。使用临时本地身份，Minecraft 对在线 profile/attributes 的 HTTP 401 是预期限制；音频与渲染初始化仍成功。记录 `validation/live/game-launch.json` 包含脱敏日志、`initialized:true`、`stillRunning:false`。测试未使用 `taskkill /IM` 等全局终止操作，只终止此次 LaunchService 返回的 PID。

首次完整联网结果为 9/9 通过，未因上游安装失败修改服务。补测发现脚本调用完成后仍可能保留第三方后台句柄，CLI 现在在所有任务和记录写入完成、自己的游戏 PID 已确认退出后显式结束；新增独占锁避免同目录并发启动。一次补测与原运行重叠曾导致测试自己的 latest.log 被占用；最终串行补测不再存在此占用。锁正常退出自动移除；若测试被强制终止，确认没有该 smoke 运行后再删除 `validation/live/.smoke.lock`。

## 发行物与包检查

`npm run dist` 首次发现 electron-builder 不支持 `${target}` 通用 artifactName 宏；定位为配置错误后改成 portable/nsis 各自模板。随后 `npx electron-builder --win` 成功，日志 `validation-dist-retry.log`。不运行 NSIS 安装、不写系统安装注册表、不推送或发布。

| 发行文件（release/） | 字节 | SHA256 |
| --- | --- | --- |
| 筑梦启动器-0.1.0-x64-portable.exe | 131882408 | f84c816459743e7f09b04d36a88e69c3770a8501f4f8a03143d430bab143fe5e |
| 筑梦启动器-0.1.0-x64-nsis.exe | 143432780 | 6011cc2a563f18b6f3a916c42b4ac5d07d2a30fa5c9073388db7882c8a8447a4 |

另有 `release/SHA256SUMS`、NSIS blockmap 与 `release/win-unpacked/筑梦启动器.exe`。未配置签名证书，electron-builder 明确跳过签名；不能声称 Windows 发布者已认证。

`npm run verify:package` 通过，当前日志 `validation-brand-package.log`，机器记录 `validation/brand-release/package-report.json`：

- 当前 asar 789 项；package.name 为 zhumeng-launcher，author 为杯艺宣（首次验收为 754 项）。
- 33 项解析运行时许可清单（含类型依赖与嵌套版本）；实际运行依赖均存在并匹配版本，包含新增 pngjs 与 PCL 方块资源通知。
- 所有复制美术逐字节匹配，主页/开场等资源在包内；预加载和生产 JS/CSS/HTML 均在包内。
- 自有编译资源无来源绝对路径或已知令牌形态；包中无 tests、scripts、validation、旧项目、账号库、settings/instances 或 .env。扫描范围与规则写在脚本中，不能保证识别任意未知秘密；本次构建本就未引入真实凭据。
- Electron 运行文件、完整 LICENSE.electron.txt、约 5.7 MB LICENSES.chromium.html，以及 resources/notices 的完整正文/来源/补充许可证均存在。
- 两个有效 MZ Windows 发行文件并生成 SHA256SUMS。Windows EXE ProductName/FileDescription 为筑梦启动器，CompanyName 为杯艺宣。

用 electron-builder 缓存自带 7za 对当前 NSIS 执行 `t`，嵌入 payload 为 84 files / 4 folders / 404498524 bytes，`Everything is Ok`，退出码 0，日志 `validation-brand-nsis.log`；出现 `There are data after the end of archive` 单条警告，原因是对可执行安装器内嵌 7z 的检查，文件尾仍有 NSIS 安装器内容。未通过运行安装器来验证卸载/系统注册。

## 实际发行版桌面与截图

`node scripts/smoke-package.cjs`，当前输出 `validation-brand-desktop.log`：

`BUILT_DESKTOP_PASS: DPAPI, encrypted local identity restart, 9 screenshots, runtime licenses`

`PORTABLE_BOOTSTRAP_PASS 筑梦启动器-0.1.0-x64-portable.exe`

实际 `release/win-unpacked/筑梦启动器.exe` 使用隔离数据，读取七个真实成功安装的实例。真实 safeStorage 的 Windows DPAPI 可用，随机测试字符串加密/解密相等，密文不包含明文；创建新的本地身份 PackageTest，账号库不含该明文，关闭后重启身份仍可读取。没有真实微软 refresh/access token。

重启时同时传 `--disable-gpu`，主页与启动按钮可见，截图 `home-gpu-disabled.png`；证明软件路径下界面可用，未做 GPU 性能基准。portable EXE 通过真正自解压/启动自身 Electron（CDP 连接实际渲染窗口），主页、受限桥和 Node 隔离检查通过；关闭其窗口与自己的 bootstrap PID，未安装 NSIS。

本次截图在 `E:\筑梦启动器\validation\brand-release\`：home-installed.png、library.png、download.png、mods.png、packs.png、personalize.png、settings.png、about.png、licenses.png、home-gpu-disabled.png、portable-home.png。主页选择实际 Live Vanilla 1.21.1；已检查主页、真实实例库、开发者仅杯艺宣的关于页，以及禁用 GPU 主页。其他页面截图可复现审阅。Task 7 的 1280/960 深浅主题、开场截图保留于 validation/task7。

## 尚未验证的外部条件

- 真实 Microsoft OAuth / Xbox / XSTS / Minecraft 所有权与令牌刷新：需获准客户端 ID 和用户交互授权；没有使用真实凭据，fixture 状态机与本地 Windows DPAPI 不等同此项。
- 真实认证 CurseForge API：没有 key；缺失文件、手动映射/哈希、受限 ZIP 与回滚由 fixture/实际本地 ZIP 测试覆盖。
- 四种加载器均真实安装，游戏运行初始化只测原版；不声称所有 Mod/加载器组合可实际游玩。
- NSIS 仅构建和静态 payload 校验，未在系统安装/卸载；代码签名未配置。下载源与版本随时间改变，本文记录的是本机本次实际结果。

## 审阅后验收脚本加固

便携测试改用 `--remote-debugging-port=0`，只读取新建隔离数据目录中的 DevToolsActivePort；先通过只读 CDP 握手核对本次随机 nonce、精确 user-data-dir 和动态端口启动参数，确认 bootstrap 尚未退出，才连接页面、截图或发出关闭命令。对身份未确认的端点，仅断开自己创建的协议连接，不发送浏览器关闭或产品 IPC。无测试后门加入产品。

GPU 页面可用性、portable Node/Process 隔离和桥存在性均先断言为 true，再写成功记录/输出 PASS。包检查要求与当前工作区 package.json 版本一致，且精确存在该版本 x64 portable 和 NSIS 各一个；旧版本或同目标两个文件不能通过。

`node --test scripts/package-smoke-guards.test.cjs`：7/7 通过（含真实外来 Electron 测试端点碰撞，拒绝后其窗口/PID 仍存活；仅测试自己的 fixture 随后清理）。其余负例覆盖 false 接受条件、早退、握手中退出、nonce/目录不匹配、畸形/缺失端点、旧版本/错误架构文件。最初加固复测记录为 validation-package-desktop-review1.log、validation-package-review1.log；本轮脚本未修改，使用这些所有权保护成功验证了新包，最新记录与哈希见本文开头和上表。
