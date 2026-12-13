# 全部来源聚合搜索验证

2026-11-13：实现 Modrinth / CurseForge 交替排名聚合，各源尾部全部保留，项目使用实际来源 ID，不按名称跨平台去重。筛选、分页按来源分别记忆。来源故障明确降级；两源失败报错；跨页来源可用状态或总数变化要求从第一页重新搜索。

- 初始 11 项聚合单测先失败再通过；包含悬殊 total、尾部、同名不同 ID、单源失败、两源失败、取消、单源标签、跨页源状态变化。
- `npm test` 初始全量 539 passed / 1 skipped。
- `npm run typecheck`、`npm run build` 初始通过。
- `npx playwright test --config tests/content-aggregate.config.ts`：真实 Electron 双源 transport fixture 通过；45 MR + 3 CF：首页 40，尾页 8，尾页首行为 MR37；切换来源保留全部来源第 2 页。
- 已人工查看截图 `.superpowers/aggregate-electron.png`，卡片保持紧凑行样式。
- 未获得合法真实 CF key；CF 为官方协议结构 fixture，不代表真实 CF 联网实测。

## 独立 review P2 修正

review 发现 probe 与实际切片之间 total 变化、但切片条数足够时会发布旧 total。新增 MR / CF 参数化回归：probe total=3，实际读取 total=2 且请求的两条数据完整；两项均先 RED（错误返回 aggregate total=23），修复后 GREEN。

现在每次实际切片都与本次 probe 的原始 total 比较（CF 即使超过 10000 也比较原始 total），total 或切片长度变化统一使整次搜索失效并要求从第一页重新搜索，不作为普通来源故障降级。原有源网络故障降级保持。

修复后聚合单测 13 / 13 通过。该轮 typecheck 出现其他并行工作文件 `instance-workspace.ts:49` 的 ExternalAuthPolicy.serverId 类型错误，已通知主代理；待最终整体验证。

修复后最新全量 npm test：64 files passed / 1 skipped，544 tests passed / 1 skipped。
