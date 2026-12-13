import { copyFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
const source = String.raw`E:\测试\desktop\ui\assets`;
const files = [
  "moonlake.png",
  "aurora.png",
  "garden.png",
  "dunes.png",
  "bloom-light.png",
  "bloom-dark.png",
  "opening-lunar.png",
  "opening-liquid.png",
  "logos/lunar.svg",
  "logos/academy.svg",
  "logos/liquid.svg",
];
for (const file of files) {
  const target = resolve("public/assets", file);
  await mkdir(resolve(target, ".."), { recursive: true });
  await copyFile(join(source, file), target);
}
