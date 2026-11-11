# Task 1 implementation report

Base: de86447, existing feat/zhumeng checkout. Implementation is ready for the controller's independent review; no packaging or release was run.

## Changes
- `src/renderer/components/choice.ts` preserves live radio tiles when visible values/labels are unchanged, including selection, value and disabled updates. Functional selection and the existing change event stay synchronous; repeated clicks retain the old event contract. Keyboard arrow navigation and focus use the same live nodes.
- `src/renderer/components/choice-motion.css` adds selection background/border/shadow/color transitions, short 5px category/show-more entrances, wallpaper-card selected transitions, and a softer 6px existing page entrance. It uses the existing `--duration`, data-motion setting and OS reduced-motion media query. No navigation lifecycle, timeout, delayed IPC or ghost view was added.
- Content entrance is opt-in for category/show-more actions. Initialization, search keystrokes, programmatic list refresh and status changes do not start it. Entrance classes are retired on animation end/cancellation and are not added under reduced motion, preventing stale replay when preferences are restored.
- `tests/usability-option-motion.spec.ts` exercises the real renderer in Electron: retained nodes/focus, active CSSTransitions, immediate rapid-click count/latest selected value, keyboard arrows, real animation-speed/reduced-motion settings, bounded category/search/more results, running effect cancellation and suppression under settings/OS preferences.

## Commands and results
All logs below are under `.superpowers/sdd/2026-11-11-option-motion/`.

1. `npm run build` before RED: exit 0 (`red-build.log`).
2. `npx playwright test --config tests/usability.config.ts tests/usability-option-motion.spec.ts`: initial RED had 2 failures (`red.log`): expected missing preserved nodes, plus a hidden test fixture locator timeout. The latter was corrected by mounting the actual searchable component outside the hidden install-detail form.
3. `npx playwright test --config tests/usability.config.ts tests/usability-option-motion.spec.ts -g 'category motion'`: corrected RED exit 1, failed because no CSSAnimation existed (`red-category.log`).
4. Same focused two-test command after implementation: exit 0, 2 passed (`green.log`).
5. `npm run typecheck`: initial exit 2 from test-only NodeList spread with the repository's DOM libs (`typecheck.log`); replaced with Array.from. Final command exit 0 (`typecheck-final.log`).
6. `npx playwright test tests/ui.spec.ts -g 'visible choice cards persist appearance, selected game/account and runtime scope values|desktop cards keep navigation visible and version search bounded at minimum size'`: exit 0, both named existing regressions passed, 2/2 (`regression.log`). Run once as scoped by the controller; dirty existing test was untouched.
7. Added preference-reenable check: category-only RED exit 1, 24 stale animations versus expected zero (`red-reenable.log`). Corrected by retiring classes / skipping reduced entrances.
8. Final `npm run build`: exit 0 (`build.log`); normal Vite application build only.
9. Final `npx playwright test --config tests/usability.config.ts tests/usability-option-motion.spec.ts`: exit 0, 2 passed (`green-final.log`).
10. `git diff --check -- src/renderer/components/choice.ts`: exit 0.

## Evidence and limits
- Inspected `selection.png` and `category-mid-motion.png`: original scenery/card layout remains legible, live keyboard focus ring remains visible. The category screenshot shows an explicitly mounted component fixture, not an installed remote catalog flow.
- `selection-motion.json` records connected/focused radios, zero initial animations, running CSSTransitions, five synchronous changes for five clicks, final single light selection, and border-color among interpolated properties. `category-motion.json` records 24 live CSSAnimation effects at 260ms.
- Screenshots are still images; recorded running effect metadata and Electron assertions provide motion evidence, not a video capture or a claim about a currently open app.
- Searchable category data is a controlled 60-item fixture mounted into the real Electron renderer component to avoid remote catalog dependency. Selection settings use the normal actual UI and backend IPC.
- Whole test suites and packaging were intentionally not run per task scope. Existing unrelated dirty files were preserved. Evidence/logs remain in the ignored evidence directory; only this report is force-added alongside task-owned source/test files.

## Review round 1 fix: wallpaper outline cue
Reviewer finding confirmed against existing global CSS: wallpaper selection is indicated by `outline`, which was missing from the focused transition properties. Added wallpaper-only outline-color interpolation plus stable transparent 2px outline/2px offset on unselected non-focus-visible cards. The existing selected outline and keyboard focus outline remain supplied by their existing rules; no global file was edited and outline geometry does not affect layout.

Added a real Electron test that clicks the actual wallpaper picker, observes a running outline-color CSSTransition, waits for settlement, and asserts exactly one selected card with the expected 2px outline, 2px offset and default accent rgb(147,168,255). It then enables the actual reduced-motion checkbox and selects another wallpaper, asserting immediate correct outline styling with no active animation.

- RED: `npx playwright test --config tests/usability.config.ts tests/usability-option-motion.spec.ts -g 'wallpaper selected outline'` exit 1, no running outline-color transition (`fix-wallpaper-red.log`).
- `npm run typecheck` exit 0 (`fix-wallpaper-typecheck.log`).
- `npm run build` exit 0 (`fix-wallpaper-build.log`), no packaging.
- Same targeted Electron command GREEN exit 0, 1/1 passed (`fix-wallpaper-green.log`). Repeated once after strengthening settled color assertions, also exit 0, 1/1 passed; final log retained.
- `git diff --check -- src/renderer/components/choice-motion.css tests/usability-option-motion.spec.ts` exit 0 (line-ending warnings only).
- `wallpaper-motion.json` records the real running outline-color transition. No full suites were rerun; the fix is limited to the isolated stylesheet and focused test.
