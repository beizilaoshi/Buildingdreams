# Artwork sources

All files in `public/assets` were copied without alteration from the user-authorized existing artwork directory `E:\测试\desktop\ui\assets` on 2026-11-03. The source directory was read only. Runtime and packaged builds use only copied assets.

Wallpaper: moonlake.png (default), aurora.png, garden.png, dunes.png, bloom-light.png, bloom-dark.png.
Opening: opening-lunar.png, opening-liquid.png. Existing marks: logos/lunar.svg, logos/academy.svg, logos/liquid.svg.

Reproduce the copy locally with `node scripts/copy-assets.mjs`; this script is optional and never used at runtime or during normal build. This initial import added no generated artwork or music. Later player avatars use official Minecraft skin services.

On 2026-11-04 four PCL-distributed Minecraft block icons were selectively copied to `src/renderer/assets/pcl-blocks`: Grass.png, CommandBlock.png, CobbleStone.png, GoldBlock.png. Exact archive paths and rights attribution: `notices/pcl-version-assets.txt` and `docs/pcl-source-references.md`. No other archive assets were extracted.
