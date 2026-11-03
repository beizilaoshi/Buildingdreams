import { afterEach, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
  symlink,
  mkdir,
  rename,
} from "node:fs/promises";
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, rename: vi.fn(actual.rename) };
});
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { ModrinthService } from "../src/main/services/modrinth";
import { ModService } from "../src/main/services/mods";
import { NetworkService } from "../src/main/services/network";
import { InstanceService } from "../src/main/services/instances";
import { TaskService } from "../src/main/services/tasks";
import type { ContentVersion } from "../src/shared/content";
import { CommandRouter } from "../src/main/ipc";
import { registerModCommands } from "../src/main/mod-router";
const roots: string[] = [],
  servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    await new Promise<void>((r) => s.close(() => r()));
  }
  for (const p of roots.splice(0))
    await rm(p, { recursive: true, force: true });
});
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "mods-"));
  roots.push(root);
  const bytes = Buffer.from("fixture jar");
  const versions: Record<string, ContentVersion> = {};
  const requests: string[] = [];
  let base = "";
  let corrupt = false;
  let onDownload: (() => void) | undefined;
  let downloadGate: Promise<void> | undefined;
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, base);
    requests.push(req.url!);
    if (url.pathname === "/jar") {
      onDownload?.();
      await downloadGate;
      return void res.end(corrupt ? Buffer.alloc(bytes.length) : bytes);
    }
    if (url.pathname === "/search")
      return void res.end(
        JSON.stringify({ hits: [], offset: 0, limit: 20, total_hits: 0 }),
      );
    if (url.pathname.startsWith("/version/"))
      return void res.end(
        JSON.stringify(versions[url.pathname.split("/").pop()!]),
      );
    const project = url.pathname.split("/")[2];
    res.end(
      JSON.stringify(
        Object.values(versions).filter((v) => v.project_id === project),
      ),
    );
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const network = new NetworkService({ allowHttpLocalhost: true }),
    tasks = new TaskService(),
    instances = new InstanceService();
  await instances.register({
    id: "i",
    name: "i",
    versionId: "1.21",
    gameDir: root,
    resourceDir: root,
    minecraft: "1.21",
    loader: { kind: "fabric", version: "1" },
    memoryMb: 2048,
    javaArgs: [],
    status: "ready",
  });
  const api = new ModrinthService(network, base),
    mods = new ModService(instances, tasks, network, api);
  const version = (
    id: string,
    project = id,
    deps: ContentVersion["dependencies"] = [],
  ) =>
    (versions[id] = {
      id,
      project_id: project,
      name: id,
      version_number: id,
      date_published: id === "new" ? "2026-01-01" : "2025-01-01",
      game_versions: ["1.21"],
      loaders: ["fabric"],
      dependencies: deps,
      files: [
        {
          url: base + "/jar",
          filename: id + ".jar",
          size: bytes.length,
          primary: true,
          hashes: { sha1: createHash("sha1").update(bytes).digest("hex") },
        },
      ],
    });
  return {
    root,
    network,
    tasks,
    instances,
    api,
    mods,
    version,
    requests,
    bytes,
    gate: () => {
      let release!: () => void, started!: () => void;
      const downloading = new Promise<void>((r) => {
        started = r;
      });
      downloadGate = new Promise<void>((r) => {
        release = r;
      });
      onDownload = started;
      return { downloading, release };
    },
    corrupt: () => {
      corrupt = true;
    },
  };
}
it("sends Modrinth game/loader/type facets and version filters", async () => {
  const f = await fixture();
  f.version("a");
  await f.api.search("hello", {
    projectType: "modpack",
    minecraft: "1.21",
    loader: "fabric",
  });
  const q = new URL(f.requests[0], "http://a").searchParams;
  expect(JSON.parse(q.get("facets")!)).toEqual([
    ["project_type:modpack"],
    ["versions:1.21"],
    ["categories:fabric"],
  ]);
  await f.api.versions("a", { minecraft: "1.21", loader: "fabric" });
  expect(f.requests[1]).toContain("game_versions=%5B%221.21%22%5D");
});

for (const change of ["add", "edit", "remove"] as const) {
  it(`preserves an external ${change} during a gated Mod download and rejects publication`, async () => {
    const f = await fixture();
    f.version("old", "project");
    await f.tasks.wait(f.mods.install("i", "old"));
    const original = join(f.root, "mods", "external.jar");
    await writeFile(original, "original");
    const provenance = await readFile(
      join(f.root, "mods", ".zhumeng-mods.json"),
    );
    f.version("new", "project");
    const gate = f.gate();
    const pending = f.tasks.wait(f.mods.update("i", "new"));
    await gate.downloading;
    if (change === "add")
      await writeFile(join(f.root, "mods", "added.jar"), "added");
    if (change === "edit") await writeFile(original, "edited");
    if (change === "remove") await rm(original);
    gate.release();
    await expect(pending).rejects.toThrow(/外部|变化|冲突/);
    expect(await readFile(join(f.root, "mods", "old.jar"))).toEqual(f.bytes);
    expect(await readFile(join(f.root, "mods", ".zhumeng-mods.json"))).toEqual(
      provenance,
    );
    if (change === "add")
      expect(await readFile(join(f.root, "mods", "added.jar"), "utf8")).toBe(
        "added",
      );
    if (change === "edit")
      expect(await readFile(original, "utf8")).toBe("edited");
    if (change === "remove")
      await expect(readFile(original)).rejects.toMatchObject({
        code: "ENOENT",
      });
  });
}

it("rechecks the claimed old directory and restores external changes after the rename", async () => {
  const f = await fixture();
  f.version("old", "project");
  await f.tasks.wait(f.mods.install("i", "old"));
  const provenance = await readFile(join(f.root, "mods/.zhumeng-mods.json"));
  const actual =
    await vi.importActual<typeof import("node:fs/promises")>(
      "node:fs/promises",
    );
  vi.mocked(rename).mockImplementation(async (from, to) => {
    await actual.rename(from, to);
    if (from === join(f.root, "mods"))
      await writeFile(join(String(to), "external.jar"), "external after claim");
  });
  try {
    f.version("new", "project");
    await expect(f.tasks.wait(f.mods.update("i", "new"))).rejects.toThrow(
      /外部变化/,
    );
    expect(await readFile(join(f.root, "mods/external.jar"), "utf8")).toBe(
      "external after claim",
    );
    expect(await readFile(join(f.root, "mods/old.jar"))).toEqual(f.bytes);
    expect(await readFile(join(f.root, "mods/.zhumeng-mods.json"))).toEqual(
      provenance,
    );
  } finally {
    vi.mocked(rename).mockImplementation(actual.rename);
  }
});

it("rejects an external directory removal between checking and claiming without resurrecting deleted Mods", async () => {
  const f = await fixture();
  f.version("old", "project");
  await f.tasks.wait(f.mods.install("i", "old"));
  const actual =
    await vi.importActual<typeof import("node:fs/promises")>(
      "node:fs/promises",
    );
  vi.mocked(rename).mockImplementation(async (from, to) => {
    if (from === join(f.root, "mods"))
      await actual.rm(from, { recursive: true });
    await actual.rename(from, to);
  });
  try {
    f.version("new", "project");
    await expect(f.tasks.wait(f.mods.update("i", "new"))).rejects.toThrow(
      /外部变化/,
    );
    await expect(readdir(join(f.root, "mods"))).rejects.toMatchObject({
      code: "ENOENT",
    });
  } finally {
    vi.mocked(rename).mockImplementation(actual.rename);
  }
});

it("retains the changed backup and a concurrently recreated directory when conflict restoration is blocked", async () => {
  const f = await fixture();
  f.version("old", "project");
  await f.tasks.wait(f.mods.install("i", "old"));
  const provenance = await readFile(join(f.root, "mods/.zhumeng-mods.json"));
  const actual =
    await vi.importActual<typeof import("node:fs/promises")>(
      "node:fs/promises",
    );
  vi.mocked(rename).mockImplementation(async (from, to) => {
    await actual.rename(from, to);
    if (from === join(f.root, "mods")) {
      await writeFile(join(String(to), "external.jar"), "changed backup");
      await mkdir(from);
      await writeFile(
        join(String(from), "concurrent.jar"),
        "concurrent target",
      );
    }
  });
  try {
    f.version("new", "project");
    await expect(f.tasks.wait(f.mods.update("i", "new"))).rejects.toThrow(
      /保留在/,
    );
    expect(await readFile(join(f.root, "mods/concurrent.jar"), "utf8")).toBe(
      "concurrent target",
    );
    const [backup] = (await readdir(f.root)).filter((name) =>
      name.startsWith(".mods-backup-"),
    );
    expect(await readFile(join(f.root, backup, "external.jar"), "utf8")).toBe(
      "changed backup",
    );
    expect(await readFile(join(f.root, backup, ".zhumeng-mods.json"))).toEqual(
      provenance,
    );
  } finally {
    vi.mocked(rename).mockImplementation(actual.rename);
  }
});
it("installs diamond required dependencies only once and persists provenance", async () => {
  const f = await fixture();
  f.version("d");
  f.version("b", "b", [{ project_id: "d", dependency_type: "required" }]);
  f.version("c", "c", [{ version_id: "d", dependency_type: "required" }]);
  f.version("a", "a", [
    { project_id: "b", dependency_type: "required" },
    { project_id: "c", dependency_type: "required" },
  ]);
  await f.tasks.wait(f.mods.install("i", "a"));
  expect((await f.mods.list("i")).map((m) => m.versionId).sort()).toEqual([
    "a",
    "b",
    "c",
    "d",
  ]);
  expect(f.requests.filter((r) => r === "/jar")).toHaveLength(4);
});
it("rejects cycles, incompatible versions and traversal without touching existing mods", async () => {
  const f = await fixture();
  f.version("old");
  await f.tasks.wait(f.mods.install("i", "old"));
  f.version("a", "a", [{ project_id: "b", dependency_type: "required" }]);
  f.version("b", "b", [{ project_id: "a", dependency_type: "required" }]);
  await expect(f.tasks.wait(f.mods.install("i", "a"))).rejects.toThrow(
    "依赖环",
  );
  f.version("bad").loaders = ["forge"];
  await expect(f.tasks.wait(f.mods.install("i", "bad"))).rejects.toThrow(
    "不兼容",
  );
  f.version("escape").files[0].filename = "../escape.jar";
  await expect(f.tasks.wait(f.mods.install("i", "escape"))).rejects.toThrow(
    "文件名",
  );
  expect((await f.mods.list("i")).map((m) => m.fileName)).toEqual(["old.jar"]);
});
it("updates atomically, preserves disabled state, and never leaves old and new jars", async () => {
  const f = await fixture();
  f.version("old", "p");
  await f.tasks.wait(f.mods.install("i", "old"));
  await f.mods.toggle("i", "old.jar", false);
  f.version("new", "p");
  expect((await f.mods.checkUpdates("i"))[0].version.id).toBe("new");
  f.corrupt();
  await expect(f.tasks.wait(f.mods.update("i", "new"))).rejects.toThrow("校验");
  expect((await f.mods.list("i")).map((m) => m.fileName)).toEqual([
    "old.jar.disabled",
  ]);
  expect(await readdir(f.root)).toEqual(["mods"]);
});
it("successful update replaces original jar and keeps metadata", async () => {
  const f = await fixture();
  f.version("old", "p");
  await f.tasks.wait(f.mods.install("i", "old"));
  await f.mods.toggle("i", "old.jar", false);
  f.version("new", "p");
  await f.tasks.wait(f.mods.update("i", "new"));
  const mods = await f.mods.list("i");
  expect(mods).toHaveLength(1);
  expect(mods[0]).toMatchObject({
    fileName: "new.jar.disabled",
    versionId: "new",
    enabled: false,
  });
});
it("imports, toggles and removes only contained local jars", async () => {
  const f = await fixture();
  const local = join(f.root, "local.jar");
  await writeFile(local, f.bytes);
  await f.mods.importJar("i", local);
  await f.mods.toggle("i", "local.jar", false);
  expect(await readFile(local)).toEqual(f.bytes);
  await expect(f.mods.remove("i", "../local.jar")).rejects.toThrow();
  await f.mods.remove("i", "local.jar.disabled");
  expect(await f.mods.list("i")).toEqual([]);
  expect(await readFile(local)).toEqual(f.bytes);
});
it("rejects strict malformed IPC inputs and duplicate registrations", async () => {
  const f = await fixture(),
    router = new CommandRouter();
  registerModCommands(router, f);
  await expect(
    router.invoke("mods.toggle", {
      instanceId: "i",
      fileName: "x.jar",
      enabled: "yes",
    }),
  ).rejects.toThrow();
  await expect(
    router.invoke("content.search", {
      query: "x",
      filter: { loader: "anything" },
    }),
  ).rejects.toThrow();
  await expect(
    router.invoke("mods.install", {
      instanceId: "i",
      versionId: "a",
      extra: true,
    }),
  ).rejects.toThrow();
  expect(() => registerModCommands(router, f)).toThrow("重复");
});
it("serializes concurrent installs and local mutations per instance", async () => {
  const f = await fixture();
  f.version("a");
  f.version("b");
  await Promise.all([
    f.tasks.wait(f.mods.install("i", "a")),
    f.tasks.wait(f.mods.install("i", "b")),
  ]);
  await Promise.all([
    f.mods.toggle("i", "a.jar", false),
    f.mods.remove("i", "b.jar"),
  ]);
  expect((await f.mods.list("i")).map((m) => m.fileName)).toEqual([
    "a.jar.disabled",
  ]);
});
it("rejects conflicts declared by already installed mods and pinned dependency replacement", async () => {
  const f = await fixture();
  f.version("a", "a", [{ project_id: "b", dependency_type: "incompatible" }]);
  await f.tasks.wait(f.mods.install("i", "a"));
  f.version("b");
  await expect(f.tasks.wait(f.mods.install("i", "b"))).rejects.toThrow("冲突");
  expect(await f.mods.list("i")).toHaveLength(1);
});
it("rejects mods junctions before copying or writing", async () => {
  const f = await fixture();
  const outside = join(f.root, "outside");
  await mkdir(outside);
  await symlink(outside, join(f.root, "mods"), "junction");
  f.version("a");
  await expect(f.tasks.wait(f.mods.install("i", "a"))).rejects.toThrow(
    "符号链接",
  );
  expect(await readdir(outside)).toEqual([]);
});
it("rejects incompatible pinned dependency versions", async () => {
  const f = await fixture();
  f.version("d1", "d");
  f.version("d2", "d");
  f.version("a", "a", [
    { version_id: "d1", dependency_type: "required" },
    { version_id: "d2", dependency_type: "required" },
  ]);
  await expect(f.tasks.wait(f.mods.install("i", "a"))).rejects.toThrow(
    "版本冲突",
  );
  expect(await f.mods.list("i")).toEqual([]);
});
it("rejects Windows case aliases before downloads and preserves managed bytes and provenance", async () => {
  const f = await fixture();
  f.version("Example");
  await f.tasks.wait(f.mods.install("i", "Example"));
  const path = join(f.root, "mods", "Example.jar"),
    metadata = join(f.root, "mods", ".zhumeng-mods.json");
  const original = await readFile(path),
    sources = await readFile(metadata);
  f.version("example");
  const downloads = f.requests.filter((r) => r === "/jar").length;
  await expect(f.tasks.wait(f.mods.install("i", "example"))).rejects.toThrow(
    "文件名冲突",
  );
  expect(f.requests.filter((r) => r === "/jar")).toHaveLength(downloads);
  expect(await readFile(path)).toEqual(original);
  expect(await readFile(metadata)).toEqual(sources);
});
it("rejects case-only local imports without overwriting imported or managed files", async () => {
  const f = await fixture();
  f.version("Example");
  await f.tasks.wait(f.mods.install("i", "Example"));
  const original = await readFile(join(f.root, "mods", "Example.jar")),
    sources = await readFile(join(f.root, "mods", ".zhumeng-mods.json"));
  const incoming = join(f.root, "example.jar");
  await writeFile(incoming, "different local bytes");
  await expect(f.mods.importJar("i", incoming)).rejects.toThrow("已存在");
  expect(await readFile(join(f.root, "mods", "Example.jar"))).toEqual(original);
  expect(await readFile(join(f.root, "mods", ".zhumeng-mods.json"))).toEqual(
    sources,
  );
});
it("rejects an enabled root requiring a disabled dependency and preserves existing state", async () => {
  const f = await fixture();
  f.version("d");
  await f.tasks.wait(f.mods.install("i", "d"));
  await f.mods.toggle("i", "d.jar", false);
  const sources = await readFile(join(f.root, "mods", ".zhumeng-mods.json"));
  f.version("a", "a", [{ project_id: "d", dependency_type: "required" }]);
  await expect(f.tasks.wait(f.mods.install("i", "a"))).rejects.toThrow(
    "必需依赖已禁用",
  );
  expect((await f.mods.list("i")).map((m) => m.fileName)).toEqual([
    "d.jar.disabled",
  ]);
  expect(await readFile(join(f.root, "mods", ".zhumeng-mods.json"))).toEqual(
    sources,
  );
});
it("retains physical spelling and provenance on a same-project case-only update", async () => {
  const f = await fixture();
  f.version("old", "project").files[0].filename = "Example.jar";
  await f.tasks.wait(f.mods.install("i", "old"));
  f.version("new", "project").files[0].filename = "example.jar";
  await f.tasks.wait(f.mods.update("i", "new"));
  expect(await f.mods.list("i")).toMatchObject([
    { fileName: "Example.jar", versionId: "new", projectId: "project" },
  ]);
  expect(
    (await readdir(join(f.root, "mods"))).filter((n) => /\.jar$/i.test(n)),
  ).toEqual(["Example.jar"]);
});
it("protects an unmanaged imported case alias from downloads and subsequent imports", async () => {
  const f = await fixture();
  const initial = join(f.root, "Example.jar");
  await writeFile(initial, "original imported bytes");
  await f.mods.importJar("i", initial);
  const sources = await readFile(join(f.root, "mods", ".zhumeng-mods.json"));
  f.version("example");
  await expect(f.tasks.wait(f.mods.install("i", "example"))).rejects.toThrow(
    "文件名冲突",
  );
  expect(f.requests.filter((r) => r === "/jar")).toHaveLength(0);
  const incoming = join(f.root, "example.jar");
  await writeFile(incoming, "replacement");
  await expect(f.mods.importJar("i", incoming)).rejects.toThrow("已存在");
  expect((await readFile(join(f.root, "mods", "Example.jar"))).toString()).toBe(
    "original imported bytes",
  );
  expect(await readFile(join(f.root, "mods", ".zhumeng-mods.json"))).toEqual(
    sources,
  );
});
