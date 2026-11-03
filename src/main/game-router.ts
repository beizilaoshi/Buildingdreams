import type { CommandRouter } from "./ipc";
import { noPayload } from "./ipc";
import { InstanceService } from "./services/instances";
import { JavaService } from "./services/java";
import { LaunchService, type AccountProvider } from "./services/launch";
import type { Instance } from "../shared/types";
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
) {
  const instances = new InstanceService(file),
    java = new JavaService(),
    launch = new LaunchService(instances, java, accounts);
  router.register("instances.list", noPayload, () => instances.list());
  router.register("instances.import", text, (path) =>
    instances.importDirectory(path),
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
  return { instances, java, launch };
}
