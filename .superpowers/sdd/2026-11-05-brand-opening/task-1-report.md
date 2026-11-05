# Task 1 report — generated brand and centered opening

Worktree: `C:\Users\Administrator\.codex\worktrees\zhumeng-brand-opening\筑梦启动器`
Branch: `codex/brand-opening`; implementation base `86c4070`. Root `E:\筑梦启动器`, Task 5 WIP and release directory were not edited.

## Result and self-review
- User's latest ImageGen requirement supersedes the initial SVG plan. Controller supplied the final opaque navy/lavender PNG; generated pixels are preserved. Navigation, opening, native BrowserWindow and ICO now use that identity. The temporary new SVG was removed; original user artwork was preserved. Source/prompt provenance is recorded in ASSET-SOURCES.md and the imagegen spec.
- Pure opacity logo arrival takes 600 ms, remains until 1250 ms, then the actual app, wallpaper and toast surfaces reveal symmetrically from their centers over 1150 ms. Neither text nor app geometry scales. Both speed settings multiply these timings. All stored opening theme keys remain valid and use the restrained opening.
- HTML boot coverage prevents the earlier UI appearing while settings/data initialize. Disabled/reduced-motion startup goes directly to the normal scenic home. Escape, click, normal completion, system preference changes and repeated previews share idempotent cleanup: timers/WAAPI/listeners removed, exact clip property and priority/inert state restored, prior connected focus restored where focusable.
- The scenic home, card layout, wallpaper choices and old asset files were not changed. No dependencies installed, no backend behavior changed. Native window icon path was added only for the brand.

## Verification (final generated PNG)
Use `NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main` with the existing node_modules junction. The extra main flag avoids duplicate Playwright module identities through the junction.

- `node node_modules/typescript/bin/tsc --noEmit`: exit 0; `scratch/typecheck.log`.
- `npm run build`: exit 0; 35 renderer modules, runtime inventory 33 packages; `scratch/build.log`. Inventory outputs matched tracked content and were restored to avoid line-ending-only noise.
- `node node_modules/@playwright/test/cli.js test -g 'brand opening|real Electron empty library|desktop cards keep|visible choice cards'`: **5 passed / 0 failed**, 36.3 s; `scratch/opening-focused.log`.
- Two new Electron tests cover a real midpoint app clip, unchanged width/transform, Escape during reveal, click during reveal, preview reentry, normal completion and focus, exact prior clip/inert/priority restoration, system reduced motion during reveal and before preview, disabled and setting reduced-motion reloads, and multiplied speed. They capture both dark/light themes at 1280×800 and 960×640.
- Three existing affected Electron regressions pass: empty library/keyboard skip/settings identity persistence; desktop card minimum-size/navigation behavior; visible choice cards and selected game/account/runtime persistence.
- Meaningful red evidence: rebuild using the original opening implementation, run the new midpoint behavior test, observe `clipPath = "none"` instead of an inset at 1450 ms. `scratch/opening-behavior-red.log` records this expected failure. The initial earlier `scratch/opening-red.log` was an unbuilt-worktree timeout and is not claimed as behavioral evidence. Restoring the new implementation produced the final green run above.
- `electron scripts/make-icon.cjs` produces seven ICO images (16/24/32/48/64/128/256). Two consecutive generations have identical SHA256 `873C4D921527D2152413485D66F448E088D6EDA138011DD7EA6088455D0F9DB9`; `scratch/icon-reproducibility.log`, `scratch/icon-entries.log`.
- `git diff --check`: clean (only repository CRLF informational warnings).

## Actual visual evidence
All following paths are beneath the worktree above; evidence is intentionally gitignored, and remains available locally for the independent reviewer.

`validation/brand-opening/` contains 12 final preview PNGs (`dark-1280-logo/reveal/complete.png`, matching light and 960 variants), plus **16 actual startup home PNGs** (`startup-{dark|light}-{1280|960}-{fade|logo|reveal|complete}.png`). The capture script `scripts/capture-brand-opening.cjs` reproduces actual startup with isolated temporary profile data. No regular user data is changed.

Startup sampling targets: 150 ms (faint logo, app still 50% inset), 650 ms (settled logo, app still hidden), 1600 ms (actual home center clip), 2550 ms (normal home, no opening/clip). Exact observed wall times and computed clips are in `validation/brand-opening/timings.json`.

Inspected real final images include both-size dark/light logo frames, actual-home midpoint frames and completed frames. Logo appears first on quiet background; home has full-size text during reveal; side margins recede symmetrically; the full home/navigation/cards return after completion. The final PNG appears as an intentional navy rounded tile on both themes.

`validation/brand-opening/opening-demo.mp4` is a 36-screenshot timed short startup recording from the real Electron renderer (213542 bytes), encoded with the already installed ffmpeg; no added package. Raw frame times/concat input are `timings.json` / `frames.txt`; raw ffmpeg log `scratch/video.log`. This is sampled screen capture, not a native 60fps compositor recording.

## Boundaries
No broad backend/full verify or packaging was performed. Independent review and the controller's accepted-worktree package build remain the next gate. The final generated icon is opaque by explicit user override; no transparency reconstruction or hand redraw was substituted. Raw evidence and scratch logs are local and uncommitted.

## Independent review cleanup
Independent review approved with 0 Critical/Important issues and one minor scope comment. Removed the accidentally added 16px border radius from the existing content-detail project icon rule; that rule now exactly matches base 86c4070. Brand opening/nav tile radii are preserved. Verified with baseline CSS comparison and git diff --check. No build or tests were rerun for this reversible declaration-only cleanup; controller owns the ongoing packaging/build gate.
