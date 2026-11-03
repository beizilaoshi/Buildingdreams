import type { CommandRouter } from "./ipc";
import type { ContentFilter } from "../shared/content";
import type { LoaderKind } from "../shared/types";
import { ModService, modFile } from "./services/mods";
import { ModrinthService } from "./services/modrinth";
import type { InstanceService } from "./services/instances";
import type { TaskService } from "./services/tasks";
import type { NetworkService } from "./services/network";
function text(v: unknown): string {
  if (typeof v !== "string" || !v.trim() || v.length > 4096 || v.includes("\0"))
    throw new Error("无效字符串");
  return v;
}
function fields(v: unknown, keys: string[]): Record<string, unknown> {
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    Object.keys(v).some((k) => !keys.includes(k))
  )
    throw new Error("无效参数字段");
  return v as Record<string, unknown>;
}
function filter(v: unknown): ContentFilter {
  const d = fields(v, [
    "projectType",
    "minecraft",
    "loader",
    "offset",
    "limit",
  ]);
  const result: ContentFilter = {};
  if (d.projectType !== undefined) {
    if (d.projectType !== "mod" && d.projectType !== "modpack")
      throw new Error("无效内容类型");
    result.projectType = d.projectType;
  }
  if (d.minecraft !== undefined) result.minecraft = text(d.minecraft);
  if (d.loader !== undefined) {
    if (!["fabric", "quilt", "forge", "neoforge"].includes(String(d.loader)))
      throw new Error("无效加载器");
    result.loader = d.loader as LoaderKind;
  }
  for (const key of ["offset", "limit"] as const)
    if (d[key] !== undefined) {
      if (
        !Number.isInteger(d[key]) ||
        Number(d[key]) < (key === "limit" ? 1 : 0) ||
        Number(d[key]) > (key === "limit" ? 100 : 1000000)
      )
        throw new Error("无效分页");
      result[key] = d[key] as number;
    }
  return result;
}
export function registerModCommands(
  router: CommandRouter,
  services: {
    instances: InstanceService;
    tasks: TaskService;
    network: NetworkService;
  },
) {
  const modrinth = new ModrinthService(services.network),
    mods = new ModService(
      services.instances,
      services.tasks,
      services.network,
      modrinth,
    );
  router.register(
    "content.search",
    (v) => {
      const d = fields(v, ["query", "filter"]);
      return {
        query:
          typeof d.query === "string" && d.query.length === 0
            ? ""
            : text(d.query),
        filter: filter(d.filter),
      };
    },
    (d) => modrinth.search(d.query, d.filter),
  );
  router.register(
    "content.versions",
    (v) => {
      const d = fields(v, ["projectId", "filter"]);
      return { projectId: text(d.projectId), filter: filter(d.filter) };
    },
    (d) => modrinth.versions(d.projectId, d.filter),
  );
  for (const command of ["mods.install", "mods.update"] as const)
    router.register(
      command,
      (v) => {
        const d = fields(v, ["instanceId", "versionId"]);
        return { instanceId: text(d.instanceId), versionId: text(d.versionId) };
      },
      async (d) => mods.install(d.instanceId, d.versionId),
    );
  router.register("mods.list", text, (id) => mods.list(id));
  router.register("mods.checkUpdates", text, (id) => mods.checkUpdates(id));
  router.register(
    "mods.import",
    (v) => {
      const d = fields(v, ["instanceId", "path"]);
      return { instanceId: text(d.instanceId), path: text(d.path) };
    },
    (d) => mods.importJar(d.instanceId, d.path),
  );
  router.register(
    "mods.remove",
    (v) => {
      const d = fields(v, ["instanceId", "fileName"]);
      return {
        instanceId: text(d.instanceId),
        fileName: modFile(text(d.fileName)),
      };
    },
    (d) => mods.remove(d.instanceId, d.fileName),
  );
  router.register(
    "mods.toggle",
    (v) => {
      const d = fields(v, ["instanceId", "fileName", "enabled"]);
      if (typeof d.enabled !== "boolean") throw new Error("无效启用状态");
      return {
        instanceId: text(d.instanceId),
        fileName: modFile(text(d.fileName)),
        enabled: d.enabled,
      };
    },
    (d) => mods.toggle(d.instanceId, d.fileName, d.enabled),
  );
  return { mods, modrinth };
}
