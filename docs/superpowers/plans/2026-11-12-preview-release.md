# 0.0.1 preview release plan

User explicitly authorizes automatic GitHub update checks, packaging and publishing a 0.0.1 preview, and improving repository presentation for `beizilaoshi/Buildingdreams`. The link target is the repository, despite its unrelated visible label. Repository currently public/empty, main default. Connected GitHub account has no push permission; normal existing Git Credential Manager login is the owner beizilaoshi with admin/push verified through API, token kept only in memory and never logged.

## Deliverables and architecture

- Package version `0.0.1-preview.1`, release name 筑梦启动器 0.0.1 预览版, tag `v0.0.1-preview.1`, GitHub prerelease=true. ASCII artifact filenames `Buildingdreams-${version}-x64-portable.exe` and `Buildingdreams-${version}-x64-nsis.exe`, plus SHA256SUMS. Product UI remains Chinese.
- Main-owned update service queries the fixed public repository Releases API, including previews. Persisted `checkUpdatesOnStartup` boolean defaulttrue and `updateChannel` preview/stable defaultpreview. Semantic version ordering, ignore drafts/malformed releases and non-newer versions, strict repository URLs, bounded network responses/deadline, singleflight checks. UI manual check, current/latest/check status and explicit release/download actions. Startup checks asynchronous/quiet for network errors, no automatic executable replacement or execution. Public runtime requests contain no Git credentials.
- Repository homepage: polished Chinese README with logo, actual preview screenshots, release download links, feature overview, practical usage, native login dependency, development/build requirements and third-party attribution; truthful preview limitations. Update repository About description/topics/homepage if accessible.
- Reproducible publication source snapshot aligned with the actual tested working tree. Audit existing dirty runtime files and required untracked modules, exclude personal data, tests backups, validation output, internal review/plan directories and historical prototypes. Do not reset/stash/stage-all existing local work or publish raw local Git history. Prepare a separate owned release-source staging directory with explicit allowlist, build/test it where feasible, scan for private data before any remote write.

## Tasks and gates

1. Implement version/update service/settings/UI and focused tests; original dirty main/index/types/about changes require byte backup + task-only staging. Independent source review.
2. README and repository presentation assets/release notes in local files; independent documentation review.
3. Read-only publication/source readiness audit of dirty working tree, dependency inclusion, reproducibility, secrets/paths and release contents. Controller curates source snapshot based on report.
4. Full local type/test/build check appropriate to public release, Windows x64 portable+NSIS build into a fresh versioned output, package verification and isolated actual packaged login/home/download/live-background smoke. Preserve old packages/user data. Review concrete artifacts and source snapshot before upload.
5. Using verified owner credentials through normal Git/GitHub API, initialize empty main with clean source snapshot, create matching tag and draft prerelease, upload verified assets and checksums, update About, then publish prerelease. Verify public URLs, source tag, asset sizes/digests and live update check. No force push or deletion of remote work; recheck remote before creating main/tag. Existing authorization permits publication without another confirmation.

Each implementation task uses a separate reviewer. Consolidate final integration fixes into one wave. Continue independently; ask only if real access/external blocker cannot be resolved. All release claims must be supported by completed checks; disclose any remaining manual Microsoft authorization/full-game testing limit.
