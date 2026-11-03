import type { CommandRouter } from "./ipc";
import { noPayload } from "./ipc";
import { InstanceService } from "./services/instances";
import { JavaService } from "./services/java";
import { LaunchService, type AccountProvider } from "./services/launch";
import type { Settings } from "../shared/types";
import type { Instance } from "../shared/types";
import type { LoaderKind } from "../shared/types";
import { dirname, join } from "node:path";
import { TaskService } from "./services/tasks";
import { NetworkService } from "./services/network";
import {
  InstallService,
  instanceName,
  versionSegment,
} from "./services/install";
import { LoaderService, XmclLoaderAdapter } from "./services/loaders";
function text(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 4096 ||
    value.includes("\0")
  )
    throw new Error("无效字符串");
  return value;
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("无效参数");
  return value as Record<string, unknown>;
}
function fields(value: unknown, keys: string[]) {
  const result = object(value);
  if (Object.keys(result).some((key) => !keys.includes(key)))
    throw new Error("未知字段");
  return result;
}
export function registerGameCommands(
  router: CommandRouter,
  file: string,
  accounts: AccountProvider = async () => {
    throw new Error("账号服务尚未连接");
  },
  defaults?: () => Promise<Settings>,
) {
  const instances = new InstanceService(
      file,
      defaults
        ? async () => {
            const s = await defaults();
            return {
              memoryMb: s.memoryMb,
              javaArgs: s.javaArgs,
              javaPath: s.javaPath || undefined,
            };
          }
        : undefined,
    ),
    java = new JavaService(),
    launch = new LaunchService(
      instances,
      java,
      accounts,
      undefined,
      undefined,
      async () => (await defaults?.())?.javaPath ?? "",
    );
  const tasks = new TaskService(),
    network = new NetworkService();
  const install = new InstallService(
    instances,
    tasks,
    network,
    join(dirname(file), "installations"),
  );
  const loaders = new LoaderService(
    install,
    new XmclLoaderAdapter(network, java),
  );
  const kind = (value: unknown): LoaderKind => {
    if (!["fabric", "quilt", "forge", "neoforge"].includes(String(value)))
      throw new Error("无效加载器");
    return value as LoaderKind;
  };
  router.register("tasks.list", noPayload, async () => tasks.list());
  router.register("tasks.cancel", text, (id) => tasks.cancel(id));
  router.register("tasks.retry", text, async (id) => tasks.retry(id));
  router.register("install.catalog", noPayload, () => install.catalog());
  router.register("install.versions", noPayload, () => install.versions());
  router.register(
    "install.vanilla",
    (value) => {
      const data = fields(value, ["name", "version", "loader"]);
      return {
        name: instanceName(text(data.name)),
        version: versionSegment(text(data.version)),
        ...(data.loader === undefined
          ? {}
          : {
              loader: (() => {
                const l = fields(data.loader, ["kind", "version"]);
                return {
                  kind: kind(l.kind),
                  version: versionSegment(text(l.version)),
                };
              })(),
            }),
      };
    },
    async (data) =>
      install.installVanilla(
        data.name,
        data.version,
        data.loader
          ? async (item, context) => {
              const loader = data.loader!;
              item.versionId = await loaders.installInto(
                item.resourceDir,
                item,
                loader.kind,
                loader.version,
                context,
              );
              item.loader = loader;
            }
          : undefined,
      ),
  );
  router.register(
    "loaders.versions",
    (value) => {
      const data = fields(value, ["kind", "minecraft"]);
      return {
        kind: kind(data.kind),
        minecraft: versionSegment(text(data.minecraft)),
      };
    },
    (data) => loaders.versions(data.kind, data.minecraft),
  );
  router.register(
    "loaders.install",
    (value) => {
      const data = fields(value, ["instanceId", "kind", "version"]);
      return {
        instanceId: text(data.instanceId),
        kind: kind(data.kind),
        version: versionSegment(text(data.version)),
      };
    },
    async (data) => loaders.install(data.instanceId, data.kind, data.version),
  );
  router.register("instances.list", noPayload, () => instances.list());
  router.register("instances.import", text, (path) =>
    instances.importDirectory(path),
  );
  router.register(
    "instances.mapGameDirectory",
    (value) => {
      const data = fields(value, ["id", "gameDir"]);
      return { id: text(data.id), gameDir: text(data.gameDir) };
    },
    ({ id, gameDir }) => instances.mapGameDirectory(id, gameDir),
  );
  router.register(
    "instances.patch",
    (value) => {
      const data = fields(value, ["id", "memoryMb", "javaArgs", "javaPath"]);
      const id = text(data.id);
      if (
        !Number.isInteger(data.memoryMb) ||
        Number(data.memoryMb) < 512 ||
        Number(data.memoryMb) > 1048576
      )
        throw new Error("无效内存");
      if (
        !Array.isArray(data.javaArgs) ||
        data.javaArgs.length > 128 ||
        data.javaArgs.some(
          (x) => typeof x !== "string" || x.length > 4096 || x.includes("\0"),
        )
      )
        throw new Error("无效 Java 参数");
      return {
        id,
        memoryMb: data.memoryMb as number,
        javaArgs: data.javaArgs as string[],
        javaPath: data.javaPath === undefined ? undefined : text(data.javaPath),
      };
    },
    ({ id, ...patch }) =>
      instances.patch(
        id,
        patch as Pick<Instance, "memoryMb" | "javaArgs" | "javaPath">,
      ),
  );
  router.register("java.detect", noPayload, () => java.detect());
  router.register("java.inspect", text, (path) => java.inspect(path));
  router.register(
    "launch.start",
    (value) => {
      const data = fields(value, ["instanceId", "accountId"]);
      return {
        instanceId: text(data.instanceId),
        accountId: text(data.accountId),
      };
    },
    (data) => launch.launch(data.instanceId, data.accountId),
  );
  router.register("launch.logs", text, async (id) => launch.logs(id));
  return { instances, java, launch, tasks, network, install, loaders };
}
