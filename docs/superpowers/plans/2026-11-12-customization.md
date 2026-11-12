# High customization implementation plan

> Use superpowers:subagent-driven-development, separate implementer and independent reviewer per task. User opted out routine questions; reuse existing checkout and preserve dirty WIP.

Goal: implement docs/superpowers/specs/2026-11-12-customization-design.md with real controls, cohesive backgrounds and searchable card settings.

1. Assets: original generated voxel alternatives b71b495, then user-corrected painterly sakura-night/cloud-dawn backgrounds b743c73 matching the original moon-lake reference; prompt/provenance record and actual images inspected. Original moon-lake remains default.
2. Model/persistence: shared settings defaults/validation, appearance whitelist/presets/groups/profiles/JSON, main file commands and focused tests. Own shared/types.ts (dirty task-only staging), shared/settings.ts, shared/appearance.ts, main/appearance-files.ts and tests. Do not edit index.ts; task4 integrates registration.
3. Appearance UI/runtime: own personalize.ts, glass.ts, new customization.css and home.ts/library.ts integration if needed; no shared model or main.ts/index.ts. Implement exact fixed contract while model task works independently. Card workbench, live controls, save sequencing, groups/reset, named profiles/import/export; readable responsive style. Add focused Electron fixture and screenshots.
4. Settings/application: own settings.ts/new settings components/CSS, main.ts and index.ts (dirty backup+task-only staging); consume new general settings, register file commands from task2. Searchable categorized cards preserving existing workflows, startup page/maximize/notification switches. No shared/model or appearance runtime edits.

Gate each task independently, scoped fixes only. One final cross-task review after all gates, then verify type/build and appropriate focused tests; do not repeat broad checks without reason. New images inspected at actual output size. No package, push, merge or user-game mutations during this feature task.

## Completion

- Model/persistence: 744c47d, atomic export correction 9a66c1d and user-directed style correction ffe8c8e; independent gate approved.
- Settings/application: 81912a9, nonfunctional new-file line ending normalization e5fc9e8; independent gate approved.
- Appearance UI/runtime: 3e55c69, failed-save and group-reset correction c54d302; independent gate approved.
- Final integration correction: 61e1a53, centralized reconciliation keeps pending appearance consistent across other settings saves and delayed responses; scoped final review approved.
- Asset review approved corrected background style, original preservation and provenance. Forty-four appearance fields have UI/runtime consumers, with four editable presets and up to 24 personal profiles.

Validation: 16 focused model/file/settings tests passed; post-integration typecheck/build passed, actual Electron appearance fixture 2/2 and settings fixture 1/1 passed. Visual inspection covered 960×640 and 1280×820, light/dark, preserved moon-lake home and both new painterly backgrounds. Export write failure preserves previous destination; rejected appearance saves, cross-page saves, retry, profile capture and delayed responses have focused coverage. No full user game launch was needed.

User guide: [个性化与设置](../../个性化与设置.md). Asset prompts/provenance: [wallpaper prompts](../../artifacts/2026-11-12-wallpaper-prompts.md). Source remains local on feat/zhumeng; unrelated dirty work and user data preserved. No package, push or merge in this feature task.
