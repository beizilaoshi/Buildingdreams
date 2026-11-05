# Task4C implementation report

Implemented on feat/zhumeng, review base c1d2605. Source/tests/provenance commit: **2da51a8**. Controller's f79fec7 is a separate docs-only scheduling change in this range. Release 9882aed remains unchanged; no packaging, original archive changes, or test-directory/user-instance mutations.

## Delivered

- Bounded per-JAR Fabric/Quilt/Forge/NeoForge metadata reader, including disabled JARs. Filename remains identity; actual validated metadata only. Unknown/malformed/unsupported files produce a per-file warning. Source manifests cannot override identity, enabled status or inject display metadata.
- Local component retains content hub and scenic shell, with actual name/filename search, visible All/Enabled/Disabled/Updatable cards, loader/provider badges, checkboxes, select-visible/clear, explicit hidden selection count, exact selected filenames and captured instance in confirmations.
- Native multi-file picker returns names and a one-use, ten-minute capability; new batch import IPC rejects arbitrary renderer paths. Per-file import outcomes preserve duplicate/case/disabled collisions.
- Strict batch main validation: 1..200 safe unique filenames, known fields only, SHA1 reviewed snapshots. Each item publishes through the original per-instance lock and transaction/snapshot/rollback engine; independent successes remain and failures are explicit. Stale/external bytes are preserved/rejected. Updates call existing dependency installer within the lock without recursively reacquiring it.
- Batch update tracked by TaskService. UI awaits terminal status then gets actual per-file results by task ID. HTTP failures fail the task while preserving successful independent items; cancelled unpublished/pending items are skipped. Update checks retain per-file provider errors. Async results from an old/disconnected instance cannot populate the newly selected instance. Refresh does not silently replace reviewed hashes or auto-select new imports.
- Task4B minor pointer closed: 256 unique projects allow a repeated completed dependency edge; a real 257th project and cycles remain rejected. Tests perform real fixture downloads/publication, not call-count-only assertions.
- Default UI entry now imports the existing approved feedback suite, alongside Task4C UI coverage.

## Commands and evidence

All logs/screens are ignored scratch artifacts; committed files contain source, tests, inventory/source references and this report only.

- `npx vitest run tests/mods.test.ts`: initial RED **4 failed / 22 passed**, `scratch/pcl-mod-batch-red.log` (absent batch/import methods, absent metadata, repeated-edge guard). Core GREEN **26/26**, `scratch/pcl-mod-batch-core-green.log`.
- Strict IPC RED/GREEN: `scratch/pcl-mod-batch-ipc-red.log`, `scratch/pcl-mod-batch-ipc-green.log`.
- Conservative metadata RED/GREEN: `scratch/pcl-mod-metadata-red.log`, `scratch/pcl-mod-metadata-green.log`; unsupported TOML cannot masquerade as parsed metadata.
- Provenance identity-injection RED: `scratch/pcl-mod-provenance-red.log`.
- Final focused service suite: **35/35**, `scratch/pcl-mod-batch-final-focused.log`. Actual bytes cover enable/disable/remove, unchanged nonselected files, stale reviewed hash, concurrent external write during download, case/disabled import collision, mixed imports, required dependencies, partial HTTP 503, cancellation, metadata variants/oversize, 256/repeated/257 dependency boundary and strict IPC inputs. Fixture deletion is confined to temp directories owned by each test.
- `npx playwright test --config playwright.local-mods.config.ts`: initial expected missing-checkbox RED in `scratch/pcl-mod-batch-ui-red.log`; focused **3/3 GREEN** in `scratch/pcl-mod-batch-ui-green.log`. Includes actual metadata title search, selection/filter/hidden count, exact destructive confirmation, native chosen filenames/mixed result report, real filesystem mutations, no auto-selection, tracked partial update results and discarded pending response after instance switch.
- **Exactly one** `npm run verify`: `scratch/pcl-mod-batch-verify.log`. Typecheck/build passed, **297 unit tests passed**, **28/29 Electron passed**. Sole failure: legacy `tests/ui.spec.ts:522` unscoped exact "completed" text matched both its page badge and the approved global Task4E task-list badge (strict locator). Scoped to the actual page under `#app`; no production task/notification code changed.
- Final `npm run build`: `scratch/pcl-mod-batch-final-build.log`. Then `npx playwright test tests/ui.spec.ts --grep 'local mods select|native multi import|batch update UI|real IPC installs a fixture version'`: **4/4 passed**, `scratch/pcl-mod-batch-final-ui.log`. Covers the corrected legacy assertion and Task4C after the final cosmetic border-token fix. No repeated whole-suite run.
- `git diff --check`: no whitespace errors; `scratch/pcl-mod-batch-diff-check.log` includes only Git LF/CRLF normalization notices. Scoped diff self-review performed before commit.
- Final 960x640 dark/light screenshots: `scratch/pcl-mod-batch-dark-min.png`, `scratch/pcl-mod-batch-light-min.png`. Both visually inspected; local search, all four status cards, all batch tools and file rows stay inside the viewport. Existing cinematic-home full-suite case passed.

## Deliberate limits

TOML is a documented conservative literal-field subset, not a full parser. Only the four stated metadata locations/loaders are parsed; unknown formats remain filename-only. Loader badges describe metadata format, not a blanket compatibility claim. No translated title is guessed. Historical single-file APIs remain for compatibility; batch paths use native selection capabilities. Imports retain the existing ordinary-JAR-file behavior; malformed internal metadata is allowed and shown as a warning rather than preventing listing. Batch publication is per-item, not all-or-nothing. All download/IPC mutation evidence uses controlled isolated fixtures and real bytes; no authenticated live provider install or real user-file deletion is claimed. Full PCL parity and subsequent Task6B/Task5 work remain open.

## Fix round 1 (review base 335cb73)

Source/tests/provenance fix commit: **f8564a4**. Addresses both Important findings in task-4c-review.md and its screenshot/inventory/evidence corrections; independent scoped re-review remains the controller's next gate.

- TOML now fails closed on triple-quoted multiline syntax and any unclosed single-line string context before extracting fields. Extraction requires matching quote delimiters and horizontal whitespace only. The concrete embedded-description false name, mismatched delimiters, and additional unclosed-description case all return unknown/warning. Existing Forge/NeoForge literal and disabled-JAR positive controls remain green. This deliberately accepts reduced coverage for multiline descriptions rather than pretending to implement general TOML.
- TaskService supplies each execution's actual readonly taskId in its compatible context; generic retry still creates a new task. Mod batch closures clone reviewed inputs, serialize attempts in that batch family and record copied results under the actual current ID. Earlier reports are never overwritten. Previously published items are not re-applied: new attempt reports use skipped + reason=previously-completed for those benign outcomes. Failed/cancelled/unpublished targets retain original reviewed hashes; external mutations still fail without overwrite. New parent status is completed only when remaining targets actually succeed; partial failure remains failed, cancellation remains cancelled. No old-hash retry of prior successful A, no fake current-ID reuse, no all-success before work finishes.
- Real Electron global task-panel retry now covers A completed/B HTTP503 -> retry B completed, new task/report identity, immutable original report and actual new bytes; global cancellation -> retry pending items -> actual bytes/report and preserved cancelled report. The other instance's bytes remain unchanged. Existing local selection/search/native import/stale-result cases remain covered. No production Task4E feedback implementation changed.
- Screens use persisted reducedMotion=true and a full reload through actual settings initialization, assert data-motion=reduced, then wait before capture. Inspected scratch/pcl-mod-batch-fix1-dark-min.png and scratch/pcl-mod-batch-fix1-light-min.png: settled feedback buttons have readable correct-theme contrast, local controls remain inside 960x640. No feedback redesign.
- Inventory Mod-search row now explicitly closes the Task4B repeated-edge minor with 256/repeated/257 regression evidence.

Focused commands/raw evidence (NO_COLOR and FORCE_COLOR both removed from each new runner environment):

- npx vitest run tests/mods.test.ts: scratch/pcl-mod-batch-fix1-red.log = 4 expected failures / 35 passed, followed by scratch/pcl-mod-batch-fix1-green.log = 39/39. Additional unclosed-string-context RED: scratch/pcl-mod-batch-fix1-string-red.log. Final covering GREEN: scratch/pcl-mod-batch-fix1-final-green.log = 39/39. Includes actual production TaskService retry identity, immutable old reports, partial HTTP retry, original reviewed-hash/external-write protection, cancelled pending retry and bytes. Generic execution-identity retry regression is in this focused file.
- npm run typecheck: scratch/pcl-mod-batch-fix1-final-typecheck.log passed.
- npm run build: scratch/pcl-mod-batch-fix1-final-build.log passed.
- npx playwright test --config playwright.local-mods.config.ts: scratch/pcl-mod-batch-fix1-ui.log and final scratch/pcl-mod-batch-fix1-final-ui.log = 3/3 passed. Final run follows the last parser correction and includes real global partial/cancel retry cases and settled theme captures.
- git diff --check: scratch/pcl-mod-batch-fix1-diff-check.log has no whitespace errors; only the known repository LF/CRLF notices. New test-runner logs contain no NO_COLOR/FORCE_COLOR warnings. No broad newline cleanup.

No repeat 297-unit/29-Electron full verification, unrelated fixture rerun, packaging or release changes. The prior single full-run 28/29 plus corrected affected-test evidence remains recorded honestly above. All mutation fixtures remain isolated temporary directories. Full PCL parity remains open.
