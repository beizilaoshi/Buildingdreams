import { describe, it, expect } from "vitest";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixture } from "./minecraft-fixture";
import { InstanceService } from "../src/main/services/instances";
describe("instances", () => {
  it("scans Chinese space path and resolves inheritance", async () => {
    const root = await fixture();
    await mkdir(join(root, "versions", "child"));
    await writeFile(
      join(root, "versions", "child", "child.json"),
      JSON.stringify({
        id: "child",
        inheritsFrom: "base",
        libraries: [],
        mainClass: "custom.Main",
      }),
    );
    const service = new InstanceService();
    const items = await service.importDirectory(root);
    expect(items).toHaveLength(2);
    expect(
      (await service.resolve(items.find((x) => x.versionId === "child")!.id))
        .mainClass,
    ).toBe("custom.Main");
  });
  it("reports missing parent", async () => {
    const root = await fixture();
    await writeFile(
      join(root, "versions", "base", "base.json"),
      JSON.stringify({ id: "base", inheritsFrom: "missing" }),
    );
    expect((await new InstanceService().importDirectory(root))[0].status).toBe(
      "invalid",
    );
  });
});

it("persists per-instance settings and isolates game directories", async () => {
  const root = await fixture();
  const registry = join(root, "registry.json");
  const service = new InstanceService(registry);
  const [item] = await service.importDirectory(root);
  await service.patch(item.id, {
    memoryMb: 4096,
    javaArgs: ["-Dhello=中文 空格"],
    javaPath: process.execPath,
  });
  const loaded = (await new InstanceService(registry).list())[0];
  expect(loaded.memoryMb).toBe(4096);
  expect(loaded.javaArgs).toEqual(["-Dhello=中文 空格"]);
  expect(loaded.gameDir).toBe(join(root, "instances", "base"));
  expect(loaded.resourceDir).toBe(root);
});
