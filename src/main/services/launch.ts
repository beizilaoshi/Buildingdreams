import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { generateArguments } from "@xmcl/core";
import { buildLaunchOptions, powershellScript } from "./launch-options";
import { effectiveLaunchSettings, type LaunchSettings } from "../../shared/launch-settings";
import { waitForGameWindow, type WindowDetector } from "./launch-window";
import { preCommand, applyCosmetics } from "./launch-helpers";
import type { LaunchState } from "../../shared/types";
interface Owned {
    controller: AbortController;
    helperController: AbortController;
    child?: ChildProcess;
    helpers: Set<ChildProcess>;
    preferences?: LaunchSettings;
    promise?: Promise<{
        pid: number;
    }>;
}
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
export type AccountProvider = (id: string, signal?: AbortSignal) => Promise<LaunchAccount>;
export class LaunchService {
    readonly events = new EventEmitter();
    private history: LaunchEvent[] = [];
    private owned = new Map<string, Owned>();
    private states = new Map<string, LaunchState>();
    windowAction: (action: 'hide' | 'minimize' | 'restore') => void = () => { };
    status(instanceId: string): LaunchState { return { ...(this.states.get(instanceId) ?? { instanceId, phase: 'idle', time: 0 }) }; }
    isBusy(instanceId: string): boolean { return this.owned.has(instanceId); }
    private state(instanceId: string, entry: Owned, patch: Partial<LaunchState>) {
        if (this.owned.get(instanceId) !== entry)
            return;
        const state = { ...this.status(instanceId), ...patch, time: Date.now() };
        this.states.set(instanceId, state);
        this.events.emit('state', { ...state });
    }
    private finish(instanceId: string, entry: Owned, patch: Partial<LaunchState>) {
        if (this.owned.get(instanceId) !== entry)
            return;
        this.state(instanceId, entry, patch);
        this.owned.delete(instanceId);
        entry.helperController.abort();
        for (const helper of entry.helpers)
            helper.kill();
        if (entry.preferences?.restoreLauncher && entry.preferences.launcherAction !== 'keep')
            this.windowAction('restore');
    }
    async cancel(instanceId: string): Promise<LaunchState> {
        const entry = this.owned.get(instanceId);
        if (entry && !entry.child) {
            entry.controller.abort();
            for (const helper of entry.helpers)
                helper.kill();
            this.state(instanceId, entry, { phase: 'stopping' });
        }
        return this.status(instanceId);
    }
    async stop(instanceId: string): Promise<LaunchState> {
        const entry = this.owned.get(instanceId);
        if (!entry)
            return this.status(instanceId);
        entry.controller.abort();
        for (const helper of entry.helpers)
            helper.kill();
        this.state(instanceId, entry, { phase: 'stopping' });
        if (entry.child && entry.child.exitCode === null && entry.child.signalCode === null)
            entry.child.kill();
        return this.status(instanceId);
    }
    dispose(): void {
        for (const [id, entry] of this.owned) {
            entry.helperController.abort();
            for (const helper of entry.helpers)
                helper.kill();
            if (!entry.child)
                void this.cancel(id);
        }
        this.windowAction = () => { };
    }
    windowDetector: WindowDetector = waitForGameWindow;
    constructor(private instances: InstanceService, private java: JavaService, private accounts: AccountProvider, private runner: typeof xmclLaunch = xmclLaunch, private memory = totalmem, private defaultJava: () => Promise<string> = async () => "", private autoDownload: () => Promise<boolean> = async () => true, private preferences: () => Promise<Partial<LaunchSettings>> = async () => ({})) { }
    logs(instanceId: string): LaunchEvent[] {
        return this.history
            .filter((x) => x.instanceId === instanceId)
            .map((x) => ({ ...x }));
    }
    private emit(event: LaunchEvent) {
        this.history.push(event);
        if (this.history.length > 1000)
            this.history.shift();
        this.events.emit("event", event);
    }
    async launch(instanceId: string, accountId: string): Promise<{
        pid: number;
    }> {
        const active = this.owned.get(instanceId);
        if (active)
            return active.promise!;
        const entry: Owned = { controller: new AbortController(), helperController: new AbortController(), helpers: new Set() };
        this.owned.set(instanceId, entry);
        this.states.set(instanceId, { instanceId, phase: 'preparing', time: Date.now() });
        this.events.emit('state', this.status(instanceId));
        entry.promise = this.start(instanceId, accountId, entry).catch(error => {
            // A runner may return a live child after cancellation. A rejected start is
            // not proof that child exited; only its lifetime handlers may release it.
            if (!entry.child)
                this.finish(instanceId, entry, { phase: entry.controller.signal.aborted ? 'cancelled' : 'failed', error: entry.controller.signal.aborted ? undefined : '启动失败，请检查启动日志与运行环境' });
            else if (entry.controller.signal.aborted)
                this.state(instanceId, entry, { phase: 'stopping', pid: entry.child.pid });
            throw error;
        });
        return entry.promise;
    }
    async exportScript(instanceId: string, environment: boolean): Promise<string> {
        const item = await this.instances.get(instanceId), version = await this.instances.resolve(instanceId);
        const java = await this.java.resolve({ minecraft: version.minecraftVersion, metadataMajor: version.javaVersion?.majorVersion, loader: item.loader, optifine: version.libraries.some(l => /optifine/i.test(l.name)), liteLoader: version.libraries.some(l => /liteloader/i.test(l.name)) }, { manualPath: item.javaPath ?? await this.defaultJava(), memoryMb: item.memoryMb, autoDownload: false, roots: [item.resourceDir, item.gameDir] });
        const options = buildLaunchOptions(item, version, java, { name: '__ZH_NAME__', uuid: '__ZH_UUID__', accessToken: '__ZH_TOKEN__' }, effectiveLaunchSettings(await this.preferences(), item.launch));
        return powershellScript(java.path, (await generateArguments(options)).slice(1), item.gameDir, environment);
    }
    private async start(instanceId: string, accountId: string, entry: Owned): Promise<{
        pid: number;
    }> {
        const signal = entry.controller.signal;
        const own = (child: ChildProcess) => { entry.helpers.add(child); child.once('close', () => entry.helpers.delete(child)); };
        const item = await this.instances.get(instanceId);
        if (!Number.isInteger(item.memoryMb) ||
            item.memoryMb < 512 ||
            item.memoryMb > Math.floor(this.memory() / 1048576))
            throw new Error("实例内存超过可用物理内存或小于 512 MB");
        if (item.javaArgs.some((argument) => /^-Xm[sx]/i.test(argument)))
            throw new Error("Set memory through the instance memory setting.");
        signal.throwIfAborted();
        const version = await this.instances.resolve(instanceId);
        signal.throwIfAborted();
        const javaPath = item.javaPath ?? (await this.defaultJava());
        const java = await this.java.resolve({
            minecraft: version.minecraftVersion,
            metadataMajor: version.javaVersion?.majorVersion,
            loader: item.loader,
            optifine: version.libraries.some(l => /optifine/i.test(l.name)),
            liteLoader: version.libraries.some(l => /liteloader/i.test(l.name)),
        }, { manualPath: javaPath, memoryMb: item.memoryMb, autoDownload: await this.autoDownload(), roots: [item.resourceDir, item.gameDir], ownerScope: randomUUID(), context: { signal, report: () => { } } });
        signal.throwIfAborted();
        entry.preferences = effectiveLaunchSettings(await this.preferences(), item.launch);
        signal.throwIfAborted();
        await mkdir(item.gameDir, { recursive: true });
        await preCommand(entry.preferences, item.gameDir, signal, own, message => this.emit({ instanceId, type: "log", text: message, time: Date.now() }));
        signal.throwIfAborted();
        const account = await this.accounts(accountId, entry.controller.signal);
        signal.throwIfAborted();
        if (!account.accessToken || !account.name || !account.uuid)
            throw new Error("账号不可用");
        const secrets = [account.accessToken, account.uuid];
        const redact = (value: string) => {
            for (const secret of secrets)
                value = value.split(secret).join("[已脱敏]");
            return value.replace(/(--accessToken[=\s]+)\S+/gi, "$1[已脱敏]");
        };
        const options = buildLaunchOptions(item, version, java, account, entry.preferences);
        options.spawn = (command, args, opts) => { signal.throwIfAborted(); return spawn(command, args ?? [], { ...opts, shell: false, windowsHide: true }); };
        const requiredFiles = [
            join(item.resourceDir, "versions", version.minecraftVersion, version.minecraftVersion + ".jar"),
            ...version.libraries.map((library) => join(item.resourceDir, "libraries", library.download.path)),
        ];
        if (version.assetIndex) {
            const indexPath = join(item.resourceDir, "assets", "indexes", version.assets + ".json");
            requiredFiles.push(indexPath);
            try {
                const index = JSON.parse(await readFile(indexPath, "utf8")) as {
                    objects: Record<string, {
                        hash: string;
                    }>;
                };
                for (const entry of Object.values(index.objects)) {
                    if (!/^[a-f0-9]{40}$/.test(entry.hash))
                        throw new Error("Invalid asset hash");
                    requiredFiles.push(join(item.resourceDir, "assets", "objects", entry.hash.slice(0, 2), entry.hash));
                }
            }
            catch {
                throw new Error("Missing or invalid asset index: " + indexPath);
            }
        }
        for (const file of requiredFiles) {
            try {
                await access(file);
            }
            catch {
                throw new Error("Missing Minecraft file: " + file);
            }
        }
        await mkdir(item.gameDir, { recursive: true });
        signal.throwIfAborted();
        let child: ChildProcess;
        try {
            child = await this.runner(options);
            entry.child = child;
            child.once('close', (code, signal) => this.finish(instanceId, entry, { phase: entry.controller.signal.aborted ? 'cancelled' : 'exited', code, signal }));
            child.on('error', () => {
                // Missing PID means OS spawn failed. Kill errors on an existing
                // process do not imply exit, even if kill() returned false.
                if (!child.pid)
                    this.finish(instanceId, entry, { phase: 'failed', error: '游戏进程无法启动' });
                else if (entry.controller.signal.aborted)
                    this.state(instanceId, entry, { phase: 'stopping', pid: child.pid });
            });
        }
        catch (error) {
            throw new Error(redact(error instanceof Error ? error.message : JSON.stringify(error)));
        }
        const held = () => this.owned.get(instanceId) === entry && entry.child === child && child.exitCode === null && child.signalCode === null;
        const windowController = new AbortController();
        let graphicsReady = false;
        const complete = (readinessSource: 'window' | 'graphics-log') => {
            if (!held() || signal.aborted || this.status(instanceId).phase !== 'running') return;
            const alreadyReady = this.status(instanceId).gameReady;
            this.state(instanceId, entry, { gameReady: true, readinessSource, ...(readinessSource === 'window' ? { windowReady: true } : {}) });
            if (readinessSource === 'graphics-log') windowController.abort();
            if (!alreadyReady && entry.preferences!.launcherAction !== 'keep') this.windowAction(entry.preferences!.launcherAction);
        };
        // PCL ModWatcher.GameLog final graphics stage; early LWJGL/OpenAL logs are insufficient.
        // Reference: https://github.com/Hex-Dragon/PCL2/blob/main/Plain%20Craft%20Launcher%202/Modules/Minecraft/ModWatcher.vb
        const observeGraphics = (line: string) => {
            if (!held() || signal.aborted || line.includes('[CHAT]')) return;
            if ((line.includes('Created') && line.includes('textures') && line.includes('-atlas')) || line.includes('Found animation info')) {
                graphicsReady = true;
                complete('graphics-log');
            }
        };
        for (const [stream, source] of [
            [child.stdout, "stdout"],
            [child.stderr, "stderr"],
        ] as const) {
            if (!stream)
                continue;
            let buffer = "";
            let omitted = false;
            stream.setEncoding("utf8");
            stream.on("data", (chunk: string) => {
                buffer += chunk;
                let pos;
                while ((pos = buffer.indexOf("\n")) >= 0) {
                    if (!omitted && pos <= 65536) observeGraphics(buffer.slice(0, pos));
                    this.emit({
                        instanceId,
                        type: "log",
                        source,
                        text: omitted || pos > 65536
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
                if (!omitted) observeGraphics(buffer);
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
        child.on("error", (error) => this.emit({
            instanceId,
            type: "error",
            text: redact(error.message),
            time: Date.now(),
        }));
        child.on("close", (code, signal) => this.emit({ instanceId, type: "exit", code, signal, time: Date.now() }));
        if (signal.aborted) {
            this.state(instanceId, entry, { phase: 'stopping', pid: child.pid });
            child.kill();
            throw Error('启动已取消');
        }
        // Wait for the OS spawn result before reporting a PID; XMCL returns before spawn fires.
        await new Promise<void>((resolve, reject) => {
            child.once("spawn", resolve);
            child.once("error", (error) => reject(new Error(redact(error.message))));
            if (child.pid)
                resolve();
        });
        signal.throwIfAborted();
        if (this.owned.get(instanceId) === entry) {
            this.state(instanceId, entry, { phase: 'running', pid: child.pid });
            if (graphicsReady) complete('graphics-log');
            const windowSignal = AbortSignal.any([signal, entry.helperController.signal, windowController.signal]);
            void this.windowDetector(child, windowSignal, own, held).then(ready => {
                if (!held() || windowSignal.aborted) return;
                if (ready) complete('window');
                if (!ready && held() && !windowSignal.aborted)
                    this.emit({ instanceId, type: 'log', text: '窗口检测未完成，继续等待游戏材质加载完成。', time: Date.now() });
            }).catch(() => {
                if (held() && !windowSignal.aborted) this.emit({ instanceId, type: 'log', text: '窗口检测辅助程序失败，继续等待游戏材质加载完成。', time: Date.now() });
            });
            void applyCosmetics(child, entry.preferences, AbortSignal.any([signal, entry.helperController.signal]), own, () => this.owned.get(instanceId) === entry && entry.child === child && child.exitCode === null && child.signalCode === null).catch(() => {
                if (this.owned.get(instanceId) === entry && !signal.aborted)
                    this.emit({ instanceId, type: 'log', text: '窗口标题或优先级未应用：窗口尚未就绪、权限不足或当前平台不支持。游戏仍在运行。', time: Date.now() });
            });
        }
        return { pid: child.pid! };
    }
}
