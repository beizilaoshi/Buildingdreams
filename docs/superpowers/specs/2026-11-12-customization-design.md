# 筑梦：高度自定义

用户要求增加个性化和设置、重新设计背景风格，并允许生图；核心是高度自定义。沿用 Electron/TypeScript、卡片界面和已确认的首页结构。用户此前要求自主实施、每项独立实现与审阅；本次不再要求重复确认。

## 交互与外观

个性化改为有搜索和锚点导航的卡片工作台：方案、背景、材质、排版、首页、动效、方案管理。所有卡片直接展开。用户随后用截图明确背景方向为原月湖的细腻日式动漫插画：月夜、星河、樱花、山湖和木亭。新增同风格樱庭星夜/云海晨光，原月湖保留默认；先前生成的方块黄昏/晨曦仅作为可选项。还支持自选图片、渐变和纯色；左中部留白，内容卡片对比度稳定。预设是可编辑起点，所有细调可保存、命名为个人方案、导入导出 JSON，支持按组重置和只重置外观。运行配置、账号、安装目录不因外观操作改变。

## 固定数据契约

保留全部旧字段与原背景值；新增 Settings 字段（默认值由本方案给定）：

- `backgroundStyle`: image/gradient/solid，image；`backgroundColor`: #11182e；`gradientColor`: #43558a；`backgroundOverlay`: 0.28 [0,0.85]；`backgroundVignette`: 0.35 [0,1]；`wallpaperSaturation`: 0.9 [0,2]；`wallpaperPositionX/Y`: 50 [0,100]；`wallpaperScale`: 1 [1,1.5]。
- `glassStyle`: frosted/clear/solid，frosted；`glassBorderOpacity`: 0.2 [0,1]；`glassShadow`: 0.25 [0,1]。
- `fontFamily`: system/yahei/segoe，system；`fontScale`: 1 [0.85,1.2]；`navWidth`: 96 [72,128]；`contentWidth`: 1440 [960,1800]；`cardSpacing`: 20 [12,32]。
- `homeTitle`: 原首页文案，最多80字符；`homeSubtitle`: 原首页副标题，最多160字符；`homeTitleSize`: 60 [32,76]；`homeTextAlign`: left/center，left；`showHomeIntro`: true。
- `pageTransition`: slide/fade/none，slide；`notificationPosition`: top-right/bottom-right，top-right。
- `startupPage`: home/library/download，home；`startMaximized`: false；`notifyTaskCompletion`: true；`notifyTaskFailure`: true。
- `appearanceProfiles`: 最多24个 `{id,name,settings}`；id为有限安全字符串，name最多40字符。settings只允许外观白名单字段，禁止递归、未知项和运行/账号配置。

旧设置补默认值；默认壁纸保持 `builtin:moon-lake`，不覆盖已有用户壁纸。新增主背景路径 `assets/wallpapers/sakura-night.png`、`cloud-dawn.png`；方块系列路径保留可选。外观导入须严格限定白名单、大小和版本，拒绝未知/凭据字段，文本只作为文字/CSS校验颜色使用，绝不解释HTML或任意CSS。JSON不打包本地照片，导入说明需重新选择本地背景。

共享模块 `shared/appearance.ts` 导出外观字段白名单、按组重置补丁、预设与个人方案校验、外观JSON序列化/解析。内置方案为月湖星语、云海晨光、极简深色、清透浅色；只改外观字段。导入导出主进程命令 `appearance.export` (undefined -> string|null，导出当前存储外观)、`appearance.import` (undefined -> Partial<Settings>|null，只读取并校验，界面随后明确应用)。主进程模块导出 `registerAppearanceFileCommands(router, store, getWindow)`。不携带账号、令牌、Java参数、目录或个人方案列表。

## 设置页

现有 Java/内存、账号、内容来源、安装目录、启动参数、服务器、窗口和启动器行为保留，按可搜索卡片分类导航，不用折叠隐藏。增加有实际消费的启动页、启动最大化、任务完成/失败通知开关。现有启动配置按全局/当前实例继续明确区分。外观入口链接到个性化。凡不能实际生效的功能不放假开关。

## 验证

配置校验/旧文件迁移、外观重置与预设不影响运行/账号设置、恶意JSON拒绝、个人方案保存重启、文件导入导出取消与异常。实际 Electron 检查颜色/背景模式/缩放/导航/首页/动效/方案保存、搜索分类和旧账号/Java流程。960×640、1280×820视觉检查，深浅主题可读、无横向溢出。保留全部脏工作与旧游戏，所有脏文件字节备份和按任务差异暂存。默认不重新打包，先完成实现和预览检查。
