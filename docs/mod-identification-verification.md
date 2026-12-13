# 本地 Mod 精确联网识别与 .jar.old

实现切片记录始于 2026-11-13；CurseForge 指纹接入更新于 2026-11-26。未打包、未发布、未提交。

- 服务：`ModService.identify(instanceId, [{fileName, sha1}], signal?)`，显式调用，最多 200 项。逐项返回 identified/trusted/unmatched/failed/cancelled，包含查询范围提示。不会在列表或检查更新时自动上传查询。
- 官方 Modrinth `GET /v2/version_file/{sha1}?algorithm=sha1`，根据官方 [Get version from hash](https://docs.modrinth.com/api/operations/versionfromhash/) 实施。既验证响应版本结构，也验证所查 SHA1 对应 JAR 文件及本地大小。不使用文件名推断身份。
- 已可信来源跳过查询。未知文件在查询前检查用户选择快照，保存前重新校验真实字节，随后使用既有目录事务和完整哈希快照抵御外部变化；来源仅写入本地 manifest，不改变 JAR 字节。
- 单查询总截止 15 秒；支持 AbortSignal。进程内缓存最多 512 个 SHA1，命中缓存一小时、404 五分钟，网络/格式/取消错误不缓存，结果深拷贝。**未实现跨进程持久化查询缓存**；已识别来源继续按既有 manifest 持久化。
- CurseForge 已接入官方 `POST /v1/fingerprints/432`：Modrinth SHA-1 未命中且用户配置 API Key 后，才在本地流式计算标准化 MurmurHash2 指纹并查询。API 仅收到整数 fingerprint 与 `x-api-key`，不发送 JAR 字节、路径或文件名；候选还需满足 Minecraft gameId、fingerprint、文件长度和官方 SHA-1 与本地文件一致，写入 manifest 前会再次校验本地 SHA-1/大小。算法归一化依据公开第三方实现；CurseForge REST API 文档规定接口请求，不规定该算法。未借用 PCL 或其他私钥。第三方服务使用者需要向 CurseForge 申请获准 API key；真实 key 访问仍待验收。没有 key 会标为 unavailable；接口失败会标为 failed；unmatched 表示两项可用的精确查询均未命中，不能推断文件没有来源。
- `.jar.old` 和 `.jar.disabled` 均为禁用文件，拒绝叠加后缀。启用去掉原后缀；重复禁用保留原名字；更新保留 `.old` 或 `.disabled` 原状态；导入、更新、切换与批量切换检查两类后缀的同名冲突。

用户入口：本地 Mod 卡片中勾选未知来源文件，点击“识别本地 Mod”，确认窗口列出精确文件名与联网范围；确认后逐项展示识别、未匹配、失败。识别后刷新来源且保留搜索/状态筛选。已可信项跳过，无自动后台查询。`mods.identify` IPC 严格校验顶层字段、1–200 个快照、文件名、SHA1、重复项及额外字段。

验证：`npx vitest run tests/mods.test.ts tests/mod-identification.test.ts`，48 测试通过；`npx tsc --noEmit` 和 `npm run build` 通过。测试覆盖确切请求/响应哈希绑定、缓存防修改、404 与网络失败、取消、数量、事务外部变更、可信来源不覆盖、旧后缀更新/启用/冲突及既有事务回归。新增真实 Electron 测试 `npx playwright test --config tests/mod-identification.config.ts` 通过，验证手动点击范围、官方 hash fixture 成功/404/503逐项展示、旧后缀保持、manifest真实保存、筛选保持与可信来源不重查。

公开 API 只读验收（PowerShell Invoke-RestMethod）：从 Sodium 官方项目版本接口取公开 SHA1 `003c114c85ca88ef3362e018deb6aca0c682d6a1`，再用 version_file 查询，返回项目 `AANobbMI`、版本 `SMxNOGZ6`，响应 files 含同一 SHA1。未下载或执行 JAR。

改动前 `mods.ts`、`mod-router.ts`、`local-mods.ts` 字节备份保存在 `scratch/mod-identification-baseline/`。CurseForge 实现于 2026-11-26 通过独立静态审阅，未发现 P1/P2；本轮未运行测试，集成后 `npm run typecheck` 通过。CurseForge 在线验证仍待获准 API key。

后续全量回归修复：精确识别器改为首次用户识别未知文件时惰性初始化，构造与本地列表不调用 `network.restricted`，官方 host 限制保持不变。新增构造/列表无网络初始化副作用回归，先失败再修复。`npm test` 本轮 505 项通过、1 项跳过；唯一失败 suite 是并发新增 `external-auth.test.ts` 引用了尚不存在的 `external-accounts` 模块，与此切片无关，主代理需待该模块落盘再完整重跑。
