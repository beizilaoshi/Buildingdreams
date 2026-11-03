import { mkdir, access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { EventEmitter } from "node:events";
import { totalmem } from "node:os";
import { launch as xmclLaunch, type LaunchOption } from "@xmcl/core";
import type { InstanceService } from "./instances";
import type { JavaService } from "./java";
import type { LaunchEvent } from "../../shared/types";
export interface LaunchAccount {
  name: string;
  uuid: string;
  accessToken: string;
}
export type AccountProvider = (id: string) => Promise<LaunchAccount>;
export class LaunchService {
  readonly events = new EventEmitter();
  private history: LaunchEvent[] = [];
  constructor(
    private instances: InstanceService,
    private java: JavaService,
    private accounts: AccountProvider,
    private runner: typeof xmclLaunch = xmclLaunch,
    private memory = totalmem,
    private defaultJava: () => Promise<string> = async () => "",
  ) {}
  logs(instanceId: string): LaunchEvent[] {
    return this.history
      .filter((x) => x.instanceId === instanceId)
      .map((x) => ({ ...x }));
  }
  private emit(event: LaunchEvent) {
    this.history.push(event);
    if (this.history.length > 1000) this.history.shift();
    this.events.emit("event", event);
  }
  async launch(
    instanceId: string,
    accountId: string,
  ): Promise<{ pid: number }> {
    const item = await this.instances.get(instanceId);
    if (
      !Number.isInteger(item.memoryMb) ||
      item.memoryMb < 512 ||
      item.memoryMb > Math.floor(this.memory() / 1048576)
    )
      throw new Error("实例内存超过可用物理内存或小于 512 MB");
    if (item.javaArgs.some((argument) => /^-Xm[sx]/i.test(argument)))
      throw new Error("Set memory through the instance memory setting.");
    const version = await this.instances.resolve(instanceId);
    const javaPath = item.javaPath || (await this.defaultJava());
    const java = javaPath
      ? await this.java.inspect(javaPath)
      : (await this.java.detect()).find(
          (runtime) =>
            runtime.major >= (version.javaVersion?.majorVersion ?? 8) &&
            (!/^(x86|i[3-6]86)$/.test(runtime.arch) || item.memoryMb <= 1400),
        );
    if (!java)
      throw new Error("No compatible Java found. Select a Java executable.");
    if (java.major < (version.javaVersion?.majorVersion ?? 8))
      throw new Error(`此版本需要 Java ${version.javaVersion.majorVersion}`);
    if (/^(x86|i[3-6]86)$/.test(java.arch) && item.memoryMb > 1400)
      throw new Error("32 位 Java 不支持此内存设置");
    const account = await this.accounts(accountId);
    if (!account.accessToken || !account.name || !account.uuid)
      throw new Error("账号不可用");
    const secrets = [account.accessToken, account.uuid];
    const redact = (value: string) => {
      for (const secret of secrets)
        value = value.split(secret).join("[已脱敏]");
      return value.replace(/(--accessToken[=\s]+)\S+/gi, "$1[已脱敏]");
    };
    const options: LaunchOption = {
      javaPath: java.path,
      version,
      gamePath: item.gameDir,
      resourcePath: item.resourceDir,
      maxMemory: item.memoryMb,
      extraJVMArgs: item.javaArgs,
      gameProfile: { name: account.name, id: account.uuid },
      accessToken: account.accessToken,
      launcherName: "筑梦启动器",
      launcherBrand: "筑梦启动器",
      extraExecOption: { shell: false, windowsHide: true },
    };
    const requiredFiles = [
      join(
        item.resourceDir,
        "versions",
        version.minecraftVersion,
        version.minecraftVersion + ".jar",
      ),
      ...version.libraries.map((library) =>
        join(item.resourceDir, "libraries", library.download.path),
      ),
    ];
    if (version.assetIndex) {
      const indexPath = join(
        item.resourceDir,
        "assets",
        "indexes",
        version.assets + ".json",
      );
      requiredFiles.push(indexPath);
      try {
        const index = JSON.parse(await readFile(indexPath, "utf8")) as {
          objects: Record<string, { hash: string }>;
        };
        for (const entry of Object.values(index.objects)) {
          if (!/^[a-f0-9]{40}$/.test(entry.hash))
            throw new Error("Invalid asset hash");
          requiredFiles.push(
            join(
              item.resourceDir,
              "assets",
              "objects",
              entry.hash.slice(0, 2),
              entry.hash,
            ),
          );
        }
      } catch {
        throw new Error("Missing or invalid asset index: " + indexPath);
      }
    }
    for (const file of requiredFiles) {
      try {
        await access(file);
      } catch {
        throw new Error("Missing Minecraft file: " + file);
      }
    }
    await mkdir(item.gameDir, { recursive: true });
    let child;
    try {
      child = await this.runner(options);
    } catch (error) {
      throw new Error(
        redact(error instanceof Error ? error.message : JSON.stringify(error)),
      );
    }
    // Wait for the OS spawn result before reporting a PID; XMCL returns before spawn fires.
    await new Promise<void>((resolve, reject) => {
      child.once("spawn", resolve);
      child.once("error", (error) => reject(new Error(redact(error.message))));
      if (child.pid) resolve();
    });
    for (const [stream, source] of [
      [child.stdout, "stdout"],
      [child.stderr, "stderr"],
    ] as const) {
      if (!stream) continue;
      let buffer = "";
      let omitted = false;
      stream.setEncoding("utf8");
      stream.on("data", (chunk: string) => {
        buffer += chunk;
        let pos;
        while ((pos = buffer.indexOf("\n")) >= 0) {
          this.emit({
            instanceId,
            type: "log",
            source,
            text: omitted
              ? "[Oversized log line omitted]"
              : redact(buffer.slice(0, pos)),
            time: Date.now(),
          });
          buffer = buffer.slice(pos + 1);
          omitted = false;
        }
        if (buffer.length > 65536) {
          // Never emit a partial credential when a long line spans data chunks.
          buffer = "";
          omitted = true;
        }
      });
      stream.on("end", () => {
        if (buffer || omitted)
          this.emit({
            instanceId,
            type: "log",
            source,
            text: omitted ? "[Oversized log line omitted]" : redact(buffer),
            time: Date.now(),
          });
      });
    }
    child.on("error", (error) =>
      this.emit({
        instanceId,
        type: "error",
        text: redact(error.message),
        time: Date.now(),
      }),
    );
    child.on("close", (code, signal) =>
      this.emit({ instanceId, type: "exit", code, signal, time: Date.now() }),
    );
    return { pid: child.pid! };
  }
}
