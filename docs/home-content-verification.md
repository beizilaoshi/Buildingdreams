# 自定义主页内容验证（2026-11-13）

入口：设置 → 外观与主题 → 自定义主页内容。启用后仅在原有风景、启动与账号卡片下追加内容。默认关闭。

支持 version:1 的受限 JSON：标题、纯文字、按钮；动作仅帮助、受限页面导航、复制提供的文字、确认后的公共 HTTPS 外链、确认当前游戏与账号后使用既有启动控件。预设和编辑说明在同一卡片内。本地文件通过主进程选择器导入；远程来源手动刷新；独立 home-content.json 原子写入并串行操作。失败保留最近有效内容，清缓存保留来源，禁用保留配置，损坏配置回退原首页。

边界：最多 64 KiB、24 卡、每卡 8 按钮；严格字段拒绝，DOM 使用 textContent。拒绝任意 PCL WPF XAML、未知控件和事件、图片、脚本、文件/命令/设置/授权动作。此实现不宣称兼容任意 PCL 自定义 XAML。远程仅公共 IPv4 HTTPS 443，拒绝凭据/本地/保留地址；解析全部 IPv4 答案后校验并固定连接 IP，逐跳重定向校验，最多 3 跳，10 秒总超时，流式字节限制。IPv6 来源目前不支持。

验证：
- `npx vitest run tests/home-content.test.ts tests/home-content-network.test.ts`：11 项通过，包含恶意动作/字段/链接、缓存失败、损坏恢复、DNS 混合地址、DNS 固定、私网重定向、跳数/字节限制。
- `npm run typecheck`、`npm run build`：通过。
- `npx playwright test --config tests/home-content.config.ts`：真实 Electron 1 项通过；验证保留 hero/启动卡片、恶意标记按文字渲染、导航至设置、禁用后重载状态、真实 IPC 拒绝本机外链。

未打包、发布或提交。
