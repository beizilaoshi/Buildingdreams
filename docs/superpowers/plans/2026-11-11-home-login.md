# Home Login Modes Implementation Plan
> For agentic workers: REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development.
Goal: PCL-like direct home offline/Microsoft identity modes retaining multiaccount convenience.
Architecture: shared coherent kind-aware selection helpers in renderer/ui.ts, focused home account card component, existing modal/device auth/launch service reused.
Spec: docs/superpowers/specs/2026-11-11-home-login-design.md
Constraints: no packaging/live auth claims, preserve all preexisting dirty work, no cross-kind fallback, cinematic home/card/motion preserved.
## Task 1
Files clean: renderer/ui.ts, views/home.ts, components/account-manager.ts, components/launch-controls.ts (optional missing callback), new focused home-account.ts/.css if useful, new usability-home-login.spec.ts. Existing dirty tests/ui.spec.ts only narrow authorized expectation adaptation if actual existing layout contract changed; preserve backup/exact task delta, never stage whole.
- [x] Read PCL homepage snippets and current selection/auth caller contracts.
- [x] RED real Electron regressions on mode selection/memory, direct missing identity action, matching start IDs and no cross-kind fallback.
- [x] Implement minimal coherent selection state/home account modes, no backend changes.
- [x] GREEN focused cases; affected existing account/home/choice regressions once, typecheck/build. Capture real960/1280screens.
- [x] Self-review, task-only commits/report .superpowers/sdd/2026-11-11-home-login/task-1-report.md.
- [x] Independent spec/quality review and final single-task integration synthesis; fix concrete findings only.