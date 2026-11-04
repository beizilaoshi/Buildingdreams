# Task4F renderer output hygiene — 2026-11-04

Base: independently approved Task4E `050cdfc`. Source commit: `77c2065e1a696c7715ac37d79d8fee9173d7d841`. Only source edit is `vite.config.ts` changing `build.emptyOutDir` from false to true; root/publicDir/outDir/base unchanged. This report is a separate documentation commit. Controller scoped review remains required.

Before the single build, the existing root `E:\筑梦启动器`, renderer root and configured `../../dist/renderer` were resolved and checked against the exact allowed output target **`E:\筑梦启动器\dist\renderer`**. Mismatch would block the build. Existing output is build-owned; no recursive manual deletion was used. Public directory remains `E:\筑梦启动器\public`.

Command: `& .\scratch\pcl-output-hygiene.ps1` from `E:\筑梦启动器`. The inspection script starts a transcript, captures sorted pre-build main SHA256 inventory and stale index asset names, invokes **`npm run build` exactly once**, then compares post-build paths/hashes, current HTML references, removed stale bundles and every copied public file. This is an inspection script, not a new mirrored unit test. Raw transcript: `scratch/pcl-output-hygiene.log`; full inventories: `scratch/pcl-output-main-before.json`, `scratch/pcl-output-main-after.json`, `scratch/pcl-output-public.json`.

Results:

- Build succeeded: existing license inventory33runtime packages,31renderer modules, current JS `assets/index-7AbC8umX.js` and CSS `assets/index-DCGI3lKw.css`.
- Before: **136 total dist files**, **82 hashed index JS/CSS bundles**. The raw log lists every baseline bundle name.
- After: **56 total dist files**, **2 hashed index bundles**, exactly the two references in current `dist/renderer/index.html`. **All80stale bundles were removed**.
- **All31 `dist/main` relative paths and SHA256 hashes are unchanged**. Vite did not clear that sibling directory; TypeScript's build emissions retained identical bytes.
- **All14 public files** have corresponding renderer copies with matching SHA256, including scenic artwork, logos, bundled dictionary data, licenses and runtime dependency inventory. Public source/artwork is unchanged.
- `git diff --check` passed before commit (only existing Git LF/CRLF notices). Source commit contains exactly one config file, one boolean change. No additional source tests, redundant typecheck, packaging, runtime download or external messages were performed.

Limits: verifies the current Windows workspace output/build command and hashes; does not claim installer/package validation or removal of anything outside the exact renderer output directory. Scratch inspection evidence and generated dist files are local artifacts and are excluded from source commits.
