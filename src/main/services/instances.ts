import { validateLaunchSettings } from "../../shared/launch-settings";
import {
  readdir,
  readFile,
  writeFile,
  mkdir,
  rename,
  stat,
} from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { Version, type ResolvedVersion } from "@xmcl/core";
import type { Instance } from "../../shared/types";
export class InstanceService {
  private items: Instance[] = [];
  private saving: Promise<void> = Promise.resolve();
  private loading?: Promise<void>;
  private registering: Promise<void> = Promise.resolve();
  constructor(
    private file?: string,
    private defaults?: () => Promise<
      Pick<Instance, "memoryMb" | "javaArgs" | "javaPath">
    >,
  ) {}
  async list(): Promise<Instance[]> {
    // All concurrent readers/mutations must await the same initial snapshot.
    this.loading ??= this.load();
    await this.loading;
    return structuredClone(this.items);
  }
  private async load(): Promise<void> {
    if (!this.file) return;
    try {
      this.items = JSON.parse(await readFile(this.file, "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  private save(): Promise<void> {
    const operation = this.saving.then(async () => {
      if (!this.file) return;
      await mkdir(dirname(this.file), { recursive: true });
      const temporary = this.file + ".tmp";
      await writeFile(temporary, JSON.stringify(this.items, null, 2));
      await rename(temporary, this.file);
    });
    this.saving = operation.catch(() => {});
    return operation;
  }
  /** Resolve new-game defaults before loader processors run; explicit Java wins. */
  async applyNewDefaults(item: Instance): Promise<Instance> {
    if (!this.defaults) return item;
    const defaults = await this.defaults();
    return {
      ...item,
      ...defaults,
      javaPath: item.javaPath ?? defaults.javaPath,
    };
  }
  private async importedGameDirectory(
    root: string,
    versionId: string,
  ): Promise<string> {
    const version = join(root, "versions", versionId);
    // Compatibility reference: PCL 2.12.7.3 ModMinecraft.PathIndie and
    // Settings.vb (PCL/Setup.ini). Independently implemented read-only mapping.
    try {
      const ini = await readFile(join(version, "PCL", "Setup.ini"), "utf8");
      const modern = /^VersionArgumentIndieV2\s*[:=]\s*(true|false)\s*$/im.exec(
        ini,
      );
      if (modern) return modern[1].toLowerCase() === "true" ? version : root;
      const legacy = /^VersionArgumentIndie\s*[:=]\s*([12])\s*$/im.exec(ini);
      if (legacy) return legacy[1] === "1" ? version : root;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    for (const candidate of [
      join(root, "versions", versionId),
      join(root, "game"),
    ]) {
      for (const folder of [
        "saves",
        "mods",
        "config",
        "resourcepacks",
        "shaderpacks",
        "defaultconfigs",
        "kubejs",
        "scripts",
      ]) {
        try {
          if ((await readdir(join(candidate, folder))).length) return candidate;
        } catch (error) {
          if (
            (error as NodeJS.ErrnoException).code !== "ENOENT" &&
            (error as NodeJS.ErrnoException).code !== "ENOTDIR"
          )
            throw error;
        }
      }
      if (candidate === join(root, "game")) {
        try {
          if ((await stat(candidate)).isDirectory()) return candidate;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
      }
    }
    return root;
  }
  async mapGameDirectory(id: string, path: string): Promise<Instance> {
    const gameDir = resolve(path);
    if (!(await stat(gameDir)).isDirectory())
      throw new Error("请选择现有游戏数据目录");
    await this.get(id);
    const item = this.items.find((x) => x.id === id)!;
    const previous = item.gameDir;
    item.gameDir = gameDir;
    try {
      await this.save();
    } catch (error) {
      item.gameDir = previous;
      throw error;
    }
    return structuredClone(item);
  }
  async importDirectory(path: string): Promise<Instance[]> {
    const root = resolve(path);
    const entries = await readdir(join(root, "versions"), {
      withFileTypes: true,
    });
    await this.list();
    const imported: Instance[] = [];
    for (const entry of entries.filter((e) => e.isDirectory())) {
      const versionId = entry.name;
      const id = createHash("sha256")
        .update(root + "\0" + versionId)
        .digest("hex")
        .slice(0, 24);
      let item = this.items.find((i) => i.id === id);
      if (!item) {
        item = {
          id,
          name: versionId,
          versionId,
          resourceDir: root,
          gameDir: await this.importedGameDirectory(root, versionId),
          minecraft: versionId,
          memoryMb: 2048,
          javaArgs: [],
          status: "ready",
        };
        this.items.push(item);
      }
      try {
        const version = await Version.parse(root, versionId);
        item.minecraft = version.minecraftVersion;
        item.status = "ready";
        delete item.error;
        delete item.loader;
        const library = version.libraries.find((l) =>
          /fabric-loader|quilt-loader|neoforge|minecraftforge/.test(l.name),
        );
        if (library) {
          const kind = library.name.includes("fabric")
            ? "fabric"
            : library.name.includes("quilt")
              ? "quilt"
              : library.name.includes("neoforge")
                ? "neoforge"
                : "forge";
          item.loader = { kind, version: library.version };
        }
      } catch (error) {
        item.status = "invalid";
        item.error = error instanceof Error ? error.message : String(error);
      }
      imported.push(structuredClone(item));
    }
    await this.save();
    return imported;
  }
  async get(id: string) {
    const item = (await this.list()).find((x) => x.id === id);
    if (!item) throw new Error("实例不存在");
    return item;
  }
  /** Atomically publish a fully installed instance, or compare-and-swap an existing one. */
  async register(
    item: Instance,
    expected?: Instance,
    signal?: AbortSignal,
  ): Promise<Instance> {
    const operation = this.registering.then(async () => {
      await this.list();
      signal?.throwIfAborted();
      const index = this.items.findIndex((x) => x.id === item.id);
      if (expected) {
        if (
          index < 0 ||
          JSON.stringify(this.items[index]) !== JSON.stringify(expected)
        )
          throw new Error("实例已被修改，请重新安装加载器");
      } else if (index >= 0 || this.items.some((x) => x.name === item.name)) {
        throw new Error("实例已经存在");
      }
      if (index < 0 && this.defaults) item = await this.applyNewDefaults(item);
      signal?.throwIfAborted();
      const previous = index >= 0 ? this.items[index] : undefined;
      if (index >= 0) this.items[index] = structuredClone(item);
      else this.items.push(structuredClone(item));
      try {
        await this.save();
      } catch (error) {
        if (previous) this.items[index] = previous;
        else this.items = this.items.filter((x) => x.id !== item.id);
        throw error;
      }
      return structuredClone(item);
    });
    this.registering = operation.then(
      () => {},
      () => {},
    );
    return operation;
  }
  async resolve(id: string): Promise<ResolvedVersion> {
    const item = await this.get(id);
    return Version.parse(item.resourceDir, item.versionId);
  }
  async patchLaunch(id: string, launch: unknown): Promise<Instance> {
    const valid = validateLaunchSettings(launch);
    await this.get(id);
    const item = this.items.find(x => x.id === id)!;
    const previous = item.launch; item.launch = valid;
    try { await this.save(); } catch(error) { item.launch = previous; throw error; }
    return structuredClone(item);
  }
  async patch(
    id: string,
    patch: Pick<Instance, "memoryMb" | "javaArgs" | "javaPath">,
  ) {
    await this.get(id);
    const item = this.items.find((x) => x.id === id)!;
    Object.assign(item, patch);
    await this.save();
    return structuredClone(item);
  }
}
