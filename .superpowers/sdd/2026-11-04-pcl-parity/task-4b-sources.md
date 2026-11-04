# CurseForge provider source reference (2026-11-04)

Consulted official https://docs.curseforge.com/rest-api/ (Base URL, Pagination Limits, Authentication, Search Mods, Get Mod, Get Mod File, Get Mod Files, Mod, File, FileDependency, FileRelationType, FileReleaseType, HashAlgo, ModLoaderType, Pagination). API is fixed HTTPS api.curseforge.com; x-api-key is header-only. Runtime has no configurable credential endpoint or copied upstream key.

Read-only original archive: `D:\下载\PCL-2.12.7.3.zip`.

Exact original members consulted:
- `PCL-2.12.7.3/Plain Craft Launcher 2/Modules/Resource/ResourceSearcher.vb` — SearchRequest.GetCurseForgeAddress, lines 68–100; game432, class IDs, facets/loaders and search query.
- `PCL-2.12.7.3/Plain Craft Launcher 2/Modules/Resource/ResourceProject.vb` — lines 91,150–198; provider-specific CurseForgeSlug lookup, author/logo/name/project/file grouping. Existing verified extraction `scratch/pcl-ResourceProject.vb` read only.
- `PCL-2.12.7.3/Plain Craft Launcher 2/Modules/Resource/ResourceVersion.vb` — lines 119–165; release type, hashes, downloadUrl, required dependencies, game versions. Deliberate differences: no inferred URL, no silent removal of incompatibles, no SHA1 fallback to unsupported MD5 download, no hard-coded dependency exclusions.
- `PCL-2.12.7.3/Plain Craft Launcher 2/Modules/Resource/ResourceFile.vb` — inspected local JAR metadata path; remote API file mapping belongs to ResourceVersion.vb.
- Earlier Task4D shared/content-tags source records retain original PageDownloadMod/Pack/DataPack/Shader/ResourcePack.xaml per-kind category IDs; reused rather than a separate category dictionary.

Fixtures in tests/curseforge-content.test.ts and tests/curseforge-transactions.test.ts and Electron test are **synthesized from documented schemas**, not captured authenticated responses. No real API key was available or obtained. Fake keys are confined to fixtures. Keyed live CF search/install has not been validated.

Bounds: search and file list page <=50 and index+pageSize <=10000; full versions fetched sequentially under cancellation and 20s operation deadline, explicit failure if limit reached; API response <=4 MiB, project categories/authors <=100, per-file gameVersions <=200, hashes <=10, dependencies <=1000, recursive Mod projects <=256; dictionary candidate expansion <=8. Files retain blocked identity/date/filename plus official HTTPS page, and shared download paths require size and supported SHA1/SHA256. SHA1 verifies transferred bytes; no claim of cryptographic authenticity.
