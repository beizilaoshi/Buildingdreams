# Usability implementation plan
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development.
**Goal:** Common launcher workflows communicate real state and require fewer detours.
**Architecture:** Existing typedservices/lifecycle/events; focusedUI reuse, no newruntime dependencies.
**Spec:** docs/superpowers/specs/2026-11-11-usability-design.md
## Global constraints
No packaging/releasefile edits. Preserve currentdirtyworktree andallunrelatedchanges. Cardchoices/scenichome/logo/opening remain. Separate implementerandreviewer; no parallel sourceimplementers. No backendauth/launchsecurityweakenings orfeatureparitywishlist. ScopedrealElectronregressions+typecheck/build, no repeatedbroadfullsuite.
### Task 1: Launch and library workflow
- [ ] Unified truthful launch actions home/library, pending/realstate/start/stop/cancel, stalestatusguard, capturedtarget/account andactualfailure handling.
- [ ] Direct librarylaunch, conciseprimaryactions, explicitmanage dialog for script/log/mapping; no hiddenaccordionmenu.
- [ ] Emptysearch explanation+clear; selectedgame visiblyidentified; capturedidscope acrossasyncs.
- [ ] Direct accountsectionnavigation/focus fromhome/missingaccountstart; preserveexisting login implementation andsettings.
- [ ] BehavioralRED/GREEN focusedElectrontests rapidclick/preparing/running/cancel/stopping/failure/retry/lateinitialstatus/librarynonselectedid/accountfocus/zeroquery/managemodalback; existing launch/card/home regressions; typecheck/build. Reportandindependentreview, no packaging.
### Task 2: Content workflow corrections
- [ ] Controller finalizes exactscope from audit-content.md; fix observed highimpactsearch/target/submit/retry flaws usingexisting services.
- [ ] Focused behavioral validation andseparateindependentreview; no packaging.
