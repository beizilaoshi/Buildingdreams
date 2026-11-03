# Task 1 — cinematic home and real player appearance

Status: DONE. Independent controller review is still required before packaging.

## Implementation

- Restored the supplied scenic home: narrow icon + always-visible label rail, large two-line headline, scenic open center and bottom launch/account glass cards. At 960×640 all eight navigation buttons and both complete cards stay in the viewport in dark/light themes. Home titlebar controls remain white for contrast over the scenery.
- Existing library/settings/download/etc. card controls remain functional. Home game/account selection opens explicit card dialogs and persists the selected IDs. The screenshot supersedes the old compact-home card-grid brief. Version-browser changes and project-detail drilling are subsequent tasks.
- Added typed `accounts.appearance` IPC and a focused main-process appearance service. Authentication/refresh persist only validated ACTIVE official texture metadata in the encrypted vault. An old Microsoft vault with no metadata uses a UUID-bound official public session profile; local identities and explicit missing skins use labeled defaults without network requests.
- Official HTTPS texture destination/path, no credentials/redirects, 10-second fetch/body deadline, 64 KiB streamed response limit, dimension/chunk/CRC validation and bounded non-interlaced PNG decoding/re-encoding. Reject repeated PNG headers before decoding; return normalized PNG data, never tokens or remote errors. Existing HTTPS Modrinth icon CSP permission was preserved.
- Canvas crops face `(8,8,8,8)` and overlays hat `(40,8,8,8)` at 8×8 with pixelated scaling. Legacy 64×32 opaque unused hat regions are suppressed. Identity + connected-node checks guard both asynchronous IPC and image decode completion. Generic local default is explicitly labeled and does not claim to change the game's skin.
- Read original supplied archive entries directly with Python zipfile; no bulk extraction or original modifications. Exact source paths/methods and boundaries are documented in `docs/source-references.md`. Added pngjs MIT notices and regenerated runtime inventory (33 packages). Controller-provided PCL inventory/spec/plan/reference images included with authorization.

## TDD and verification evidence

RED before implementation:

- `npx vitest run tests/accounts.test.ts`: 1 failed / 15 passed. New local-appearance test failed with `TypeError: s.appearance is not a function`, establishing the missing service behavior.
- `npx vitest run tests/appearance.test.ts`: failed to resolve the not-yet-created appearance module, establishing the new service boundary before implementation.
- `npx playwright test tests/ui.spec.ts -g 'cinematic home'`: failed because the rendered heading was `首页` rather than the requested large scenic headline. The modified game/account persistence case also could not find the new switch-dialog action before rebuilding the implementation.

GREEN:

- Focused service/account tests: 27/27 passed after implementation (18 account + 9 appearance cases). Includes encrypted auth/refresh persistence, legacy vault launch compatibility, ACTIVE-only selection, no credentials on texture/public profile requests, offline/default states, invalid/oversized/redirected images, malicious host/identity substitution, deadline cancellation and repeated PNG headers.
- Focused Electron tests: 3/3 passed for real appearance IPC + stale identity/pixels, four home layouts, and card-dialog selection persistence.
- Final `npm run verify` exited 0: TypeScript clean; **120/120 unit tests across 11 files passed**; production build succeeded; **12/12 actual Electron Playwright tests passed in 42.6s**. Full verification ran once after final implementation changes. Prior regression coverage preserved.
- `git diff --check`: exited 0 (only repository LF/CRLF conversion notices).

Pixel evidence uses controlled official-profile/PNG fixtures through the production AccountService → AppearanceService → IPC → canvas path. Hand-derived modern face+half-alpha hat pixel: `[110,135,140,255]`; legacy opaque-background hat suppression: `[200,90,40,255]`. A delayed prior account response is released and observed to finish after switching; selected head/name stay current. No real Microsoft login or live skin fetch is claimed.

## Screenshot evidence

Actual Electron captures, inspected visually, available at:

- `validation/cinematic-home-dark-1280x820.png`
- `validation/cinematic-home-dark-960x640.png`
- `validation/cinematic-home-light-1280x820.png`
- `validation/cinematic-home-light-960x640.png`
- `validation/cinematic-home-official-avatar.png` — imported DreamWorld + Dreamer, recognizable fixture skin with tested hat pixel.

Controller reviewed the first four and approved the direction; requested titlebar contrast/caption improvements were applied and recaptured by final verification.

## Changed files

Implementation: `src/main/services/appearance.ts`, `src/main/services/accounts.ts`, `src/main/account-router.ts`, `src/shared/types.ts`, `src/renderer/components/avatar.ts`, `src/renderer/views/home.ts`, `src/renderer/styles.css`.

Tests: `tests/appearance.test.ts`, `tests/accounts.test.ts`, `tests/ui.spec.ts`.

Dependencies/notices/docs: `package.json`, `package-lock.json`, `public/licenses.txt`, `public/runtime-dependencies.json`, `THIRD-PARTY-NOTICES.md`, `docs/source-inventory.md`, `docs/source-references.md`; controller/inventory-provided `docs/pcl-parity-inventory.md`, `docs/superpowers/specs/2026-11-04-pcl-parity-design.md`, `docs/superpowers/plans/2026-11-04-pcl-parity.md`, `docs/references/` and this report.

## Self-review and limits

- Read the final source/diff and checked token boundaries, legacy absence-vs-missing semantics, PNG allocation bounds, asynchronous selection guards and preserved existing content icons. No blocking issue found.
- Existing `styles.css` is a large cascade containing prior compact-home rules. The focused final cinematic section overrides these without restructuring other pages; future stylesheet cleanup should be a separate task.
- Supported textures are standard non-interlaced 64×32 / 64×64 PNG; other images safely display a default. No skin upload, cape management, external auth or offline skin injection was added.
- No release build/package claim: independent scoped review and final release rebuild/smoke remain controller work. Full PCL feature parity remains explicitly unachieved in the inventory.
