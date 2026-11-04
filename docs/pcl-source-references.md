
## Minecraft version browser (Task 2)
Selectively adapted from the user-supplied, read-only `D:\下载\PCL-2.12.7.3.zip`, archive root `PCL-2.12.7.3/Plain Craft Launcher 2/`:
- `Pages/PageDownload/PageDownloadInstall.xaml.vb`, `LoadMinecraft`: release/snapshot/ancient/April-Fools categories, snapshot correction, explicit April-Fools IDs and UTC+2 April 1 rule, source release-date ordering, latest and expandable group presentation.
- `Modules/Minecraft/ModMinecraft.vb`, `GetMcFoolName`: identification reference (descriptive prose not copied).
- `Pages/PageDownload/ModDownloadLib.vb`, `McDownloadListItem`: four category icon mapping and version/date row.
- Only four small images copied: `Images/Blocks/{Grass,CommandBlock,CobbleStone,GoldBlock}.png` → `src/renderer/assets/pcl-blocks/`. These are PCL-distributed Minecraft block imagery; upstream Minecraft artwork belongs to Mojang/Microsoft, distinct from launcher code licensing.
The implementation retains official manifest IDs (including `20w14infinite`) for installation, instead of rewriting them for display, and exposes actual manifest `latest` IDs. Missing dates/latest metadata remain explicitly unknown. The original archive was not modified or fully extracted.

SHA-256 (archive bytes and copied asset bytes checked equal):

| File | SHA-256 |
| --- | --- |
| Grass.png | `f2a69811c4d596349b15643e7ae75870cfbc82cf5dc6d542c62de1f9792825ab` |
| CommandBlock.png | `3065e07b0777806c3f9b9460e9eb2b0539834122665fa6018d80cfc136db8e30` |
| CobbleStone.png | `718c6cca154325d7d53f45770a298f8c555114db40baffcb02ba3f1bdd080398` |
| GoldBlock.png | `4fc6dadce45d6a8564235c7651ae41ac5fd2d3edf24af880935358687356c5e8` |

## Mod and modpack browser (Task 3)

Selectively ported interaction rules from the same user-supplied read-only archive, without copying upstream credentials, binaries or branding:

- `Pages/PageDownload/Resource/PageResource.xaml(.vb)`: search facets, 40-result pages, retained search context; `Modules/Resource/ResourceSearcher.vb`, `SearchRequest.GetModrinthAddress` supplies actual Modrinth facet semantics. This task enables only the implemented Modrinth source, not fake CurseForge/combined results.
- `Modules/Resource/ResourceProject.vb`, `ToResourceItem` and `Controls/MyResourceItem.xaml.vb`, `MyResourceItem_Click`: real project identity/logo/author/summary/metrics and project drilldown instead of immediate installation.
- `Pages/PageDownload/Resource/PageDownloadCompDetail.xaml(.vb)` (class `PageDownloadResourceDetail`), `Load_OnFinish`, `GetGroupedVersionName`, `UpdateFilterResult`: identity/actions header, version-first screen, exact/minor/ancient filter reduction, Minecraft/loader groups, selected group pinned/open, independent expansion state.
- Same file `ResourceFilesCardPreload`, and `Controls/MyCard.vb`, `StackInstall` types 8/9: required dependency project rows above version files, nested Back, date-descending files, duplicate display-name disambiguation, Mod SaveAs versus named new-instance pack install and independent SaveAs. Ordinary settings remain visible cards.
- `Modules/Minecraft/ModMinecraft.vb`, `McVersion.NameToVersion` / `VersionToDrop`: numeric legacy 1.x and calendar 26.x ordering. Task 3 shares the comparator through `shared/minecraft-versions.ts`.

Implementation is independent TypeScript using existing TaskService/NetworkService install/dependency paths. Remote body remains bounded text data; no remote HTML is injected. Actual public API project/team schemas were checked against [project](https://docs.modrinth.com/api/operations/getproject/), [project versions](https://docs.modrinth.com/api/operations/getprojectversions/) and [team members](https://docs.modrinth.com/api/operations/getteammembers/) primary documentation. Public metadata/icon fixtures and capture attribution are in `tests/fixtures/content/README.md`; these fixtures are test-only. No measured wholesale reuse percentage or full PCL functionality parity is claimed.


## Resource packs, shaders and datapacks (Task4A)

Consulted the same read-only archive under `Plain Craft Launcher 2/` (only the following text sources extracted to ignored scratch):
- `Pages/PageDownload/Resource/PageDownloadResourcePack.xaml(.vb)`, `PageDownloadShader.xaml(.vb)`, `PageDownloadDataPack.xaml(.vb)`: distinct logical resource pages using shared `PageResource`, per-type names/tags, resourcepack style/core-shader tags, shader style/features and datapack world/game-mechanics categories.
- `Modules/Resource/ResourceSearcher.vb`, `SearchRequest.GetModrinthAddress` (lines 94–109): `project_type:<logical resource type>` search facet, separate Minecraft `versions` facet, loader/category facets only when applicable; 40-result shared search context. Only resource type and relevant Minecraft filters are enabled in this task; additional tag/Chinese search remains subsequent work.

Primary API documentation consulted: [search projects](https://docs.modrinth.com/api/operations/searchprojects/) and [list project versions](https://docs.modrinth.com/api/operations/getprojectversions/). Live production-service checks on 2026-11-04 verified Dark mode (`9wyd4FMB`, resourcepack/minecraft), Complementary Reimagined (`HVnmMxH1`, shader/iris+optifine) and Terralith (`8oi3bsk5`, direct project_type=mod but logical datapack with datapack-loader ZIP). Search accepts `project_type:datapack`; direct project metadata must remain faithful and version filtering uses `loaders=["datapack"]`. Fabric/Forge chips must not constrain ZIP resources. Captures and icon provenance are recorded in `tests/fixtures/content/README.md`.

The independently implemented resource installer resolves real game/world paths in main, verifies one selected ZIP, stages within the target filesystem, and exclusively publishes without replacing existing files. It does not extract archives, install shader environments, or claim dependency completion. Mod and pack installers remain separate. CurseForge, batch Mod import and full PCL parity remain open.

## PCL Chinese aliases and category search (Task4D)

Original source: the same user-supplied, read-only `D:\下载\PCL-2.12.7.3.zip`, root `PCL-2.12.7.3/Plain Craft Launcher 2/`. Consulted `Modules/Resource/WikiEntry.vb` (source-line MC百科 IDs, rank, CF/MR slug mapping, optional Chinese aliases and `*` suffix), `ResourceSearcher.vb` (`ChineseSearch`, alternate search terms and compatibility facets), `ResourceProject.vb` (`TranslatedName`, `WikiEntry`, Modrinth category badge mapping), and `Pages/PageDownload/Resource/PageDownload{Mod,Pack,DataPack,Shader,ResourcePack}.xaml` (exact category labels and `Tag="CFID/MRslug"` mappings).

Copied the **unmodified** `Resources/moddata.zip` to `public/data/pcl-moddata.zip` (394453 bytes; SHA-256 `12cd763062f0cc361f38db5f370e2725257a2a8d59f301a1fd1c5b59b63fb644`). Its only member, `moddata.txt`, is 791112 UTF-8 bytes: 25410 original source lines, 22109 entries, 11634 MR mappings and 8225 nonempty Chinese names. Empty source lines continue to count toward MC百科 IDs; multiple `¨` entries share that line ID. CF-only and MR-only mappings remain distinct. Raw aliases separated by `/`, English suffixes and source-derived `*` expansions are retained. Historical slug punctuation remains metadata; only candidates satisfying existing provider request-ID rules are sent to the API.

Main loads the packaged `dist/renderer/data/pcl-moddata.zip` via the guarded in-memory archive reader, verifies its SHA-256, limits compressed/uncompressed bytes (1 MiB), source lines (30000), entries (40000), individual lines (4096 characters), mapping text (256 characters) and numeric ranks (0–1000000). The parsed index is process-cached; recent display project lookups are capped at 128. Main still freshly validates upstream project/version metadata for installation. Missing, corrupt or unexpected snapshots visibly fall back to original-query search. No automatic database updates or machine-generated translations are used.

Chinese Mod/datapack queries rank exact aliases before partial/mixed matches, search at most eight mapped MR slugs through normal type/MC/loader/tag facets, accept only matching real slugs, deduplicate provider project IDs, and paginate the bounded candidate result set honestly. If no mapped hit matches, the original query is sent unchanged. Native Chinese pack names go directly to Modrinth; Mod dictionary names never decorate packs. The original upstream title, slug, IDs and file identities remain intact beside optional Chinese display metadata. The snapshot has historical coverage limits; users can continue with an English name.

Category IDs are canonical internal `mr-<slug>` / `cf-<ID>` values validated for the selected resource kind. Mod 科技 `412/technology` and pack 科技 `4472/technology` are distinct source mappings. Pack 空岛 `4736/` is visibly unavailable on Modrinth and rejected in main; pack 性能优化 `/optimization` remains MR-only. A selected tag adds a separate AND facet without replacing the query. Common/selected cards and a searchable, bounded “更多标签” dialog avoid an expanded tag wall. Badge translations follow `ResourceProject.vb`; unknown categories remain literal.

PCL / MC百科 attribution is preserved in `notices/pcl-content-data.txt`; the archive root `LICENCE` is copied byte-for-byte to `notices/PCL-LICENCE` (SHA-256 `0031dc3e32f22d926748ba4d65a856af5bb6508842d7dbbe0c2e2d7068317cf0`). This is the original author's custom rights guidance, not an inferred MIT/data license. The source database archive contains no separate notice. Both notices are included in generated app licenses and supplemental package notices. User-stated original-author selective-reuse permission is the session authorization; developer credit remains 杯艺宣.

Actual production-service public Modrinth query on 2026-11-04: `钠`, Mod + Minecraft `1.21.1` + Fabric + 性能优化 returned real Sodium `AANobbMI` / slug `sodium`, with Chinese display `钠 (Sodium)` and original title `Sodium`. The unmodified snapshot has 22109 entries; live metadata is separate and time-varying. Raw response and direct production project lookup: `scratch/pcl-chinese-live.json`. No account credentials or installation/download completion are claimed by this metadata smoke.
