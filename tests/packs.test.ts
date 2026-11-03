import { it, expect } from "vitest";
import { parsePack } from "../src/main/services/packs";
it("parses client environment and dependencies", () => {
  const p = parsePack(
    {
      formatVersion: 1,
      game: "minecraft",
      name: "Demo",
      versionId: "1",
      dependencies: { minecraft: "1.20.1", "fabric-loader": "0.15.0" },
      files: [],
    },
    "modrinth",
  );
  expect(p.minecraft).toBe("1.20.1");
  expect(p.loader?.kind).toBe("fabric");
});
it("CurseForge lists exact required file identities", () => {
  const p = parsePack(
    {
      manifestType: "minecraftModpack",
      manifestVersion: 1,
      name: "CF",
      minecraft: { version: "1.20.1", modLoaders: [] },
      files: [{ projectID: 12, fileID: 34, required: true }],
    },
    "curseforge",
  );
  expect(p.missingFiles).toEqual([{ projectID: 12, fileID: 34 }]);
});
it("rejects malformed packs", () =>
  expect(() => parsePack({}, "modrinth")).toThrow());
import {
  mkdtemp,
  readFile,
  writeFile,
  mkdir,
  readdir,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { ZipFile } from "yazl";
import { PackService } from "../src/main/services/packs";
import { readArchive } from "../src/main/services/archive";
import { InstallService } from "../src/main/services/install";
import { InstanceService } from "../src/main/services/instances";
import { TaskService } from "../src/main/services/tasks";
import { NetworkService } from "../src/main/services/network";
import { vi } from "vitest";
async function fixture(path: string, entries: Record<string, string>) {
  const z = new ZipFile();
  for (const [name, data] of Object.entries(entries))
    z.addBuffer(Buffer.from(data), name);
  z.end();
  await pipeline(z.outputStream, createWriteStream(path));
}
it("installs actual archive overrides atomically, exports allowed files and rolls back failure", async () => {
  const root = await mkdtemp(join(tmpdir(), "packs-"));
  try {
    const file = join(root, "test.mrpack");
    await fixture(file, {
      "modrinth.index.json": JSON.stringify({
        formatVersion: 1,
        game: "minecraft",
        name: "Demo",
        versionId: "1",
        dependencies: { minecraft: "1.20.1", "fabric-loader": "0.15.0" },
        files: [],
      }),
      "overrides/config/a.txt": "base",
      "client-overrides/config/a.txt": "client",
      "server-overrides/config/server.txt": "server",
    });
    const instances = new InstanceService(),
      tasks = new TaskService(),
      install = new InstallService(
        instances,
        tasks,
        new NetworkService(),
        join(root, "instances"),
      );
    const base = vi
      .spyOn(install, "installInto")
      .mockImplementation(async () => ({}) as any);
    const loader = { installInto: vi.fn(async () => "fabric-profile") } as any;
    const packs = new PackService(install, loader);
    const item = await tasks.wait<any>(packs.install(file, "Demo"));
    expect(base).toHaveBeenCalledOnce();
    expect(loader.installInto).toHaveBeenCalledOnce();
    expect(await readFile(join(item.gameDir, "config/a.txt"), "utf8")).toBe(
      "client",
    );
    expect(await readdir(join(item.gameDir, "config"))).toEqual(["a.txt"]);
    await mkdir(join(item.gameDir, "saves"));
    await writeFile(join(item.gameDir, "saves/world"), "secret");
    await writeFile(join(item.gameDir, "accounts.json"), "secret");
    await writeFile(join(item.gameDir, "config/token.json"), "secret");
    const output = join(root, "export.mrpack");
    await tasks.wait(packs.export(item.id, output));
    const archive = await readArchive(output);
    try {
      expect(archive.entries.map((e) => e.fileName)).toEqual([
        "modrinth.index.json",
        "overrides/config/a.txt",
      ]);
    } finally {
      archive.close();
    }
    base.mockRejectedValueOnce(new Error("failure"));
    await expect(tasks.wait(packs.install(file, "Broken"))).rejects.toThrow(
      "failure",
    );
    expect(await instances.list()).toHaveLength(1);
    expect(await readdir(install.root)).toEqual([item.id]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
it("does not register CurseForge missing files and exposes exact IDs", async () => {
  const root = await mkdtemp(join(tmpdir(), "cf-"));
  try {
    const file = join(root, "cf.zip");
    await fixture(file, {
      "manifest.json": JSON.stringify({
        manifestType: "minecraftModpack",
        manifestVersion: 1,
        name: "CF",
        minecraft: { version: "1.20.1", modLoaders: [] },
        files: [{ projectID: 12, fileID: 34 }],
      }),
    });
    const instances = new InstanceService(),
      tasks = new TaskService();
    const packs = new PackService(
      new InstallService(
        instances,
        tasks,
        new NetworkService(),
        join(root, "instances"),
      ),
      {} as any,
      undefined,
      async () => undefined,
    );
    await expect(tasks.wait(packs.install(file, "CF"))).rejects.toThrow(
      '[{"projectID":12,"fileID":34}]',
    );
    expect(await instances.list()).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
it("skips unsupported/optional clients, verifies file hashes and supports retry after cancellation", async () => {
  const root = await mkdtemp(join(tmpdir(), "pack-download-"));
  try {
    const network = new NetworkService({
        fetch: vi.fn(async () => new Response("mod-bytes")) as any,
      }),
      instances = new InstanceService(),
      tasks = new TaskService(),
      install = new InstallService(
        instances,
        tasks,
        network,
        join(root, "instances"),
      );
    vi.spyOn(install, "installInto").mockImplementation(async (_r, _v, c) => {
      c.signal.throwIfAborted();
      return {} as any;
    });
    const packs = new PackService(install, {} as any),
      file = join(root, "test.mrpack");
    const hash = (await import("node:crypto"))
      .createHash("sha1")
      .update("mod-bytes")
      .digest("hex");
    const spec = (path: string, client: string) => ({
      path,
      downloads: ["https://example.org/mod.jar"],
      hashes: { sha1: hash },
      fileSize: 9,
      env: { client },
    });
    await fixture(file, {
      "modrinth.index.json": JSON.stringify({
        formatVersion: 1,
        game: "minecraft",
        name: "Demo",
        versionId: "1",
        dependencies: { minecraft: "1.20.1" },
        files: [
          spec("mods/yes.jar", "required"),
          spec("mods/server.jar", "unsupported"),
          spec("mods/optional.jar", "optional"),
        ],
      }),
    });
    const cancelled = packs.install(file, "Cancelled");
    await tasks.cancel(cancelled);
    expect(tasks.list().find((t) => t.id === cancelled)?.status).toBe(
      "cancelled",
    );
    expect(await instances.list()).toEqual([]);
    const item = await tasks.wait<any>(tasks.retry(cancelled));
    expect(await readdir(join(item.gameDir, "mods"))).toEqual(["yes.jar"]);
    expect(await readFile(join(item.gameDir, "mods/yes.jar"), "utf8")).toBe(
      "mod-bytes",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
it("rejects supplied case collisions before installing base and requires explicit ZIP target", async () => {
  const root = await mkdtemp(join(tmpdir(), "cf-safe-"));
  try {
    const file = join(root, "cf.zip");
    await fixture(file, {
      "manifest.json": JSON.stringify({
        manifestType: "minecraftModpack",
        manifestVersion: 1,
        name: "CF",
        minecraft: { version: "1.20.1", modLoaders: [] },
        files: [
          { projectID: 1, fileID: 1 },
          { projectID: 2, fileID: 2 },
        ],
      }),
    });
    await mkdir(join(root, "one"));
    await mkdir(join(root, "two"));
    const a = join(root, "one/a.jar"),
      b = join(root, "two/A.jar");
    await writeFile(a, "first");
    await writeFile(b, "second");
    const instances = new InstanceService(),
      tasks = new TaskService(),
      install = new InstallService(
        instances,
        tasks,
        new NetworkService(),
        join(root, "instances"),
      ),
      base = vi.spyOn(install, "installInto").mockResolvedValue({} as any),
      packs = new PackService(
        install,
        {} as any,
        undefined,
        async () => undefined,
      );
    const suppliedFiles = await Promise.all(
      [a, b].map(async (path, i) => ({
        projectID: i + 1,
        fileID: i + 1,
        path,
        sha1: await packs.hashSupplied(path),
      })),
    );
    await expect(
      tasks.wait(packs.install(file, "CF", { suppliedFiles })),
    ).rejects.toThrow(/碰撞/);
    expect(base).not.toHaveBeenCalled();
    expect(await instances.list()).toEqual([]);
    expect(await readFile(a, "utf8")).toBe("first");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
it("routes official CurseForge resourcepack metadata and rejects unsupported classes", async () => {
  const root = await mkdtemp(join(tmpdir(), "cf-api-"));
  try {
    const file = join(root, "cf.zip");
    await fixture(file, {
      "manifest.json": JSON.stringify({
        manifestType: "minecraftModpack",
        manifestVersion: 1,
        name: "CF",
        minecraft: { version: "1.20.1", modLoaders: [] },
        files: [{ projectID: 1, fileID: 2 }],
      }),
    });
    const hash = (await import("node:crypto"))
      .createHash("sha1")
      .update("pack")
      .digest("hex");
    let classId = 12;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) =>
          new Response(
            JSON.stringify({
              data: url.endsWith("/files/2")
                ? {
                    id: 2,
                    modId: 1,
                    fileName: "textures.zip",
                    fileLength: 4,
                    downloadUrl: "https://example.org/pack",
                    hashes: [{ algo: 1, value: hash }],
                  }
                : { id: 1, classId },
            }),
          ),
      ),
    );
    const instances = new InstanceService(),
      tasks = new TaskService(),
      install = new InstallService(
        instances,
        tasks,
        new NetworkService({
          fetch: vi.fn(async () => new Response("pack")) as any,
        }),
        join(root, "instances"),
      );
    vi.spyOn(install, "installInto").mockResolvedValue({} as any);
    const packs = new PackService(
      install,
      {} as any,
      undefined,
      async () => "key",
    );
    const item = await tasks.wait<any>(packs.install(file, "CF"));
    expect(
      await readFile(join(item.gameDir, "resourcepacks/textures.zip"), "utf8"),
    ).toBe("pack");
    classId = 999;
    await expect(tasks.wait(packs.install(file, "Bad"))).rejects.toThrow(
      /类型/,
    );
    expect(await instances.list()).toHaveLength(1);
  } finally {
    vi.unstubAllGlobals();
    await rm(root, { recursive: true, force: true });
  }
});
it("completes supplied resourcepack mapping and rejects ambiguous ZIP, nonregular and oversized sources", async () => {
  const root = await mkdtemp(join(tmpdir(), "cf-local-"));
  try {
    const file = join(root, "cf.zip");
    await fixture(file, {
      "manifest.json": JSON.stringify({
        manifestType: "minecraftModpack",
        manifestVersion: 1,
        name: "CF",
        minecraft: { version: "1.20.1", modLoaders: [] },
        files: [{ projectID: 1, fileID: 2 }],
      }),
    });
    const source = join(root, "texture.zip");
    await writeFile(source, "texture");
    const instances = new InstanceService(),
      tasks = new TaskService(),
      install = new InstallService(
        instances,
        tasks,
        new NetworkService(),
        join(root, "instances"),
      );
    vi.spyOn(install, "installInto").mockResolvedValue({} as any);
    const packs = new PackService(
        install,
        {} as any,
        undefined,
        async () => undefined,
      ),
      sha = await packs.hashSupplied(source);
    const supplied = { projectID: 1, fileID: 2, path: source, sha1: sha };
    await expect(
      tasks.wait(
        packs.install(file, "Ambiguous", { suppliedFiles: [supplied] }),
      ),
    ).rejects.toThrow(/类型/);
    const item = await tasks.wait<any>(
      packs.install(file, "Ready", {
        suppliedFiles: [{ ...supplied, target: "resourcepacks" }],
      }),
    );
    expect(
      await readFile(join(item.gameDir, "resourcepacks/texture.zip"), "utf8"),
    ).toBe("texture");
    await expect(
      tasks.wait(
        packs.install(file, "Directory", {
          suppliedFiles: [{ ...supplied, path: root, target: "mods" }],
        }),
      ),
    ).rejects.toThrow(/补齐文件/);
    const fs = await import("node:fs/promises");
    const oversized = join(root, "large.jar");
    const handle = await fs.open(oversized, "w");
    await handle.truncate(2 * 1024 * 1024 * 1024 + 1);
    await handle.close();
    await expect(
      tasks.wait(
        packs.install(file, "Large", {
          suppliedFiles: [{ ...supplied, path: oversized }],
        }),
      ),
    ).rejects.toThrow(/补齐文件/);
    await expect(
      tasks.wait(
        packs.install(file, "HashBad", {
          suppliedFiles: [
            { ...supplied, target: "resourcepacks", sha1: "0".repeat(40) },
          ],
        }),
      ),
    ).rejects.toThrow(/SHA1/);
    expect(await instances.list()).toHaveLength(1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
