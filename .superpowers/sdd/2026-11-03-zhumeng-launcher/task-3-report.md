# Task 3 implementation report

Status: DONE_WITH_CONCERNS (production installs deferred to Task 8 by controller).

## Delivered

- Abortable shared `TaskService`: queued/running/completed/failed/cancelled snapshots, fractional progress, transfer rate, sanitized Error messages, retry with a fresh ID, list/subscription, and typed `wait<T>(id)` results. Cancellation waits for job cleanup; publication is a commit boundary and cancellation after publication starts does not turn a successfully registered instance into a cancelled task.
- `NetworkService`: streamed writes and SHA1/SHA256 validation, size validation, checked HTTPS redirects, a bounded JSON reader, verified-cache reuse, temporary `.partial` cleanup, path containment and junction/symlink rejection. HTTP loopback is available only through an injected fixture option; production wiring uses defaults that reject it.
- Vanilla installation from the official v2 manifest, validated version profile and client, XMCL `Version.parse` resolution, platform-selected libraries/natives and complete asset-index/object downloads. Resources are downloaded into a unique new root, and only a completed installation is registered. Names cannot overwrite existing instances. Historical official IDs with spaces/Unicode remain supported.
- Four actual adapters: Fabric and Quilt list/profile APIs through XMCL; Forge HTTPS Maven metadata and `installForgeTask`; NeoForge HTTPS metadata and typed `installNeoForgedTask`, including the 1.20.1 `forge` project variant. Missing sidecar checksums fail rather than silently trusting downloads. Installer jars are SHA1-verified before XMCL consumes them; generated Forge artifacts are distinguished from remote libraries.
- Forge/Neo processors receive the selected instance Java or a detected compatible runtime. Abort reaches the XMCL task and active child processes; child close is awaited before staging deletion. Processor failures propagate and cannot register success.
- Loader work copies resources to a new staging root and uses compare-and-swap registration after dependencies finish. The existing game directory and original resource tree survive failure/cancellation. Original resource trees are retained after success because they may belong to imported instances and contain the isolated game directory.
- `InstanceService.register(item, expected?, signal?)` serializes registrations, rejects duplicate IDs/names, checks cancellation at publication, compares the full expected snapshot before loader replacement, atomically persists the registry, and restores in-memory state on save failure.
- Typed commands and real runtime validators: tasks.list/cancel/retry, install.versions/vanilla, loaders.versions/install. Main process forwards task snapshots to the existing sandboxed preload bridge and removes the listener with the window.

## Integration interfaces for UI, Mods and Packs

`registerGameCommands(router, registryFile, accounts?)` returns the actual shared `{ instances, java, launch, tasks, network, install, loaders }` objects used by its IPC handlers. Main creates one such set for its application window, passes the same instances/java to launching and installing, and sends `tasks.onSnapshot(...)` events on `launcher:task`.

```ts
const id = install.installVanilla(name, minecraft);
const instance = await tasks.wait<Instance>(id);
const loaderId = loaders.install(instance.id, "fabric", loaderVersion);
const loaded = await tasks.wait<Instance>(loaderId);
await tasks.cancel(loaderId); // waits for network/processor cleanup
const retryId = tasks.retry(loaderId); // failed/cancelled tasks only
```

For an atomic pack install, use `tasks.start(label, async context => ...)`, a unique contained root, `install.installInto(root, minecraft, context)`, apply pack data there, and call `instances.register(completedInstance, undefined, context.signal)` only after all phases succeed. `install.dependencies(resolvedVersion, context)` verifies/downloads remaining assets/libraries. `NetworkService.download(root, { url, path, sha1?, sha256?, size? }, context)` returns the final local path; `json<T>(url, signal?)` is available for metadata. `TaskContext` exposes `{ signal, report(progress0to1, bytesPerSecond?) }`. Child task cancellation must be linked by the composing pack job if it starts another task. `wait<T>` returns the job's result; there is deliberately no renderer IPC that serializes an arbitrary job result.

`loaders.versions(kind, minecraft)` returns `{version, stable}[]`. Loader installation resolves to the updated `Instance`, preserving its ID and gameDir. It refuses replacing an already installed loader so UI should create a new vanilla instance for a different loader.

## TDD and verification evidence

RED, before install/loader implementation:

`npx vitest run tests/install.test.ts tests/loaders.test.ts`

Result: 2 failed suites; missing `../src/main/services/install` and `../src/main/services/loaders`. The initial fixture tests required those unimplemented modules. Network/task support was already added before this RED run; no separate RED claim is made for those modules.

GREEN focused run after implementation:

`npx vitest run tests/install.test.ts tests/loaders.test.ts`

Result: 11/11 passed initially; two further coverage cases were then added (duplicate-name protection and redirect downgrade rejection).

Final `npm run verify` at 18:20 local time:

- `npm run typecheck`: exit 0.
- `npm test`: 6 files, 32/32 tests passed, no warnings or test errors.
- `npm run build`: exit 0; main TypeScript and Vite production renderer built successfully.
- `npm audit --omit=dev`: found 0 vulnerabilities.
- `git diff --check`: exit 0 (Git only printed its repository CRLF-conversion notices).

Coverage: a real loopback HTTP fixture supplies vanilla manifest/profile/client/library/index/asset bodies. Tests reject a corrupt client SHA1 without registration or staging leftovers; abort a live streaming HTTP response and remove its partial file; successfully retry with a fresh ID; reject root escape, HTTP production sources, insecure redirects and duplicate instance names. Four loader tests execute actual Fabric/Quilt XMCL profile functions against injected transport and assert correct Forge/Neo task selection/options plus actual dependency fetching/hash checking and transactional registry updates. Forge/Neo task execution is replaced by deterministic XMCL Task fixtures; processor failure rolls back. Another test spawns and terminates a real child process and confirms task.cancel forwarding. IPC tests check malformed loader/version/task inputs and shared task result/list integration.

## Dependencies and self-review

Pinned `@xmcl/installer@6.1.2` as requested; the latest inspected package had unusable workspace dependencies. Its old hard-pinned Undici initially produced production audit findings. Direct `undici@7.30.1` plus scoped overrides for installer/file-transfer retain the compatible 7.x API while removing those production findings. Development dependencies still have 15 moderate npm audit findings outside this task.

Self-review corrected several integration hazards: Windows drive paths in task destination checks; supporting official Unicode version IDs; fetching SHA1 sidecars for loader libraries with no embedded digest; preserving Forge-generated artifacts that have empty remote URLs; waiting for every active dependency worker before deleting a failed root; preventing symlink traversal in resource copies; and using registration cancellation checks at the publication boundary.

## Files

Added services/tasks.ts, network.ts, install.ts, loaders.ts and tests/install.test.ts, loaders.test.ts. Updated services/instances.ts, game-router.ts, main/index.ts, shared/types.ts, package.json and package-lock.json. Paths are relative to the repository root; this report is under `.superpowers/sdd/2026-11-03-zhumeng-launcher/`.

## Concerns / validation limits

- No live Mojang/Fabric installation or real Forge/Neo installer archive was executed in this task; controller explicitly deferred live validation to Task 8. Fixture tests establish adapter dispatch, staging, dependencies, failure and cancellation, but cannot prove upstream archives/processors remain compatible.
- Vanilla uses XMCL version resolution with the custom validated streaming downloader rather than XMCL's monolithic installer task, to keep redirects, path checks, digest checks, cancellation and fixture injection in the same network layer.
- Loader staging duplicates resource files to protect an existing instance; it retains the original resources after success. Disk use and cleanup policy can be revisited after real-world installation verification.

## Round 1 review fixes (2026-11-03)

Addressed both Important findings and the optional logging resource finding.

1. Removed the unsupported generated `versionId` override from Forge/NeoForge options. The original archive `version.json.id` and `install_profile.json.version` remain aligned, so the pinned XMCL profile reread opens the file actually written by unpacking.
2. Added focused `services/installer-safety.ts`. Before invoking XMCL, the adapter opens the SHA1-verified installer and checks all archive paths and symlink attributes; version IDs/inheritance; modern and legacy Maven coordinates; all explicit artifact/classifier paths and remote URLs; profile library paths and processor Maven classpaths/data; and resolved client processor output/argument paths. BINPATCH and INSTALLER aliases are validated with contained stand-ins because XMCL rewrites their archive-relative inputs during unpacking. JSON metadata reads are size bounded. A synchronous component/symlink check covers checked paths. The guard also inspects the actual protected `options` array of every XMCL `DownloadMultipleTask` and destination of every `DownloadTask` in `onStart`, before its `process()` runs, rather than relying only on `child.to`.
3. Added vanilla `logging.client.file` downloading to `assets/log_configs/<id>`, with filename, SHA1, size, cancellation and staging cleanup checks through the existing network layer. Corrupt logging configuration prevents registration.
4. The real archive test exposed another compatibility issue hidden by previous task replacements: current Undici rejects the older file-transfer `maxRedirections` option without a redirect interceptor. The checked dispatcher now uses the supported `Agent.compose` redirect interceptor, verifies every redirected destination, and removes the legacy request option before dispatching. An initial direct interceptor experiment stalled because Undici requires compose's handler adapter; inspection of its Dispatcher implementation identified that boundary, and the supported compose API resolved it.

### Fix TDD evidence

`npx vitest run tests/install.test.ts tests/loaders.test.ts` before the fixes: **5 failed, 12 passed**. Missing logging file reproduced as ENOENT. Real NeoForge archive execution first exposed `InvalidArgumentError: maxRedirections is not supported, use the redirect interceptor`; unsafe archive/profile cases failed their expected path-validation assertions.

After the minimal checked dispatcher compatibility change, `npx vitest run tests/loaders.test.ts -t "runs a real NeoForge"`: **1 failed** with the exact reviewed root cause: ENOENT at `versions/neoforge-21.1.10/neoforge-21.1.10.json`, from the real XMCL `installByProfileTask` profile reread. Removing the override then allowed the original ID to reach that read.

Focused GREEN: `npx vitest run tests/install.test.ts tests/loaders.test.ts`: **19/19 passed** before adding the final corrupt-logging case. The tests now include a generated real ZIP installer served by a loopback HTTP fixture; the real `installNeoForgedTask` executes unpacking, an actual batch dependency download, the postprocessing task, and profile reread. Archive entry traversal, version ID traversal, profile batch destination traversal and processor output traversal are all rejected before installation writes and leave staging empty. A separate real `installResolvedLibrariesTask` proves the actual `DownloadMultipleTask.options` guard prevents an escaped batch destination even without archive preflight. Existing four-kind adapter, failure, child cancellation, retry and IPC coverage remains.

Final `npm run verify` at 18:29 local time: **39/39 tests passed across 6 files**, typecheck exit 0, main TypeScript/Vite build exit 0, no test warnings/errors. `npm audit --omit=dev`: **0 vulnerabilities**. `git diff --check`: exit 0, only repository CRLF-conversion notices. Added direct exact `@xmcl/unzip@2.1.2` because the adapter now imports its public archive reader API.

Changed for this fix: services/loaders.ts, services/install.ts, new services/installer-safety.ts, tests/loaders.test.ts, tests/install.test.ts, package.json, package-lock.json and this report. No upstream implementation was copied. No UI or live upstream install was added. The original concern about unexecuted real archives is narrowed: a real generated NeoForge archive now executes through XMCL, while live upstream Mojang/Fabric/Forge/NeoForge verification remains Task 8.
