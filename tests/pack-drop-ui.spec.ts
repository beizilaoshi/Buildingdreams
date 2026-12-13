import { test, expect, _electron as electron } from "@playwright/test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ZipFile } from "yazl";

test("dropping a supported pack archive opens its install preview", async () => {
  const data = await mkdtemp(join(tmpdir(), "zhumeng-pack-drop-"));
  const filePath = join(data, "Dream Pack.mrpack");
  const zip = new ZipFile();
  zip.addBuffer(Buffer.from(JSON.stringify({
    formatVersion: 1,
    game: "minecraft",
    versionId: "fixture",
    name: "拖放演示整合包",
    dependencies: { minecraft: "1.21.1", "fabric-loader": "0.16.9" },
    files: [],
  })), "modrinth.index.json");
  const chunks: Buffer[] = [];
  const archive = new Promise<Buffer>((resolve) => {
    zip.outputStream.on("data", (chunk) => chunks.push(chunk));
    zip.outputStream.on("end", () => resolve(Buffer.concat(chunks)));
  });
  zip.end();
  await writeFile(filePath, await archive);
  const app = await electron.launch({ args: ["."], env: { ...process.env, ZHUMENG_DATA_DIR: data } });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector(".home-intro");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "整合包", exact: true }).click();
    const fileInput = await page.evaluateHandle(() => {
      const input = document.createElement("input");
      input.type = "file";
      document.body.append(input);
      return input;
    });
    await (fileInput.asElement() as any).setInputFiles(filePath);
    await page.getByRole("button", { name: "首页", exact: true }).click();
    await page.evaluate(() => {
      const target = document.querySelector("main")!;
      const file = (document.querySelector('input[type="file"]') as HTMLInputElement).files![0];
      const transfer = new DataTransfer();
      transfer.items.add(file);
      target.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    });
    await expect(page.locator(".global-pack-drop-overlay")).toHaveClass(/is-visible/);
    await page.evaluate(() => { document.documentElement.dataset.motion = "reduced"; });
    const particle = page.locator(".global-pack-drop-overlay .pack-orbit-particle").first();
    const before = await particle.evaluate(el => getComputedStyle(el).transform);
    await expect.poll(() => particle.evaluate(el => getComputedStyle(el).transform)).not.toBe(before);
    await page.screenshot({ path: "validation/pack-orbit-overlay.png" });
    await page.evaluate(() => {
      const target = document.querySelector("main")!;
      const file = (document.querySelector('input[type="file"]') as HTMLInputElement).files![0];
      const transfer = new DataTransfer();
      transfer.items.add(file);
      target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    });
    await expect(page.getByRole("heading", { name: "拖放演示整合包", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "安装整合包", exact: true })).toBeVisible();
    await page.getByRole("heading", { name: "拖放演示整合包", exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: "validation/pack-drag-drop-demo.png" });
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
