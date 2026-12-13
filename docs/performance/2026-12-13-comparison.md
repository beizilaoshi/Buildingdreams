# 下载与图标加载实测（2026-12-13）

原始记录：[comparison-results.json](comparison-results.json)。本轮未构建、未打包启动器；仅转译了隔离测试用 Worker。

## 结论与已采用实现

- 大文件：采用独立 aria2 1.37.0 进程，4 个连接。仅对至少 8 MiB、带预期哈希的受支持官方 Minecraft 公共下载启用。保留现有全局任务并发；限速、已有续传、受限下载来源、自定义 fetch 路径继续使用原传输。加速出错自动回退，取消不触发重下。
- 小 Mod：保留原下载器。本次真实 Modrinth CDN 样本，原下载器明显更快。
- 本地图标：保留内存/磁盘缓存；缓存未命中时，改用 Piscina 后台线程提取元数据与图标，最多 4 个线程。没有生成 Worker 的源码环境或线程失败时回退原读取器。
- 图像显示：保留可见区域优先加载；本次全量立即加载反而推迟了首屏。

## 实际网络下载

每次写入不同临时文件，下载后校验 SHA-1。网络结果仅代表本机当前网络，样本量有限，不能解释为所有服务器上的固定倍数。

| 样本 | 原下载器 | XMCL | aria2 |
| --- | ---: | ---: | ---: |
| Sodium 约 2.23 MB，两次均值 | 1.75 秒 | 3.74 秒 | 3.80 秒 |
| Minecraft 1.20.4 客户端 24,445,539 字节，初测一次 | 10.06 秒 | 6.34 秒 | 5.20 秒 |
| 同一客户端，接入后交错顺序重复两次均值 | 9.80 秒 | 5.93 秒 | 5.10 秒（含启动进程及二次校验） |

接入后大文件样本耗时下降约 48%。第二组基线显式禁用了加速分支，避免拿新实现与自身对比。

本地可复现服务还测试了相同 16 MiB 文件，各引擎各三次：每连接限速时原传输均值 3.96 秒、XMCL 1.11 秒、aria2 1.17 秒。此结果说明多连接的作用，不能当作互联网实际下载速度。未额外限速的服务仍按块发送，不是纯内存带宽基准。

## 449 个真实 Mod 的本地图标

只读 `D:/桌面/.minecraft/versions/乌托邦探险之旅3.5.1fix/mods`，未修改任何游戏文件。三种方法均返回 355 个内嵌图标、13 个解析警告；没有内嵌图标或无法解析的文件沿用梦喵占位图。

| 方式 | 完整读取耗时 | 主线程最长采样延迟 |
| --- | ---: | ---: |
| 原方式，8 并发，首次/重复 | 1345 / 1154 ms | 28 / 29 ms |
| 原方式，16 并发 | 1173 ms | 30 ms |
| Piscina，预热线程池 | 797 / 711 ms | 24 / 22 ms |
| **生产 Worker，包括新建线程池** | **861 / 828 ms** | **22 / 20 ms** |
| 已有磁盘缓存命中 | 210 ms | 18 ms |
| 同进程内存缓存命中 | 4 ms | 0 ms（低于采样分辨率） |

“首次”表示本轮直接解包提取，不代表清空操作系统磁盘缓存。磁盘缓存测试利用了已有缓存，未将其冒充冷缓存。后台线程采用生产默认导出，另有集成测试验证结果一致。

## 浏览器图像显示

使用本机 Edge Chromium 无头模式、1280×800 视口，读取 355 个真实内嵌图标：

| 方式 | 前 16 个图标可解码 | 全部显式解码 |
| --- | ---: | ---: |
| 可见区域优先 | 49 ms | 301 ms |
| 全部立即加载 | 141 ms | 356 ms |

另外从 Modrinth 搜索接口取得 16 个真实远程图标，浏览器并发加载 783 ms，全部成功；同一浏览器上下文再次加载全部命中缓存，计时小于 1 ms。没有引入额外的远程图标下载器。

## 正确性与回退

- 三种下载器均通过不支持 Range 的服务测试。
- 三种下载器均拒绝校验不符的数据。
- 生产 aria2 分支实际执行测试：正确文件发布、坏文件清理、取消清理、限速切回原路径。
- 下载续传、调度与限速、来源映射、Mod 管理、Worker 兼容性：6 个测试文件、80 项检查通过。
- TypeScript 类型检查通过。

aria2 可执行文件、许可、对应上游源码归档放在 `vendor/aria2`；打包配置已包含，尚未执行打包。

## 重测

测试 Worker 放在忽略目录 `.perf-tools`，不会进入发行包；aria2 使用已纳入工程的官方文件。按顺序执行以下命令。基准会读取上述本机 Mod 样本路径，并访问真实 CDN；普通测试已排除这些基准，避免意外联网和大文件下载。

```powershell
npx vitest run --config vitest.performance.config.ts tests/performance-comparison.bench.test.ts
npx vitest run --config vitest.performance.config.ts tests/performance-validation.bench.test.ts
npx vitest run --config vitest.performance.config.ts tests/performance-adoption.bench.test.ts
npx vitest run --config vitest.performance.config.ts tests/performance-remote-icons.bench.test.ts
npx vitest run --config vitest.performance.config.ts tests/performance-worker-cold.bench.test.ts
```

比较脚本使用临时下载目录，完成后保留样本以便核对，不修改实例。
