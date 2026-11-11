# Option Motion Implementation Plan
> For agentic workers: REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development.
Goal: smooth visible option/category transitions without slowing interaction.
Architecture: existing choice control, persistent tiles for selection changes, isolated motion CSS using current settings; existing page entry improved through CSS only.
Spec: docs/superpowers/specs/2026-11-11-option-motion-design.md
Constraints: no packaging/global dirty edits, maintain card layout/focus/typed values/change contracts, respect reduced motion and speed.
## Task 1
Files: components/choice.ts, new components/choice-motion.css, new tests/usability-option-motion.spec.ts. Optional tiny helper only if concrete need. Do not edit main.ts/global styles.css/dirty tests.
- [x] Inspect choice callers and reproduce missing selection transition.
- [x] Focused behavior/animation RED, minimal implementation, GREEN. Include DOM/focus keyboard, rapid click final state/events, categories, no init animation and motion preferences.
- [x] Typecheck/build and existing affected choice regressions once; preserve raw logs and visual evidence.
- [x] Commit only owned files and report .superpowers/sdd/2026-11-11-option-motion/task-1-report.md.
- [x] Independent task review then final integration review; scoped fixes only.