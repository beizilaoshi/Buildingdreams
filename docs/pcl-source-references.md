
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
