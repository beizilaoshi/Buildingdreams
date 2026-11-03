import { readFile, writeFile, mkdir } from "node:fs/promises";
const packages = [
  "electron",
  "@xmcl/core",
  "@xmcl/installer",
  "@xmcl/unzip",
  "undici",
  "yazl",
];
let text = "筑梦启动器 · 第三方软件许可\n\n";
for (const name of packages) {
  text +=
    `\n===== ${name} =====\n\n` +
    (await readFile(`node_modules/${name}/LICENSE`, "utf8")) +
    "\n";
}
await mkdir("public", { recursive: true });
await writeFile("public/licenses.txt", text);
