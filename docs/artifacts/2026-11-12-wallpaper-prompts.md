# Launcher wallpaper provenance — 2026-11-12

Both assets were generated separately with the built-in `image_gen.imagegen` tool in default built-in generate mode (`transparent_background: false`). No CLI/API fallback, input image, or external stock asset was used. These are AI-generated project assets; no third-party asset license was supplied by the generator, and this record does not assert a separate stock/Creative Commons license. They are Minecraft-inspired voxel scenery, with no Minecraft logo or game screenshot.

Requested dimensions: 2048×1152, wide 16:9. Actual built-in outputs: 1672×941 PNG, preserved without resizing or other image edits.

Visual inspection: both files were opened with `view_image`; no text, UI, watermark or characters visible. Twilight uses purple/navy sky, a small block moon, right/lower grass terraces and warm lanterns. Dawn uses a blue/sage sky, peach horizon and stepped pine-covered hills. Both leave quiet central/left sky for interface overlays.

## voxel-twilight

- Project path: `public/assets/wallpapers/voxel-twilight.png`
- Built-in key: `builtin:voxel-twilight`
- Source path: `C:\Users\Administrator\.codex\generated_images\01a1cf7c-0506-79c2-8fe6-0393e93cd502\exec-99d889b2-a637-4df7-9e88-af6a6a310f15.png`
- Exact prompt:

```text
Use case: stylized-concept
Asset type: premium Minecraft-inspired launcher background wallpaper, wide 16:9 landscape, requested 2048x1152 pixels.
Primary request: a serene voxel world at twilight, floating terraces of grass blocks with blocky pine silhouettes, distant tiny warm lanterns.
Style/medium: restrained polished stylized 3D voxel render, simple clean cubic forms, soft atmospheric depth.
Composition/framing: expansive purple navy twilight sky; keep left and center very quiet and low detail for launcher UI overlay; landscape terraces and pines mainly along lower and right edges; a small moon in upper right. Calm scenic background, not a poster.
Lighting/mood: serene purple and navy dusk, a few tiny warm lantern accents, subtle volumetric haze.
Constraints: full bleed opaque raster wallpaper. No characters, text, logos, watermark or UI. No busy details or noisy texture.
```

## voxel-dawn

- Project path: `public/assets/wallpapers/voxel-dawn.png`
- Built-in key: `builtin:voxel-dawn`
- Source path: `C:\Users\Administrator\.codex\generated_images\01a1cf7c-0506-79c2-8fe6-0393e93cd502\exec-2ad08219-b53d-4b2a-ab63-574216ca346e.png`
- Exact prompt:

```text
Use case: stylized-concept
Asset type: premium Minecraft-inspired launcher background wallpaper, wide 16:9 landscape, requested 2048x1152 pixels.
Primary request: serene voxel world at dawn, gentle stepped grass hills and blocky pine trees, soft sage and blue dawn haze with a warm peach horizon.
Style/medium: restrained polished stylized 3D voxel render, simple clean cubic forms and soft atmospheric depth, cohesive with a purple/navy twilight voxel landscape companion wallpaper.
Composition/framing: expansive quiet sky and low detail left and center for launcher UI overlay; stepped hills and blocky pine silhouettes concentrated at lower and right edges; distant hazy layered hills. Calm scenic background, not a poster.
Lighting/mood: soft early dawn, gentle sage/blue atmosphere, subtle warm peach horizon light.
Constraints: full bleed opaque raster wallpaper. No characters, text, logos, watermark or UI. No busy details or noisy texture.
```

## Style correction: painterly Japanese anime landscapes

The user clarified that the desired primary background style is the existing `public/assets/moonlake.png`: painterly Japanese anime scenery with moonlit lake, stars, cherry blossoms, mountains and wooden temples. The two earlier voxel images are optional alternatives, not the primary direction. The existing moonlake image was preserved.

Both new images were generated using the built-in `image_gen.imagegen` tool in reference-guided generate mode: `referenced_image_paths: ["E:/筑梦启动器/public/assets/moonlake.png"]`, `transparent_background: false`. The local reference was inspected with `view_image` before generation and used solely for visual style; the requested compositions are new. No CLI/API fallback or external stock imagery was used. Reference provenance is the pre-existing project asset; no additional license grant is asserted. Outputs are AI-generated project assets and no separate stock/Creative Commons license was supplied by the generator.

Actual outputs are 1672×941 PNG (requested 2048×1152), copied unchanged. Both were opened with `view_image` and checked: coherent painterly anime rendering, quiet left/center lake and sky, main blossoms and temples at right, no visible characters, text, UI, logo or watermark.

### sakura-night — 樱庭星夜

- Project path: `public/assets/wallpapers/sakura-night.png`
- Built-in key: `builtin:sakura-night`
- Source path: `C:\Users\Administrator\.codex\generated_images\01a1cf7c-0506-79c2-8fe6-0393e93cd502\exec-bca27028-386d-45d7-a0f3-6217baae0c38.png`
- Exact prompt:

```text
Use case: stylized-concept
Asset type: launcher landscape wallpaper, wide 16:9, requested 2048x1152.
Input image: public/assets/moonlake.png is a STYLE REFERENCE ONLY, not an edit target.
Primary request: create a new original composition in the same cohesive painterly Japanese anime landscape style as the reference. Sakura starry night: a tranquil mountain lake, lavender and indigo night sky, luminous moon and delicate stars, soft cherry blossoms, an elegant wooden lakeside temple with tiny warm lanterns on the lower right.
Style/medium: finely painted anime background art, delicate brushwork, luminous atmospheric perspective, graceful natural shapes, polished and romantic like the reference, NOT voxel or blocky.
Composition: original scene different from the reference. Broad calm lake and open sky left and center provide quiet visual breathing room for launcher overlay. Main cherry blossoms, wooden temple details and landscape focal elements concentrate lower/right; layered distant mountains. Detailed painting with restrained contrast in center/left.
Constraints: landscape only, no UI, text, logos, watermark, characters, interface panels or lettering. Opaque full bleed image.
```

### cloud-dawn — 云海晨光

- Project path: `public/assets/wallpapers/cloud-dawn.png`
- Built-in key: `builtin:cloud-dawn`
- Source path: `C:\Users\Administrator\.codex\generated_images\01a1cf7c-0506-79c2-8fe6-0393e93cd502\exec-a0073228-f8c7-418c-8534-05b73bdb848d.png`
- Exact prompt:

```text
Use case: stylized-concept
Asset type: launcher landscape wallpaper, wide 16:9, requested 2048x1152.
Input image: public/assets/moonlake.png is a STYLE REFERENCE ONLY, not an edit target.
Primary request: create a new original composition in the same cohesive painterly Japanese anime landscape style as the reference. Cloud-sea dawn: a tranquil Japanese mountain lake high above a soft sea of clouds, distant mountain ridges, warm peach and lavender early dawn sky, cherry blossom branches and a tiny traditional wooden temple on the lower right.
Style/medium: finely painted anime background art, delicate brushwork, luminous atmospheric perspective and graceful natural forms, polished romantic scenery like the reference, NOT voxel or blocky.
Composition: original scene different from the reference. Expansive softly colored sky and serene lake/cloud haze in left and center leave quiet visual breathing room for launcher overlays; cherry blossoms, tiny temple and foreground landscape gather lower/right. Gentle cloud layers around mountain islands, soft reflections. Detailed painting but calm and low contrast in left/center.
Lighting: tranquil soft dawn, peach horizon glow, lavender-blue shadows, restrained warm temple lantern accent.
Constraints: landscape only, no UI, text, logos, watermark, characters, interface panels or lettering. Opaque full bleed image.
```


