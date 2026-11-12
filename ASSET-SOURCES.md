# Artwork sources

The original artwork files in `public/assets` (listed below) were copied without alteration from the user-authorized existing artwork directory `E:\测试\desktop\ui\assets` on 2026-11-03. The source directory was read only. Runtime and packaged builds use locally bundled assets.

Wallpaper: moonlake.png (default), aurora.png, garden.png, dunes.png, bloom-light.png, bloom-dark.png.
Opening: opening-lunar.png, opening-liquid.png. Existing marks: logos/lunar.svg, logos/academy.svg, logos/liquid.svg.

Reproduce the copy locally with `node scripts/copy-assets.mjs`; this script is optional and never used at runtime or during normal build. This initial import added no generated artwork or music. Later player avatars use official Minecraft skin services.

On 2026-11-04 four PCL-distributed Minecraft block icons were selectively copied to `src/renderer/assets/pcl-blocks`: Grass.png, CommandBlock.png, CobbleStone.png, GoldBlock.png. Exact archive paths and rights attribution: `notices/pcl-version-assets.txt` and `docs/pcl-source-references.md`. No other archive assets were extracted.

On 2026-11-05 `public/assets/logos/zhumeng-generated.png` was created with the built-in ImageGen tool at the user's explicit request. The generated opaque navy/lavender M-shaped dream-gate PNG is copied without image edits and used consistently for navigation, opening, native window and application icons. It is not copied from PCL or the artwork directory. `build/icon.ico` contains standard 16–256 px resizes generated reproducibly with `electron scripts/make-icon.cjs`. The generation prompt and source output name are recorded in `docs/superpowers/specs/2026-11-05-brand-imagegen.md`.

The earlier marks and opening backgrounds remain preserved assets, but are no longer the primary brand/opening. The optional artwork copy script does not overwrite the new PNG. No WPF opening code or PCL brand mark was reused.

On 2026-11-12 `public/assets/wallpapers/voxel-twilight.png` and `voxel-dawn.png` were generated separately with the built-in ImageGen tool during an initial launcher-background design pass. Both are original generated voxel landscapes, not game screenshots or PCL artwork. Actual output size is 1672×941; original PNG bytes are preserved. Exact prompts, source output paths and visual inspection notes are recorded in `docs/artifacts/2026-11-12-wallpaper-prompts.md`. Existing imported wallpapers remain available.

The user then clarified that new backgrounds should match the original moon-lake painterly anime landscape rather than voxel art. `public/assets/wallpapers/sakura-night.png` and `cloud-dawn.png` were generated separately with the built-in ImageGen tool using the authorized `moonlake.png` as a style reference. They retain original 1672×941 output bytes and contain no interface or logo. Their exact prompts and reference provenance are appended to the same prompt record. The original moon-lake remains the default; voxel assets remain optional alternatives.
