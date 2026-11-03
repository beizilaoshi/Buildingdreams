import {
  sortMinecraftVersions,
  type MinecraftCatalog,
} from "../../shared/minecraft-versions";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, access } from "node:fs/promises";
import { join } from "node:path";
import { Version, type ResolvedVersion } from "@xmcl/core";
import type { Instance } from "../../shared/types";
import { InstanceService } from "./instances";
import { NetworkService, contained, type DownloadSpec } from "./network";
import { TaskService, type TaskContext } from "./tasks";

export function versionSegment(value: string): string {
  // Official historical versions include spaces and Unicode (e.g. 20w14∞).
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 160 ||
    /[\\/:*?"<>|\x00-\x1f]/.test(value) ||
    /[. ]$/.test(value) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value)
  )
    throw new Error("无效版本标识");
  return value;
}
export function instanceName(value: string): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 128 ||
    /[\x00-\x1f]/.test(value)
  )
    throw new Error("无效实例名称");
  return value.trim();
}
interface ManifestEntry {
  id: string;
  url: string;
  sha1?: string;
  type?: string;
  releaseTime?: string;
}
interface AssetIndex {
  objects: Record<string, { hash: string; size: number }>;
}
export class InstallService {
  constructor(
    readonly instances: InstanceService,
    readonly tasks: TaskService,
    readonly network: NetworkService,
    public root: string,
    private sources: {
      manifestUrl?: string;
      assetUrl?: (hash: string) => string;
    } = {},
  ) {}
  async versions(signal?: AbortSignal): Promise<ManifestEntry[]> {
    return (await this.catalog(signal)).versions;
  }
  async catalog(signal?: AbortSignal): Promise<MinecraftCatalog> {
    const manifest = await this.network.json<{
      versions: ManifestEntry[];
      latest?: { release?: string; snapshot?: string };
    }>(
      this.sources.manifestUrl ??
        "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json",
      signal,
    );
    if (
      !manifest ||
      !Array.isArray(manifest.versions) ||
      manifest.versions.length > 10000
    )
      throw new Error("无效 Minecraft 清单");
    const ids = new Set<string>();
    const versions = sortMinecraftVersions(
      manifest.versions.map((entry) => {
        if (!entry || typeof entry !== "object")
          throw new Error("无效 Minecraft 清单项");
        versionSegment(entry.id);
        if (ids.has(entry.id)) throw new Error("重复 Minecraft 版本");
        ids.add(entry.id);
        if (typeof entry.url !== "string") throw new Error("无效版本地址");
        this.network.validateUrl(entry.url);
        if (
          entry.type !== undefined &&
          ![
            "release",
            "snapshot",
            "old_alpha",
            "old_beta",
            "special",
            "pending",
          ].includes(entry.type)
        )
          throw new Error("无效版本类型");
        if (
          entry.releaseTime !== undefined &&
          (typeof entry.releaseTime !== "string" ||
            entry.releaseTime.length > 64 ||
            !Number.isFinite(Date.parse(entry.releaseTime)))
        )
          throw new Error("无效版本时间");
        if (
          entry.sha1 !== undefined &&
          (typeof entry.sha1 !== "string" ||
            !/^[a-f0-9]{40}$/i.test(entry.sha1))
        )
          throw new Error("无效版本校验和");
        return {
          id: entry.id,
          url: entry.url,
          type: entry.type,
          sha1: entry.sha1,
          releaseTime: entry.releaseTime,
        };
      }),
    );
    const latest: MinecraftCatalog["latest"] = {};
    if (manifest.latest !== undefined) {
      if (!manifest.latest || typeof manifest.latest !== "object")
        throw new Error("无效最新版本信息");
      for (const kind of ["release", "snapshot"] as const) {
        const id = manifest.latest[kind];
        if (id !== undefined) {
          if (typeof id !== "string" || !ids.has(id))
            throw new Error("最新版本不存在");
          latest[kind] = id;
        }
      }
    }
    return { latest, versions };
  }
  installVanilla(
    name: string,
    version: string,
    prepare?: (item: Instance, context: TaskContext) => Promise<void>,
  ): string {
    name = instanceName(name);
    versionSegment(version);
    return this.tasks.start(`安装 ${name} / ${version}`, async (context) => {
      if ((await this.instances.list()).some((x) => x.name === name))
        throw new Error("实例已经存在");
      const id = randomUUID(),
        resourceDir = contained(this.root, id);
      try {
        await this.installInto(resourceDir, version, context);
        context.signal.throwIfAborted();
        const item: Instance = await this.instances.applyNewDefaults({
          id,
          name,
          versionId: version,
          minecraft: version,
          resourceDir,
          gameDir: join(resourceDir, "game"),
          status: "ready",
          memoryMb: 2048,
          javaArgs: [],
        });
        await mkdir(item.gameDir, { recursive: true });
        if (prepare) await prepare(item, context);
        // No await between the final cancellation check and publication invocation.
        context.signal.throwIfAborted();
        return await this.instances.register(item, undefined, context.signal);
      } catch (error) {
        await rm(resourceDir, { recursive: true, force: true });
        throw error;
      }
    });
  }
  async installInto(
    root: string,
    id: string,
    context: TaskContext,
  ): Promise<ResolvedVersion> {
    versionSegment(id);
    const meta = (await this.versions(context.signal)).find((x) => x.id === id);
    if (!meta) throw new Error("Minecraft 版本不存在");
    const path = `versions/${id}/${id}.json`;
    await this.network.download(
      root,
      { url: meta.url, path, sha1: meta.sha1 },
      context,
    );
    const raw = JSON.parse(await readFile(contained(root, path), "utf8"));
    this.validateProfile(raw, id);
    const version = await Version.parse(root, id);
    const client = version.downloads?.client;
    if (!client?.sha1) throw new Error("Minecraft 客户端缺少校验和");
    await this.network.download(
      root,
      { ...client, path: `versions/${id}/${id}.jar` },
      context,
    );
    const logging = version.logging?.client?.file;
    if (logging) {
      versionSegment(logging.id);
      if (!logging.sha1) throw new Error("日志配置缺少校验和");
      await this.network.download(
        root,
        { ...logging, path: `assets/log_configs/${logging.id}` },
        context,
      );
    }
    await this.dependencies(version, context);
    return version;
  }
  validateProfile(raw: Record<string, unknown>, expectedId: string): void {
    if (raw.id !== expectedId) throw new Error("版本清单标识不匹配");
    if (raw.inheritsFrom !== undefined)
      versionSegment(String(raw.inheritsFrom));
    if (!Array.isArray(raw.libraries)) throw new Error("无效依赖清单");
    for (const library of raw.libraries) {
      if (
        typeof library.name !== "string" ||
        !/^[a-zA-Z0-9_.\-]+:[a-zA-Z0-9_.\-]+:[a-zA-Z0-9_.+\-]+(?::[a-zA-Z0-9_.\-]+)?(?:@[a-zA-Z0-9]+)?$/.test(
          library.name,
        )
      )
        throw new Error("无效 Maven 依赖路径");
    }
  }
  async dependencies(
    version: ResolvedVersion,
    context: TaskContext,
    verifiedLocal = new Set<string>(),
  ): Promise<void> {
    const root = version.minecraftDirectory;
    const specs: DownloadSpec[] = [];
    for (const library of version.libraries) {
      context.signal.throwIfAborted();
      const path = "libraries/" + library.download.path;
      contained(root, path);
      if (!library.download.sha1 && verifiedLocal.has(library.download.path)) {
        await access(contained(root, path));
        continue;
      }
      if (!library.download.url) {
        // Forge processors produce local artifacts with no remote download URL.
        await access(contained(root, path));
        continue;
      }
      const url = secureLibraryUrl(library.download.url);
      let sha1 = library.download.sha1 || undefined;
      if (!sha1) {
        sha1 = (
          await (
            await this.network.response(url + ".sha1", context.signal)
          ).text()
        )
          .trim()
          .split(/\s/)[0];
        if (!/^[a-f0-9]{40}$/i.test(sha1))
          throw new Error("依赖缺少有效 SHA1: " + library.name);
      }
      specs.push({
        url,
        sha1,
        size: library.download.size >= 0 ? library.download.size : undefined,
        path,
      });
    }
    if (version.assetIndex) {
      versionSegment(version.assets);
      const path = `assets/indexes/${version.assets}.json`;
      if (!version.assetIndex.sha1) throw new Error("资源索引缺少校验和");
      await this.network.download(
        root,
        { ...version.assetIndex, path },
        context,
      );
      const index = JSON.parse(
        await readFile(contained(root, path), "utf8"),
      ) as AssetIndex;
      if (!index.objects || typeof index.objects !== "object")
        throw new Error("无效资源索引");
      for (const asset of Object.values(index.objects)) {
        if (
          !/^[a-f0-9]{40}$/.test(asset.hash) ||
          !Number.isSafeInteger(asset.size) ||
          asset.size < 0
        )
          throw new Error("无效资源哈希或大小");
        specs.push({
          path: `assets/objects/${asset.hash.slice(0, 2)}/${asset.hash}`,
          sha1: asset.hash,
          size: asset.size,
          url:
            this.sources.assetUrl?.(asset.hash) ??
            `https://resources.download.minecraft.net/${asset.hash.slice(0, 2)}/${asset.hash}`,
        });
      }
    }
    // Settle every active worker before the caller removes a failed staging directory.
    let next = 0,
      completed = 0,
      failed: unknown;
    await Promise.all(
      Array.from({ length: Math.min(8, specs.length) }, async () => {
        while (next < specs.length && !failed) {
          const spec = specs[next++];
          try {
            await this.network.download(root, spec, {
              signal: context.signal,
              report: (_p, rate) =>
                context.report(completed / specs.length, rate),
            });
            completed++;
            context.report(completed / specs.length);
          } catch (error) {
            failed ??= error;
          }
        }
      }),
    );
    if (failed) throw failed;
    context.signal.throwIfAborted();
  }
}
export function secureLibraryUrl(value: string): string {
  // Historical Mojang profiles contain HTTP Maven URLs; request the same resource over TLS.
  const url = new URL(value);
  if (
    url.protocol === "http:" &&
    [
      "libraries.minecraft.net",
      "files.minecraftforge.net",
      "maven.minecraftforge.net",
    ].includes(url.hostname)
  )
    url.protocol = "https:";
  return url.href;
}
