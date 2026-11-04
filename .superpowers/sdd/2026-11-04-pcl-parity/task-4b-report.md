# Task4B implementation handoff — 2026-11-04

Status: implementation ready for independent review. Source commit `9f32648` on `feat/zhumeng`, review against `02c87cc` (controller docs-only commits interleaved). No packaging performed. Original `D:\下载\PCL-2.12.7.3.zip`, `E:\测试`, scenic home and reviewed installer transactions untouched. Task4C/4E/5–12 remain open.

## Delivered
- Narrow ContentSource registry dispatches existing bare Modrinth IDs and canonical `cf:<project>` / `cf:<project>:<file>` IDs. CF project/file IDs are positive safe canonical integers; malformed/mixed IDs cannot hit MR endpoints.
- All five CF kinds search, project identity/logo/author/summary, per-kind category facets, exact versions, dependency/release/game/loader metadata; original CF slug dictionary lookup/Chinese expansion reused. Prototype category badge keys constructor/toString/__proto__ remain literal.
- Fixed-origin validated CF client, header-only per-operation credential capture, redirects rejected, sanitized HTTP/network/body failures, cancellation and bounded pagination/body/collections. Main-only vault supports session or atomic safeStorage persistence; typed strict set/clear/status commands reveal booleans only. Settings clears submitted password; no key in ordinary settings or exports. Stale in-flight responses rejected after credential revision; CF page reopening refreshes rather than trusting old cached results. Source-specific query/filter memories and Back retained.
- Shared ModService transaction recursively resolves CF required deps and persists qualified ownership. Shared SaveAs/resourcepack/shader/datapack transaction reused; no alternate unsafe installer. CF root/dependency types checked; blocked files and missing URL/SHA1 retain metadata/date/official page, actions disabled and main rejects. Unsupported MD5 never bypasses verification.
- Exact selected online CF ZIP uses owned staging and guarded PackService manifest/base/loader/files flow. Individual blocked references fail without registering a partial instance and retain local supplied-files workflow. Legacy packs.installModrinth and local CF supplied imports remain compatible; no environment/upstream key inheritance.
- Compact query+Minecraft+Search row, wrapping visible source/loader/tag cards. Result rows measured **95.16 px**, icons **44 px**, compact natural detail headers. Actual first result top **523.17 px at1280×820**, **512.17 px at960×640**, no horizontal overflow; 1280 shows two complete rows and third identity. Controller baseline first result approximately625px. This is a PCL-like compact approximation, not an exact pixel reproduction.

## Verification / raw evidence
All paths below relative to repository `E:\筑梦启动器`; raw logs retained, not summarized away.

1. Initial TDD RED: `scratch/pcl-curseforge-red.log` — missing new registry/adapter/vault import (expected); prototype-key regression included.
2. `npx vitest run tests/curseforge-content.test.ts tests/content-install.test.ts tests/content-localization.test.ts tests/mods.test.ts tests/packs.test.ts` — `scratch/pcl-curseforge-focused.log`:96 passed,1 failed old sparse CF fixture. Fixture updated to documented complete schema and valid fixture key, not reduced validation.
3. Adapter+pack GREEN46/46: `scratch/pcl-curseforge-focused2.log`.
4. Focused shared/CF GREEN111/111 across6files: `scratch/pcl-curseforge-focused-final.log`.
5. CF transactional bytes GREEN11/11: `scratch/pcl-curseforge-transactions-final.log` (actual root/required bytes, fail/hash/cycle/cancel oldmods unchanged, all3resource targets/exclusive collision, blocked SaveAs, online ZIP manifest + controlled base/loader bytes, blocked individual ref no registry).
6. **One** `npm run verify`: `scratch/pcl-curseforge-verify.log`. Typecheck passed; full Vitest **276/276 in21files** passed; production build passed; Electron **21/22** passed. One failure was prior UI label assertion expecting `空岛 · 仅 CurseForge`, changed to generic text. Restored original provider-specific label.
7. After that fix, targeted Electron **3/3** passed: old Modrinth content/browser/actions, original PCL Chinese/tags/native-pack/back state, new all-five-CF/settings/blocked/source-memory test. Raw `scratch/pcl-curseforge-correction-ui.log`. No second complete verify run (per brief).
8. Self-review found body-stream errors could forward transport text: explicit RED `scratch/pcl-curseforge-stream-red.log` reproduced key-text error; catch now sanitized. Adapter/vault **38/38** GREEN `scratch/pcl-curseforge-stream-green.log` (one added regression after full276 run).
9. Final `npm run typecheck` passed (`scratch/pcl-curseforge-final-typecheck.log`); final build passed (`scratch/pcl-curseforge-final-build.log`); `git diff --check` passed (`scratch/pcl-curseforge-diff-check.log`, only existing LF/CRLF Git warnings). No claim that initial full verify was wholly green; affected corrected suites separately verified.

Screenshots, regenerated after entry animations disabled and save toast gone:
- `validation/curseforge-search-1280.png`, `validation/curseforge-search-960.png`; measured geometry `scratch/pcl-curseforge-card-bounds.json`.
- `validation/curseforge-detail-{mod,modpack,resourcepack,shader,datapack}.png` (960 width, 44px header icons, all5 identifiable real-schema fixtures).
- `validation/curseforge-blocked-file.png`, `validation/curseforge-settings-cleared.png`.
- Original MR/browser/Chinese screenshots refreshed by existing tests.

## Exact limits / remaining external requirement
- Search/file pages max50; index+pageSize max10000. Version pages fetched sequentially, no first-page-as-full-list claim; explicit limit/no-progress failure, cancellation,20s operation deadline. Responses max4MiB; categories/authors100; gameVersions200; hashes10; perfile dependencies1000; recursive modprojects256. Dictionary search max8matches. Vault ciphertext max16KiB, submitted key8–1024 chars and rejects whitespace/control characters.
- SHA1 preferred for CF; MD5-only/manual official-page state explicitly unsupported for automatic verified download. SHA1 verifies expected bytes, not a cryptographic authenticity claim.
- No real CurseForge key available. Fixtures are synthesized from official schema, fake key only in tests. **Authenticated live CF browse/install remains unverified and requires user's own legitimate API access/key entered in Settings.** No borrowed key/proxy, no fake keyed-success claim. Public CF smoke was not needed to establish a success claim and was not represented as keyed validation.
- Source provenance and deliberate differences documented in `task-4b-sources.md` (official docs plus exact original archive paths). No task/notification redesign; next controller priority4E stays separate.
