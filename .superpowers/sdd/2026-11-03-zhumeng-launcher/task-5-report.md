# Task 5 report

## Implementation

Implemented contained ZIP inspection and bounded streaming extraction with @xmcl/unzip 2.1.2, plus pack preview, transactional install, online Modrinth install, CurseForge import and .mrpack export. Direct yazl dependency provides export; no PCL implementation copied.

ZIP validation rejects traversal, absolute/drive/ADS/backslash paths, Windows device names and trailing-dot/space aliases, duplicate case-insensitive paths, file/directory conflicts, symlinks, more than 20,000 entries and more than 2 GiB declared expanded content. Extraction also enforces actual per-entry expanded size and checks existing destination symlinks. Entire archive is validated before extracting.

Modrinth manifest validation requires Minecraft and supported loader dependencies, safe file paths, HTTPS references, SHA1 or SHA256 and valid sizes. Install uses shared InstallService.installInto then LoaderService.installInto, downloads with shared hash verification, skips unsupported clients, skips optional clients unless includeOptional, applies overrides then client-overrides, and ignores server-overrides. A new unregistered root is used through every phase; only final InstanceService.register publishes it. Failure removes that root and preserves existing instances. Shared tasks cancellation/retry are retained.

CurseForge previews expose required projectID/fileID identities. Without configured API key or complete supplied mapping, task fails with exact unresolved identities. Key path uses real api.curseforge.com metadata and official downloadUrl/SHA1; unavailable/blocked files fail. No guessed CDN URL or invented credentials. Supplied mapping is an explicit user association, verified against user-selected local file SHA1, rather than a claim that its CurseForge identity was authenticated. The UI can compute that SHA1 automatically through packs.hashSupplied.

Exports retain verified reference entries whose local bytes and lengths still match; altered files become overrides only under allowed config/mods/resourcepacks/shaderpacks/kubejs/scripts/defaultconfigs folders. Account/token/secret/log/save/world paths are excluded. Symlinks are refused. Export writes a partial file then renames after cancellation check. Imported source manifest is retained as pack-source.json outside gameDir and is never exported as an override; source versionId is preserved for .mrpack exports.

## Integration APIs

Main now retains registerModCommands result and calls registerPackCommands(router, game, content.modrinth). Returns {packs}. All commands have runtime argument validators and shared CommandMap types.

- packs.inspect payload: local file string; result PackPreview.
- packs.hashSupplied payload: local file string; result SHA1 string (regular, non-symlink file, max 2 GiB).
- packs.install payload: {file,name,options?}; result shared task ID.
- packs.installModrinth payload: {versionId,name,options?}; result shared task ID; downloads .mrpack then executes the identical installation pipeline.
- packs.export payload: {instanceId,destination}; result shared task ID.
- PackPreview in src/shared/packs.ts: {format,name,minecraft,loader?,missingFiles:[{projectID,fileID}],files,overrides}. missingFiles means required CurseForge files needing resolution, before supplied mapping/API resolution.
- PackInstallOptions: {suppliedFiles?:[{projectID,fileID,path,sha1}],includeOptional?:boolean,curseForgeKey?:string}. Key remains transient in job memory; no public Settings field. PackService constructor also accepts async secret getter, falling back to CURSEFORGE_API_KEY environment.
- LoaderService.installInto(root,instance,kind,version,context): Promise<string versionId> exposes validated adapter/dependency work without registry publication. Existing loader install remains intact.
- PackService.install / installModrinth jobs resolve to completed Instance via main-only tasks.wait. Renderer uses existing task snapshots/errors, then refreshes instances.

## TDD and verification

RED: npx vitest run tests/archive.test.ts tests/packs.test.ts before service files existed. Exit 1, both suites failed because ../src/main/services/archive and ../src/main/services/packs did not exist. This was expected: initial parser/boundary tests required new services.

GREEN: same focused command, 16/16 tests passing (2 files). Tests cover malformed manifests/ZIPs; actual ZIP case collision/symlink/traversal/declared bomb fixtures; Windows drive/backslash/ADS/device paths; actual archive installation and override precedence; missing CurseForge identities; rollback preserving existing instance; export account/token/save exclusions; actual mocked network hash download; optional/unsupported files; cancellation and usable retry. No live network requests in tests.

npm run typecheck: exit 0.
npm test: 71/71 passed across 9 files, output pristine.
npm run build: main TypeScript and Vite completed successfully.

## Files changed

src/main/services/archive.ts, packs.ts, loaders.ts; src/main/pack-router.ts; src/main/index.ts; src/shared/packs.ts and types.ts; tests/archive.test.ts and packs.test.ts; package.json and lockfile.

## Self-review and limitations

Self-review changed extraction from buffering potentially large overrides to bounded streams, added automatic local-file SHA1 helper for usable supplied mappings, and preserved original source manifest metadata. No real paid/authenticated CurseForge or full internet Minecraft/Forge install was attempted; adapter/network integration is shared with already-tested Task 3, while Task 5 transaction fixtures stub base and loader artifact installation. CurseForge optional files are omitted; required files are exact and mandatory. Export uses a conservative fixed allowlist rather than a custom override-selection UI. User-controlled config files cannot be semantically inspected for every possible secret; well-known sensitive path names are excluded. Existing development audit findings remain outside this task.

## Review round 1 fixes

Addressed both important findings and the supplied-file boundary finding. CurseForge destinations are now resolved completely before any file writes or base installation. A case-insensitive destination set rejects duplicate basenames across supplied mappings and API files; failure leaves existing sources/instances intact. Official API resolution now requests project metadata, maps classId 6 to mods, 12 to resourcepacks and 6552 to shaderpacks, and rejects unsupported project types. API-provided filenames cannot contain separators.

Updated suppliedFiles entry type adds target?: "mods" | "resourcepacks" | "shaderpacks". Runtime IPC and service boundaries validate it. JAR input may omit target and defaults to mods; ZIP and other ambiguous input must specify target explicitly. No API key is required for supplied mapping. Installation itself now checks a regular non-symlink source and a 2 GiB maximum, then streams into staging using exclusive creation, AbortSignal, bounded bytes and SHA1 verification. SHA mismatch rolls back the entire unpublished instance.

RED: npx vitest run tests/packs.test.ts tests/archive.test.ts before fixes: 2 failed / 16 passed. Case-colliding required mappings incorrectly resolved to a ready instance; API resourcepack lookup failed ENOENT because old code put textures.zip into mods. Both failures reproduced review findings.

GREEN: same focused command after fixes and added positive/boundary tests: 19/19 passed, output pristine. Coverage includes positive official resourcepack API completion; unsupported API classes; successful supplied resourcepack without key; ambiguous ZIP rejection; directory source rejection; sparse file over 2 GiB rejection; actual-copy SHA mismatch; and case-colliding required supplied mappings rejected before base install, with original source bytes unchanged. Existing transaction/export/cancellation/archive tests still pass.

npm run typecheck: exit 0. npm run build: TypeScript/Vite success. API fixtures mock official response shapes; live authenticated validation remains outside this test claim.
