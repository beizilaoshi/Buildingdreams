# Installation repair plan
Spec docs/superpowers/specs/2026-11-12-install-recovery-design.md. Useroptedoutquestions. Existingfeat/zhumeng reused, base73b4a1e; no package; broadpriorWIPpreserve.
Task1 backend reliability/location: install admission+stablecapturednamedpaths, ownedretrycache/staging+atomicpublish, existingversionisolationlayout, monotonicprogress, boundednetworkstall/retry. Minimalnew location/previewIPC+optionalinstallroot/loaderfingerprintpayload asneeded, nosharedrootredesign. Independentnative/localHTTPtests, type/build, separate reviewer gate beforeTask2.
Task2 download/settingsUI integration: explicitfixedroot/preview/isolation,namesbyversion/loader, tasklifetimebuttondedup/remount, propercompletion/errors; newfocusedElectronchecks+affectedloaderselection/UIonce, visuals960/1280; review. ExactbriefafterTask1contractsettles.
Singlewholeplanreviewafterbothgates, oneconsolidatedfixwaveifneeded. Reports/evidence .superpowers/sdd/2026-11-12-install-recovery/. Keepbranchlocal/WIPintact. No routine userquestion, no packaging/push/merge.

## Completion record

Backend task: `4905b87`, progress correction `690f2c9`; independent gate approved.

UI task: `955972b`, loader/detached-view correction `7b49ab2`; independent gate approved. Final integration correction `4244efe` preserves manual naming across Minecraft version changes; scoped whole-plan re-review approved.

Verification covered 65 focused backend tests in the combined worktree and 54 in an isolated committed-source snapshot, actual Electron SQLite contention/release, a controlled Electron installation UI fixture, the existing affected loader case, typecheck and build. The final UI fixture passed after the final correction. Screenshots inspected at 960 and 1280 pixels. A real official 26.3 client artifact (41,483,720 bytes) downloaded with SHA1 verification; no complete real Minecraft installation or game launch was performed in this repair task.

Known boundaries: Windows publication semantics; per-target locking does not make the old JSON registry transactional across processes; the new NetworkService timeout/retry policy does not cover every XMCL dispatcher request. Old user games and unrelated work remain preserved. No packaging, push or merge.

User directory guide: [安装与目录](../../安装与目录.md).
