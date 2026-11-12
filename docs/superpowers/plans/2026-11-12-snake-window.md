# Game-window launch transition implementation plan

> For agentic workers: use superpowers:subagent-driven-development. User has authorized continuous work with independent implementation and review agents.

**Goal:** Keep the interactive snake overlay until the launched game's actual visible window appears.

**Architecture:** Keep `running` as process lifecycle state. Add an explicit window-readiness signal from an owned, cancellable Windows detector. The renderer closes on confirmed window readiness or terminal launch state. Delay launcher hide/minimize until window readiness, without using fixed delays or log-text guesses.

**Tech stack:** Electron, TypeScript, existing owned PowerShell helper patterns and Windows window APIs.

## One implementation task and independent review

- [x] Add focused failing coverage for a running process without a visible window; preserve cancellation and terminal-state behavior.
- [x] Detect a visible top-level window belonging to the current owned child. Verify ownership/process identity and reject stale callbacks. Clean up helpers on exit/cancel/disposal.
- [x] Extend shared launch state and renderer readiness predicate. Clear readiness on new attempts and delay launcher actions.
- [x] Run focused lifecycle, detector and Electron snake tests, typecheck/build; independently review source and test evidence. Fix only actionable findings and re-review.
- [x] Build updated Windows test artifacts in a separate output directory, verify contents and packaged startup, then provide a distinctly named portable executable.

Preserve all pre-existing dirty work using byte backups and exact task-only staging for dirty files. Do not move user games or read account credentials. Test actual window detection with an owned temporary GUI process where feasible; never launch user games solely for automated tests. Packaging is authorized by the ongoing request to test the launcher.

Implementation `ce3523a`; independent review approved. Full suite: 374 tests. Focused actual Windows delayed GUI/unrelated-window/abort proof and Electron snake test passed, as did typecheck/build. Evidence: `.superpowers/sdd/2026-11-12-snake-window/`. Window readiness is supported for visible top-level windows of the owned JVM, not arbitrary descendants. Detector failure does not pretend the game is ready; cancel remains available.

Windows x64 portable/NSIS artifacts built in `release/测试版-20261112-window-ready`. Package content/hash verification and isolated packaged home/download startup checks passed. Distinct portable copy: `release/筑梦启动器-20261112-窗口等待版.exe`, SHA256 `1da21735432701c7d25be1b26f2eb79042df38c75b20ed2b8bbe1b8f6a700851`. No user game was launched for verification.
