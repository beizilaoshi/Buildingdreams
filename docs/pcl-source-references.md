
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
