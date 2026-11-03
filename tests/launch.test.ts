import { it, expect, vi } from "vitest";
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { JavaService } from "../src/main/services/java";
import { LaunchService } from "../src/main/services/launch";
import { InstanceService } from "../src/main/services/instances";
import { fixture } from "./minecraft-fixture";
import { mkdir, readFile } from "node:fs/promises";
import { ModService } from "../src/main/services/mods";
import { TaskService } from "../src/main/services/tasks";
import { launch as xmclLaunch, type LaunchOption } from "@xmcl/core";
it("rejects a non-Java executable", async () => {
  await expect(new JavaService().inspect(process.execPath)).rejects.toThrow();
});
async function setup() {
  const root = await fixture();
  await writeFile(
    join(root, "versions", "base", "base.jar"),
    "fake fixture jar",
  );
  const instances = new InstanceService();
  const [instance] = await instances.importDirectory(root);
  await instances.patch(instance.id, {
    memoryMb: 1024,
    javaArgs: ["-Dtest=a & echo injected"],
    javaPath: process.execPath,
  });
  const java = {
    inspect: async () => ({
      path: process.execPath,
      version: "17.0.1",
      major: 17,
      arch: "amd64",
    }),
  } as unknown as JavaService;
  return { root, instances, instance, java };
}
it("rejects Java and memory before launch runner", async () => {
  const { instances, instance, java } = await setup();
  const runner = vi.fn();
  const service = new LaunchService(
    instances,
    java,
    async () => ({ name: "Name", uuid: "uuid", accessToken: "secret" }),
    runner,
  );
  vi.spyOn(java, "inspect").mockResolvedValue({
    path: process.execPath,
    major: 8,
    version: "1.8",
    arch: "amd64",
  });
  await expect(service.launch(instance.id, "a")).rejects.toThrow("Java 17");
  expect(runner).not.toHaveBeenCalled();
  await instances.patch(instance.id, {
    memoryMb: 1048576,
    javaArgs: [],
    javaPath: process.execPath,
  });
  await expect(service.launch(instance.id, "a")).rejects.toThrow("内存");
  expect(runner).not.toHaveBeenCalled();
});
it("runs an actual child without shell and observes redacted logs and exit", async () => {
  const { root, instances, instance, java } = await setup();
  const script = join(root, "假 Java.cjs");
  await writeFile(
    script,
    "console.log(JSON.stringify(process.argv.slice(2)));console.log('very-secret-token');console.error('private-uuid');process.exitCode=7",
  );
  let captured: readonly string[] = [];
  const runner = (options: LaunchOption) =>
    xmclLaunch({
      ...options,
      spawn: (command, args, options) => {
        expect(options?.shell).toBe(false);
        expect(command).toBe(process.execPath);
        captured = args ?? [];
        return spawn(process.execPath, [script, ...captured], options ?? {});
      },
    });
  const service = new LaunchService(
    instances,
    java,
    async () => ({
      name: "中文 玩家",
      uuid: "private-uuid",
      accessToken: "very-secret-token",
    }),
    runner,
  );
  const ended = new Promise<void>((resolve) =>
    service.events.on("event", (e) => {
      if (e.type === "exit") resolve();
    }),
  );
  expect((await service.launch(instance.id, "a")).pid).toBeGreaterThan(0);
  await ended;
  expect(captured).toContain("-Dtest=a & echo injected");
  expect(captured).toContain("中文 玩家");
  expect(captured).toContain(instance.gameDir);
  const logs = service.logs(instance.id);
  expect(JSON.stringify(logs)).not.toContain("very-secret-token");
  expect(JSON.stringify(logs)).not.toContain("private-uuid");
  expect(logs.at(-1)?.code).toBe(7);
});
it("XMCL refuses missing version jar before spawn", async () => {
  const { instances, instance, java } = await setup();
  const { unlink } = await import("node:fs/promises");
  await unlink(join(instance.resourceDir, "versions", "base", "base.jar"));
  let called = false;
  const service = new LaunchService(
    instances,
    java,
    async () => ({ name: "Name", uuid: "uuid", accessToken: "secret" }),
    (options) =>
      xmclLaunch({
        ...options,
        spawn: () => {
          called = true;
          throw new Error("unexpected");
        },
      }),
  );
  await expect(service.launch(instance.id, "a")).rejects.toThrow();
  expect(called).toBe(false);
});

it("applies platform library rules and diagnoses required missing libraries", async () => {
  const { root, instances, instance, java } = await setup();
  const file = join(root, "versions", "base", "base.json");
  const { readFile } = await import("node:fs/promises");
  const metadata = JSON.parse(await readFile(file, "utf8"));
  metadata.libraries = [
    { name: "test:ignored:1", rules: [{ action: "disallow" }] },
    { name: "test:required:1" },
  ];
  await writeFile(file, JSON.stringify(metadata));
  const version = await instances.resolve(instance.id);
  expect(version.libraries.map((l) => l.name)).toEqual(["test:required:1"]);
  const runner = vi.fn();
  const service = new LaunchService(
    instances,
    java,
    async () => ({ name: "N", uuid: "u", accessToken: "t" }),
    runner,
  );
  await expect(service.launch(instance.id, "a")).rejects.toThrow(
    "required-1.jar",
  );
  expect(runner).not.toHaveBeenCalled();
});
it("validates game IPC payloads at runtime", async () => {
  const { CommandRouter } = await import("../src/main/ipc");
  const { registerGameCommands } = await import("../src/main/game-router");
  const router = new CommandRouter();
  registerGameCommands(router, "unused");
  for (const [command, payload] of [
    ["instances.list", {}],
    ["instances.import", 2],
    ["instances.patch", { id: "i", memoryMb: NaN, javaArgs: [] }],
    ["java.detect", {}],
    ["java.inspect", ""],
    ["launch.start", { instanceId: "i", accountId: "a", shell: true }],
    ["launch.logs", {}],
  ] as const)
    await expect(router.invoke(command, payload)).rejects.toThrow();
});

it.each(["", "versions/base", "game"])(
  "launches imported %s data and lists original Mods without moving user files",
  async (layout) => {
    const { java } = await setup();
    const root = await fixture(),
      gameDir = join(root, layout);
    for (const path of ["saves/World", "config", "mods"])
      await mkdir(join(gameDir, path), { recursive: true });
    await writeFile(join(gameDir, "saves/World/level.dat"), "save sentinel");
    await writeFile(join(gameDir, "config/user.txt"), "config sentinel");
    await writeFile(join(gameDir, "mods/local.jar"), "mod sentinel");
    await writeFile(join(root, "versions/base/base.jar"), "client");
    const instances = new InstanceService();
    const [instance] = await instances.importDirectory(root);
    await instances.patch(instance.id, {
      memoryMb: 1024,
      javaArgs: [],
      javaPath: process.execPath,
    });
    const mods = new ModService(
      instances,
      new TaskService(),
      {} as any,
      {} as any,
    );
    expect((await mods.list(instance.id)).map((m) => m.fileName)).toEqual([
      "local.jar",
    ]);
    let launchedPath = "";
    const service = new LaunchService(
      instances,
      java,
      async () => ({ name: "N", uuid: "u", accessToken: "t" }),
      async (options) => {
        launchedPath = String(options.gamePath);
        return spawn(process.execPath, ["-e", "process.exit(0)"], {
          windowsHide: true,
        });
      },
    );
    const exited = new Promise<void>((r) =>
      service.events.on("event", (event) => {
        if (event.type === "exit") r();
      }),
    );
    await service.launch(instance.id, "account");
    await exited;
    expect(launchedPath).toBe(gameDir);
    expect(await readFile(join(gameDir, "saves/World/level.dat"), "utf8")).toBe(
      "save sentinel",
    );
    expect(await readFile(join(gameDir, "config/user.txt"), "utf8")).toBe(
      "config sentinel",
    );
  },
);

it("auto-selects 64-bit Java after a 32-bit candidate when heap requires it", async () => {
  const { instances, instance } = await setup();
  await instances.patch(instance.id, {
    memoryMb: 2048,
    javaArgs: [],
    javaPath: undefined,
  });
  const java = {
    detect: async () => [
      { path: "java-x86", major: 17, version: "17", arch: "x86" },
      { path: process.execPath, major: 17, version: "17", arch: "amd64" },
    ],
  } as unknown as JavaService;
  let selected = "";
  const runner = async (options: LaunchOption) => {
    selected = options.javaPath;
    return spawn(process.execPath, ["-e", "process.exit(0)"], { shell: false });
  };
  const service = new LaunchService(
    instances,
    java,
    async () => ({ name: "N", uuid: "uuid", accessToken: "secret" }),
    runner,
    () => 8 * 1024 * 1048576,
  );
  await expect(service.launch(instance.id, "a")).resolves.toHaveProperty("pid");
  expect(selected).toBe(process.execPath);
});
it("uses global Java only when an instance has no explicit executable", async () => {
  const { instances, instance, java } = await setup();
  await instances.patch(instance.id, {
    memoryMb: 1024,
    javaArgs: [],
    javaPath: undefined,
  });
  const inspect = vi.spyOn(java, "inspect").mockResolvedValue({
    path: "global-java",
    major: 8,
    version: "8",
    arch: "amd64",
  });
  const service = new LaunchService(
    instances,
    java,
    async () => ({ name: "Name", uuid: "uuid", accessToken: "secret" }),
    vi.fn(),
    undefined,
    async () => "global-java",
  );
  await expect(service.launch(instance.id, "a")).rejects.toThrow("Java 17");
  expect(inspect).toHaveBeenLastCalledWith("global-java");
  await instances.patch(instance.id, {
    memoryMb: 1024,
    javaArgs: [],
    javaPath: "instance-java",
  });
  await expect(service.launch(instance.id, "a")).rejects.toThrow("Java 17");
  expect(inspect).toHaveBeenLastCalledWith("instance-java");
});
