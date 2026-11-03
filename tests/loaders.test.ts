import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  readdir,
  rm,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { task, type Task } from "@xmcl/task";
import * as xmcl from "@xmcl/installer";
import {
  LoaderService,
  XmclLoaderAdapter,
  runInstallerTask,
} from "../src/main/services/loaders";
import { InstallService } from "../src/main/services/install";
import { InstanceService } from "../src/main/services/instances";
import { JavaService } from "../src/main/services/java";
import { NetworkService } from "../src/main/services/network";
import { TaskService } from "../src/main/services/tasks";
import { CommandRouter } from "../src/main/ipc";
import { registerGameCommands } from "../src/main/game-router";
import type { LoaderKind } from "../src/shared/types";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((p) => rm(p, { recursive: true, force: true })),
  );
});
async function fixture(failProcessor = false) {
  const root = await mkdtemp(join(tmpdir(), "zhumeng-loader-"));
  roots.push(root);
  const source = join(root, "original"),
    store = join(root, "installed");
  await mkdir(join(source, "versions/1.21.1"), { recursive: true });
  await writeFile(
    join(source, "versions/1.21.1/1.21.1.json"),
    JSON.stringify({
      id: "1.21.1",
      type: "release",
      mainClass: "Main",
      minecraftArguments: "",
      libraries: [],
      javaVersion: { component: "java-runtime-delta", majorVersion: 21 },
    }),
  );
  const bytes = Buffer.from("verified artifact"),
    sha1 = createHash("sha1").update(bytes).digest("hex");
  const fetched: string[] = [];
  const network = new NetworkService({
    fetch: vi.fn(async (input) => {
      const url = String(input);
      fetched.push(url);
      if (url.endsWith(".sha1")) return new Response(sha1);
      if (url.endsWith(".jar")) return new Response(bytes);
      if (url.includes("maven-metadata.xml"))
        return new Response(
          "<metadata><version>1.20.1-47.1.1</version><version>1.21.1-52.0.1</version><version>21.1.10</version><version>21.0.1</version></metadata>",
        );
      if (url.includes("profile/json"))
        return Response.json({
          inheritsFrom: "1.21.1",
          mainClass: "LoaderMain",
          libraries: [
            { name: "fixture:loader:1", url: "https://fixture.test/" },
          ],
          arguments: { game: [], jvm: [] },
        });
      return Response.json([{ loader: { version: "1.0", stable: true } }]);
    }) as typeof fetch,
  });
  const java = new JavaService();
  vi.spyOn(java, "detect").mockResolvedValue([
    { path: "detected-java", version: "21", major: 21, arch: "amd64" },
  ]);
  const forge = vi.fn((...args: Parameters<typeof xmcl.installForgeTask>) =>
    task("fixtureForgeProcessor", async () => {
      if (failProcessor) throw new Error("Forge processor exited with code 1");
      const [, , options] = args;
      const id = options!.versionId!;
      await mkdir(join(String(args[1]), "versions", id), { recursive: true });
      await writeFile(
        join(String(args[1]), "versions", id, id + ".json"),
        JSON.stringify({
          id,
          inheritsFrom: "1.21.1",
          mainClass: "ForgeMain",
          libraries: [
            { name: "fixture:loader:1", url: "https://fixture.test/" },
          ],
        }),
      );
      return id;
    }),
  );
  const neo = vi.fn(
    (
      project: "forge" | "neoforge",
      version: string,
      path: Parameters<typeof xmcl.installNeoForgedTask>[2],
      opts: xmcl.InstallForgeOptions,
    ) => forge({ mcversion: "1.21.1", version }, path, opts),
  );
  const api = { ...xmcl, installForgeTask: forge, installNeoForgedTask: neo };
  const instances = new InstanceService(),
    tasks = new TaskService();
  await instances.register({
    id: "original",
    name: "original",
    versionId: "1.21.1",
    minecraft: "1.21.1",
    resourceDir: source,
    gameDir: join(source, "game"),
    memoryMb: 2048,
    javaArgs: [],
    status: "ready",
  });
  const installer = new InstallService(instances, tasks, network, store);
  const adapter = new XmclLoaderAdapter(network, java, api);
  const loaders = new LoaderService(installer, adapter);
  return {
    root,
    source,
    store,
    fetched,
    forge,
    neo,
    adapter,
    loaders,
    instances,
    tasks,
  };
}
describe("loader adapters", () => {
  it.each<LoaderKind>(["fabric", "quilt", "forge", "neoforge"])(
    "installs %s and verifies dependencies before switching the instance",
    async (kind) => {
      const f = await fixture();
      const version = (await f.loaders.versions(kind, "1.21.1"))[0].version;
      const item = await f.tasks.wait<
        Awaited<ReturnType<InstanceService["get"]>>
      >(f.loaders.install("original", kind, version));
      expect(item.loader).toEqual({ kind, version });
      expect(item.resourceDir).not.toBe(f.source);
      expect(item.gameDir).toBe(join(f.source, "game"));
      expect(
        await readFile(
          join(item.resourceDir, "libraries/fixture/loader/1/loader-1.jar"),
          "utf8",
        ),
      ).toBe("verified artifact");
      expect((await f.instances.get("original")).versionId).toBe(
        item.versionId,
      );
      expect(await readdir(join(f.source, "versions"))).toEqual(["1.21.1"]);
      if (kind === "forge") {
        expect(f.neo).not.toHaveBeenCalled();
        expect(f.forge.mock.calls[0][0].version).toBe("52.0.1");
        expect(f.forge.mock.calls[0][2]?.java).toBe("detected-java");
        expect(f.forge.mock.calls[0][0].installer?.path).toMatch(/^https:/);
      } else if (kind === "neoforge")
        expect(f.neo.mock.calls[0].slice(0, 2)).toEqual([
          "neoforge",
          "21.1.10",
        ]);
      else {
        expect(f.forge).not.toHaveBeenCalled();
        expect(
          f.fetched.some(
            (url) =>
              url.includes(
                kind === "fabric"
                  ? "meta.fabricmc.net/v2/"
                  : "meta.quiltmc.org/v3/",
              ) && url.endsWith("profile/json"),
          ),
        ).toBe(true);
      }
    },
  );
  it("keeps the original instance and cleans staging after a Forge processor fails", async () => {
    const f = await fixture(true);
    const before = await f.instances.get("original");
    const id = f.loaders.install("original", "forge", "52.0.1");
    await expect(f.tasks.wait(id)).rejects.toThrow(/processor/);
    expect(await f.instances.get("original")).toEqual(before);
    expect(f.tasks.list()[0].status).toBe("failed");
    expect(await readdir(f.store)).toEqual([]);
  });
  it("forwards cancellation to the installer task and terminates active processors", async () => {
    const tasks = new TaskService();
    const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], {
      windowsHide: true,
    });
    await new Promise<void>((r, reject) => {
      child.once("spawn", r);
      child.once("error", reject);
    });
    let reject!: (e: Error) => void, started!: () => void;
    const start = new Promise<void>((r) => {
      started = r;
    });
    const cancel = vi.fn(async () => reject(new Error("cancelled")));
    const fake = {
      startAndWait: () => {
        started();
        return new Promise<string>((_r, j) => {
          reject = j;
        });
      },
      cancel,
    } as unknown as Task<string>;
    const id = tasks.start("processor", (context) =>
      runInstallerTask(fake, tmpdir(), context, new Set([child])),
    );
    await start;
    await tasks.cancel(id);
    expect(cancel).toHaveBeenCalledOnce();
    expect(child.exitCode !== null || child.signalCode !== null).toBe(true);
    expect(tasks.list()[0].status).toBe("cancelled");
  });
  it("uses strict IPC validators and exposes the shared task service", async () => {
    const f = await fixture(),
      router = new CommandRouter();
    const services = registerGameCommands(
      router,
      join(f.root, "registry.json"),
    );
    await expect(
      router.invoke("loaders.install", {
        kind: "bad",
        instanceId: "id",
        version: "1",
      }),
    ).rejects.toThrow(/加载器/);
    await expect(
      router.invoke("install.vanilla", { name: "test", version: "../escape" }),
    ).rejects.toThrow(/版本/);
    await expect(router.invoke("tasks.cancel", {})).rejects.toThrow();
    const id = services.tasks.start("composition", async () => ({
      instanceId: "result",
    }));
    expect(await services.tasks.wait(id)).toEqual({ instanceId: "result" });
    expect(await router.invoke("tasks.list", undefined)).toEqual(
      services.tasks.list(),
    );
  });
});
