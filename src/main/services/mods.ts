import { modMetadata } from "./mod-metadata";
import { loadPclDictionary } from "./content-localization";
import { CurseForgeFingerprintIdentifier, HashModIdentifier, identificationScope, type ModIdentificationItem, type ModIdentificationResult, type ModIdentificationSourceStatus } from './mod-identification';
import type { ModBatchAction, ModBatchItem, ModBatchResult, ModUpdateCheck } from "../../shared/content";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  readFile,
  writeFile,
  readdir,
  mkdir,
  rename,
  rm,
  copyFile,
  lstat,
} from "node:fs/promises";
import { join, basename } from "node:path";
import type { ContentVersion, LocalMod, ModUpdate } from "../../shared/content";
import { InstanceService } from "./instances";
import { compatible } from "./modrinth";
import type { ContentSource } from "./content-provider";
import { NetworkService, safeDestination } from "./network";
import { TaskService, type TaskContext } from "./tasks";
type Sources = Record<
  string,
  {
    projectId: string;
    versionId: string;
    sha1: string;
    downloads?: string[];
    fileSize?: number;
  }
>;
const manifest = ".zhumeng-mods.json";
const lockManifest = ".zhumeng-mod-locks.json";
type ModLocks = Record<string, string>;
// Use a conservative Windows case key even when tests run on a case-sensitive host.
function fileKey(name: string): string {
  return name.toUpperCase();
}
function isDisabled(name: string): boolean {
  return /\.(?:zhumeng|disabled|old)$/i.test(name);
}
function enabledName(name:string):string {return name.replace(/\.(?:zhumeng|disabled|old)$/i,'');}
function toggleName(name:string, enabled:boolean):string {return enabled?enabledName(name):isDisabled(name)?name:name+'.zhumeng';}
async function snapshot(dir: string): Promise<string> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "missing";
    throw error;
  }
  const files: [string, string][] = [];
  for (const name of names.sort()) {
    const path = await safeDestination(dir, name);
    if (!(await lstat(path)).isFile()) throw new Error("mods 目录含非普通文件");
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    files.push([name, hash.digest("hex")]);
  }
  return JSON.stringify(files);
}
export function modFile(value: string): string {
  if (
    value !== basename(value) ||
    /[\\/:\x00-\x1f<>"|?*]/.test(value) ||
    !/^.+\.jar(?:\.(?:zhumeng|disabled|old))?$/i.test(value) ||
    /[. ]$/.test(value) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(value)
  )
    throw new Error("无效 Mod 文件名");
  return value;
}
export class ModService {
  private locks = new Map<string, Promise<unknown>>();
  private fileCache = new Map<string, { stamp: string; metadata: Awaited<ReturnType<typeof modMetadata>>; sha1: string }>();
  private listCache = new Map<string, LocalMod[]>();
  constructor(
    private instances: InstanceService,
    private tasks: TaskService,
    private network: NetworkService,
    private modrinth: ContentSource,
    private identifier?: HashModIdentifier,
    private curseforgeIdentifier?: CurseForgeFingerprintIdentifier,
  ) {}
  private async locked<T>(id: string, job: () => Promise<T>): Promise<T> {
    const next = (this.locks.get(id) ?? Promise.resolve())
      .catch(() => {})
      .then(job);
    this.locks.set(id, next);
    try {
      return await next;
    } finally {
      if (this.locks.get(id) === next) this.locks.delete(id);
    }
  }
  private async directory(id: string): Promise<string> {
    const instance = await this.instances.get(id);
    return safeDestination(instance.gameDir, "mods");
  }
  private async sources(dir: string): Promise<Sources> {
    try {
      await safeDestination(dir, manifest);
      return JSON.parse(await readFile(join(dir, manifest), "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw error;
    }
  }
  private async updateLocks(dir: string): Promise<ModLocks> {
    try {
      await safeDestination(dir, lockManifest);
      const value: unknown = JSON.parse(await readFile(join(dir, lockManifest), "utf8"));
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Mod 更新锁记录损坏");
      const locks: ModLocks = {};
      for (const [name, sha1] of Object.entries(value)) {
        modFile(name);
        if (typeof sha1 !== "string" || !/^[a-f0-9]{40}$/i.test(sha1)) throw new Error("Mod 更新锁记录损坏");
        locks[name] = sha1.toLowerCase();
      }
      return locks;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw error;
    }
  }
  async list(id: string): Promise<LocalMod[]> {
    // Identification may be waiting on remote providers while owning the instance
    // lock. Keep the already-read local list available during that operation.
    if (this.locks.has(id) && this.listCache.has(id)) return structuredClone(this.listCache.get(id)!);
    return this.locked(id, () => this.listUnlocked(id));
  }
  async preview(id: string): Promise<LocalMod[]> {
    const dir = await this.directory(id);
    try {
      const entries = await readdir(dir, {withFileTypes:true});
      return entries.filter(entry=>entry.isFile()&&/\.jar(?:\.(?:zhumeng|disabled|old))?$/i.test(entry.name))
        .map(entry=>({fileName:entry.name,enabled:!isDisabled(entry.name),sha1:''}));
    } catch(error) {
      if((error as NodeJS.ErrnoException).code==='ENOENT')return [];
      throw error;
    }
  }
  async display(id:string):Promise<LocalMod[]>{
    const dir=await this.directory(id),rows=await this.preview(id);
    let cursor=0;
    await Promise.all(Array.from({length:8},async()=>{
      while(cursor<rows.length){const index=cursor++,row=rows[index];
        try{Object.assign(row,await modMetadata(await safeDestination(dir,row.fileName)));}catch{}
      }
    }));
    return rows;
  }
  private async listUnlocked(id: string): Promise<LocalMod[]> {
    const dir = await this.directory(id);
    const [sources, updateLocks] = await Promise.all([this.sources(dir), this.updateLocks(dir)]);
    let files: string[];
    try {
      files = await readdir(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    const result: LocalMod[] = [];
    const dictionary=await loadPclDictionary();
    const names = files.filter((f) =>
      /\.jar(?:\.(?:zhumeng|disabled|old))?$/i.test(f),
    );
    const readMod = async (fileName: string): Promise<LocalMod> => {
      const file = await safeDestination(dir, modFile(fileName));
      const info = await lstat(file);
      if (!info.isFile()) throw new Error("Mod 不是普通文件");
      const stamp = `${info.size}:${info.mtimeMs}:${info.ctimeMs}:${info.ino}`;
      let cached = this.fileCache.get(file);
      if (!cached || cached.stamp !== stamp) {
        const [sha1, metadata] = await Promise.all([
          (async () => {
            const hash = createHash('sha1');
            for await (const chunk of createReadStream(file)) hash.update(chunk);
            return hash.digest('hex');
          })(),
          modMetadata(file),
        ]);
        cached = {stamp, sha1, metadata};
        if (this.fileCache.size >= 4096) this.fileCache.delete(this.fileCache.keys().next().value!);
        this.fileCache.set(file, cached);
      }
      const {sha1, metadata} = cached;
      const source = sources[fileName];
      const slugCandidates=[metadata.modId,fileName.replace(/\.jar(?:\.(?:zhumeng|disabled|old))?$/i,"").split(/[+_-](?=\d|mc\d)/i)[0]]
        .filter((value):value is string=>!!value)
        .map(value=>value.toLowerCase());
      const localized=slugCandidates.map(slug=>dictionary.lookup(slug,"mod","modrinth")??dictionary.lookup(slug,"mod","curseforge")).find(Boolean);
      return {
        ...metadata,
        ...(localized?.chineseName?{chineseName:localized.chineseName}:{}),
        fileName,
        enabled: !isDisabled(fileName),
        sha1,
        ...(updateLocks[fileName]?.toLowerCase() === sha1.toLowerCase() ? {updateLocked:true} : {}),
        ...(source?.sha1 === sha1 && typeof source.projectId === "string" && typeof source.versionId === "string" && source.projectId.length > 0 && source.projectId.length <= 200 && source.versionId.length > 0 && source.versionId.length <= 200 && !/[\x00-\x1f]/.test(source.projectId + source.versionId)
          ? {projectId:source.projectId,versionId:source.versionId,provider:source.projectId.startsWith("cf:") ? "curseforge" as const : "modrinth" as const} : {}),
      };
    };
    // Bounded parallelism avoids serial ZIP parsing without opening every JAR at once.
    for (let index = 0; index < names.length; index += 8) {
      result.push(...await Promise.all(names.slice(index, index + 8).map(readMod)));
    }
    if (this.listCache.size >= 64) this.listCache.delete(this.listCache.keys().next().value!);
    this.listCache.set(id, result);
    return result;
  }
  private async transaction<T>(
    id: string,
    operation: (dir: string, sources: Sources) => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    const target = await this.directory(id),
      parent = (await this.instances.get(id)).gameDir;
    await mkdir(parent, { recursive: true });
    const stage = await safeDestination(parent, `.mods-stage-${randomUUID()}`),
      backup = await safeDestination(parent, `.mods-backup-${randomUUID()}`);
    await mkdir(stage);
    let moved = false,
      published = false;
    let initial: string | undefined;
    try {
      initial = await snapshot(target);
      let files: string[] = [];
      try {
        files = await readdir(target);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
        if (initial !== "missing")
          throw new Error("mods 目录发生外部变化，请重试");
      }
      for (const name of files) {
        const source = await safeDestination(target, name);
        if (!(await lstat(source)).isFile())
          throw new Error("mods 目录含非普通文件");
        await copyFile(source, join(stage, name));
      }
      if (initial !== "missing" && (await snapshot(stage)) !== initial)
        throw new Error("mods 目录发生外部变化，请重试");
      const sources = await this.sources(stage),
        result = await operation(stage, sources);
      await writeFile(join(stage, manifest), JSON.stringify(sources, null, 2));
      signal?.throwIfAborted();
      await safeDestination(parent, "mods");
      if ((await snapshot(target)) !== initial)
        throw new Error("mods 目录发生外部变化，请重试");
      try {
        await rename(target, backup);
        moved = true;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
        if (initial !== "missing")
          throw new Error("mods 目录发生外部变化，请重试");
      }
      if (moved && (await snapshot(backup)) !== initial) {
        // Restore the claimed directory, including every external change.
        try {
          await rename(backup, target);
          moved = false;
        } catch {
          throw new Error(`mods 目录发生外部变化；原文件保留在 ${backup}`);
        }
        throw new Error("mods 目录发生外部变化，请重试");
      }
      try {
        await rename(stage, target);
        published = true;
        this.listCache.delete(id);
      } catch (e) {
        if (moved) {
          await rename(backup, target);
          moved = false;
        }
        throw e;
      }
      return result;
    } finally {
      await rm(stage, { recursive: true, force: true });
      if (published && moved) {
        if ((await snapshot(backup)) !== initial)
          throw new Error(`mods 备份发生外部变化，已保留在 ${backup}`);
        await rm(backup, { recursive: true, force: true });
      }
    }
  }
  install(id: string, versionId: string): string {
    return this.tasks.start("安装 Mod", (context) =>
      this.locked(id, () => this.installInto(id, versionId, context)),
    );
  }
  update(id: string, versionId: string): string {
    return this.install(id, versionId);
  }
  private async installInto(
    id: string,
    versionId: string,
    context: TaskContext,
  ): Promise<LocalMod[]> {
    const instance = await this.instances.get(id);
    if (!instance.loader) throw new Error("实例没有 Mod 加载器");
    const filter = {
      minecraft: instance.minecraft,
      loader: instance.loader.kind,
    };
    const selected = new Map<string, ContentVersion>(),
      visiting = new Set<string>();
    const visit = async (version: ContentVersion): Promise<void> => {
      if (
        version.provider === "curseforge" &&
        (await this.modrinth.project(version.project_id, context.signal))
          .projectType !== "mod"
      )
        throw new Error("依赖项目不是 Mod");
      if (!compatible(version, filter))
        throw new Error(`版本不兼容: ${version.id}`);
      const existing = selected.get(version.project_id);
      if (visiting.has(version.id))
        throw new Error(`必需依赖环: ${version.id}`);
      if (existing) {
        if (existing.id !== version.id)
          throw new Error(`依赖版本冲突: ${version.project_id}`);
        return;
      }
      if (selected.size >= 256) throw new Error("依赖数量超过 256 上限");
      selected.set(version.project_id, version);
      visiting.add(version.id);
      for (const dependency of version.dependencies) {
        if (dependency.dependency_type !== "required") continue;
        let next: ContentVersion | undefined;
        if (dependency.version_id)
          next = await this.modrinth.version(
            dependency.version_id,
            context.signal,
          );
        else if (dependency.project_id)
          next =
            selected.get(dependency.project_id) ??
            (
              await this.modrinth.versions(
                dependency.project_id,
                filter,
                context.signal,
              )
            )[0];
        if (
          !next ||
          (dependency.project_id && next.project_id !== dependency.project_id)
        )
          throw new Error("找不到兼容必需依赖");
        await visit(next);
      }
      visiting.delete(version.id);
    };
    await visit(await this.modrinth.version(versionId, context.signal));
    await this.transaction(
      id,
      async (dir, sources) => {
        const installedVersions: ContentVersion[] = [];
        for (const source of Object.values(sources)) {
          if (
            !selected.has(source.projectId) &&
            !installedVersions.some((v) => v.id === source.versionId)
          )
            installedVersions.push(
              await this.modrinth.version(source.versionId, context.signal),
            );
        }
        const combined = [...selected.values(), ...installedVersions];
        const disabledProjects = new Set(
          Object.entries(sources)
            .filter(([name]) => isDisabled(name))
            .map(([, source]) => source.projectId),
        );
        for (const version of combined) {
          for (const dep of version.dependencies.filter(
            (d) => d.dependency_type === "incompatible",
          )) {
            if (
              combined.some((v) =>
                dep.version_id
                  ? v.id === dep.version_id
                  : v.project_id === dep.project_id,
              )
            )
              throw new Error(`不兼容 Mod 冲突: ${version.id}`);
          }
          for (const dep of version.dependencies.filter(
            (d) => d.dependency_type === "required",
          )) {
            const dependencyVersion = combined.find((v) =>
              dep.version_id
                ? v.id === dep.version_id
                : v.project_id === dep.project_id,
            );
            if (
              !disabledProjects.has(version.project_id) &&
              dependencyVersion &&
              disabledProjects.has(dependencyVersion.project_id)
            )
              throw new Error(
                `必需依赖已禁用: ${version.id} 需要 ${dependencyVersion.id}，请先启用依赖`,
              );
            if (
              !combined.some(
                (v) =>
                  (dep.version_id
                    ? v.id === dep.version_id
                    : v.project_id === dep.project_id) &&
                  (!dep.project_id || v.project_id === dep.project_id),
              )
            )
              throw new Error(`已有 Mod 必需依赖冲突: ${version.id}`);
          }
        }
        for (const version of selected.values()) {
          for (const dep of version.dependencies.filter(
            (d) => d.dependency_type === "incompatible",
          )) {
            if (
              [...selected.values()].some((v) =>
                dep.version_id
                  ? v.id === dep.version_id
                  : v.project_id === dep.project_id,
              ) ||
              Object.values(sources).some(
                (v) =>
                  !selected.has(v.projectId) &&
                  (dep.version_id
                    ? v.versionId === dep.version_id
                    : v.projectId === dep.project_id),
              )
            )
              throw new Error(`不兼容 Mod 冲突: ${version.id}`);
          }
          const file = version.files.find((f) => f.primary) ?? version.files[0];
          if (
            !file ||
            !file.url ||
            file.unavailableReason ||
            !file.hashes?.sha1 ||
            !Number.isSafeInteger(file.size) ||
            file.size < 0
          )
            throw new Error("Mod 文件缺少完整性信息");
          const name = modFile(file.filename);
          if (!name.endsWith(".jar")) throw new Error("Mod 文件必须为 JAR");
          const owned = Object.entries(sources).filter(
            ([, s]) => s.projectId === version.project_id,
          );
          const disabled = owned.some(([n]) => isDisabled(n));
          let destination = name + (disabled ? (owned.find(([n]) => isDisabled(n))![0].match(/\.(?:zhumeng|disabled|old)$/i)![0]) : "");
          for (const [old, source] of owned) {
            const bytes = await readFile(await safeDestination(dir, old));
            if (createHash("sha1").update(bytes).digest("hex") !== source.sha1)
              throw new Error(`已有 Mod 被修改: ${old}`);
          }
          const names = await readdir(dir);
          const alias = names.find((n) => fileKey(n) === fileKey(destination));
          if(names.some(n=>fileKey(enabledName(n))===fileKey(name) && !owned.some(([old])=>fileKey(old)===fileKey(n)))) throw new Error(`文件名冲突: ${destination}`);
          if (alias && !owned.some(([n]) => fileKey(n) === fileKey(alias)))
            throw new Error(`文件名冲突: ${destination}`);
          // Retain the physical filename spelling for a same-project case-only update.
          // Removing the old spelling afterward would remove the new file on Windows.
          if (alias) destination = alias;
          await this.network.download(
            dir,
            {
              url: file.url,
              path: destination,
              sha1: file.hashes.sha1,
              size: file.size,
            },
            context,
          );
          for (const [old, source] of owned) {
            if (fileKey(old) !== fileKey(destination)) {
              const bytes = await readFile(await safeDestination(dir, old));
              if (
                createHash("sha1").update(bytes).digest("hex") !== source.sha1
              )
                throw new Error(`已有 Mod 被修改: ${old}`);
              await rm(join(dir, old));
              delete sources[old];
            } else if (old !== destination) delete sources[old];
          }
          sources[destination] = {
            projectId: version.project_id,
            versionId: version.id,
            sha1: file.hashes.sha1.toLowerCase(),
            downloads: [file.url],
            fileSize: file.size,
          };
        }
      },
      context.signal,
    );
    return this.listUnlocked(id);
  }
  async toggle(id: string, fileName: string, enabled: boolean): Promise<void> {
    modFile(fileName);
    if (typeof enabled !== "boolean") throw new Error("无效启用状态");
    return this.locked(id, () => this.toggleUnlocked(id,fileName,enabled));
  }
  private async saveSources(dir:string,sources:Sources):Promise<void>{
    const temp=await safeDestination(dir,`.zhumeng-mods-${randomUUID()}.tmp`);
    try{await writeFile(temp,JSON.stringify(sources,null,2));await rename(temp,await safeDestination(dir,manifest));}
    finally{await rm(temp,{force:true});}
  }
  private async saveLocks(dir:string,locks:ModLocks):Promise<void>{
    if(!Object.keys(locks).length){try{await rm(await safeDestination(dir,lockManifest),{force:true});}catch(error){if((error as NodeJS.ErrnoException).code!=="ENOENT")throw error;}return;}
    const temp=await safeDestination(dir,`${lockManifest}.${randomUUID()}.tmp`);
    try{await writeFile(temp,JSON.stringify(locks,null,2),{flag:"wx"});await rename(temp,await safeDestination(dir,lockManifest));}
    finally{await rm(temp,{force:true});}
  }
  private async toggleUnlocked(id:string,fileName:string,enabled:boolean,expectedSha1?:string):Promise<void>{
        const dir=await this.directory(id),sources=await this.sources(dir),locks=await this.updateLocks(dir);
        const next = toggleName(fileName,enabled);
        const source = await safeDestination(dir, fileName);
        if(!(await lstat(source)).isFile())throw new Error('Mod 不是普通文件');
        if(expectedSha1&&createHash('sha1').update(await readFile(source)).digest('hex')!==expectedSha1)throw new Error('Mod 已发生变化，请刷新后重新选择');
        if (next === fileName) return;
        if((await readdir(dir)).some(n=>n!==fileName && fileKey(enabledName(n))===fileKey(enabledName(next)))) throw new Error('目标 Mod 已存在');
        try {
          await lstat(join(dir, next));
          throw new Error("目标 Mod 已存在");
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
        }
        const destination=await safeDestination(dir,next);
        await rename(source, destination);
        if (sources[fileName]) {
          sources[next] = sources[fileName];
          delete sources[fileName];
        }
        if(locks[fileName]){locks[next]=locks[fileName];delete locks[fileName];}
        try{await this.saveSources(dir,sources);await this.saveLocks(dir,locks);}
        catch(error){
          if(sources[next]){sources[fileName]=sources[next];delete sources[next];try{await this.saveSources(dir,sources);}catch{}}
          if(locks[next]){locks[fileName]=locks[next];delete locks[next];try{await this.saveLocks(dir,locks);}catch{}}
          await rename(destination,source);throw error;
        }
        this.listCache.delete(id);
        const cached=this.fileCache.get(source);
        if(cached){const info=await lstat(destination);this.fileCache.set(destination,{...cached,stamp:`${info.size}:${info.mtimeMs}:${info.ctimeMs}:${info.ino}`});this.fileCache.delete(source);}
  }
  async remove(id: string, fileName: string): Promise<void> {
    modFile(fileName);
    return this.locked(id, () =>
      this.transaction(id, async (dir, sources) => {
        await rm(await safeDestination(dir, fileName));
        delete sources[fileName];
        const locks=await this.updateLocks(dir);delete locks[fileName];await this.saveLocks(dir,locks);
      }),
    );
  }
  async importJar(id: string, path: string): Promise<void> {
    const name = modFile(basename(path));
    if (!name.endsWith(".jar") || !(await lstat(path)).isFile())
      throw new Error("请选择普通 JAR 文件");
    return this.locked(id, () =>
      this.transaction(id, async (dir) => {
        if (
          (await readdir(dir)).some(
            (existing) => fileKey(existing.replace(/\.(?:zhumeng|disabled|old)$/i, "")) === fileKey(name),
          )
        )
          throw new Error("Mod 已存在");
        await copyFile(path, join(dir, name));
      }),
    );
  }
  async batch(id: string, action: ModBatchAction, items: ModBatchItem[], context?: TaskContext): Promise<ModBatchResult[]> {
    validateBatch(action, items);
    const results: ModBatchResult[] = [];
    // Per-item publication intentionally preserves independently completed items.
    for (const item of items) {
      if (context?.signal.aborted) {
        results.push({fileName:item.fileName,status:"skipped",error:"已取消"});
        continue;
      }
      try {
        await this.locked(id, async () => {
          if(action==='enable'||action==='disable'){
            await this.toggleUnlocked(id,item.fileName,action==='enable',item.sha1);
            return;
          }
          const current = (await this.listUnlocked(id)).find(m => m.fileName === item.fileName);
          if (!current || current.sha1 !== item.sha1) throw new Error("Mod 已发生变化，请刷新后重新选择");
          if (action === "update") {
            if (current.updateLocked) throw new Error("此 Mod 已锁定更新，请先解除锁定");
            if (!context || !item.versionId || !current.projectId) throw new Error("缺少可验证的更新来源");
            const version = await this.modrinth.version(item.versionId, context.signal);
            if (version.project_id !== current.projectId) throw new Error("更新项目不匹配");
            await this.installInto(id, item.versionId, context);
          } else await this.transaction(id, async (dir, sources) => {
            const path = await safeDestination(dir, item.fileName);
            if (createHash("sha1").update(await readFile(path)).digest("hex") !== item.sha1) throw new Error("Mod 已发生变化，请刷新后重新选择");
            if (action === "remove") {
              await rm(path); delete sources[item.fileName]; const locks=await this.updateLocks(dir);delete locks[item.fileName];await this.saveLocks(dir,locks); return;
            }
            const next = toggleName(item.fileName,action==='enable');
            if (next === item.fileName) return;
            if ((await readdir(dir)).some(n => n!==item.fileName && fileKey(enabledName(n)) === fileKey(enabledName(next)))) throw new Error("目标 Mod 已存在");
            await rename(path, join(dir, next));
            if (sources[item.fileName]) {sources[next] = sources[item.fileName]; delete sources[item.fileName];}
            const locks=await this.updateLocks(dir);if(locks[item.fileName]){locks[next]=locks[item.fileName];delete locks[item.fileName];await this.saveLocks(dir,locks);}
          }, context?.signal);
        });
        results.push({fileName:item.fileName,status:"completed"});
      } catch (error) {
        results.push({fileName:item.fileName,status:context?.signal.aborted ? "skipped" : "failed",error:error instanceof Error ? error.message : String(error)});
      }
      context?.report(results.length / items.length);
    }
    return results;
  }
  private batchResults = new Map<string, ModBatchResult[]>();
  startBatchUpdate(id: string, items: ModBatchItem[]): string {
    validateBatch("update", items);
    const reviewed = items.map(item => ({...item}));
    const completed = new Set<string>();
    // A retried historical task can be invoked more than once. Serialize this family's
    // attempts so an overlapping retry cannot replay an already published item.
    let priorAttempt: Promise<unknown> = Promise.resolve();
    return this.tasks.start("批量更新 Mod", context => {
      const attempt = priorAttempt.catch(() => {}).then(async () => {
        if (!context.taskId) throw new Error("缺少任务执行标识");
        const pending = reviewed.filter(item => !completed.has(item.fileName));
        const actual = pending.length ? await this.batch(id, "update", pending, context) : [];
        for (const result of actual) if (result.status === "completed") completed.add(result.fileName);
        const results: ModBatchResult[] = reviewed.map(item =>
          actual.find(result => result.fileName === item.fileName) ??
          {fileName:item.fileName,status:"skipped",reason:"previously-completed"});
        // Each execution owns an immutable report under its actual TaskService ID.
        this.batchResults.set(context.taskId, results.map(result => ({...result})));
        if (context.signal.aborted) throw new Error("批量更新已取消");
        if (results.some(result => result.status !== "completed" && result.reason !== "previously-completed"))
          throw new Error("部分 Mod 更新失败，请查看逐项结果");
        return results;
      });
      priorAttempt = attempt;
      return attempt;
    });
  }

  batchResult(taskId: string): ModBatchResult[] | null {
    return this.batchResults.get(taskId)?.map(r => ({...r})) ?? null;
  }
  async importMany(id: string, paths: string[]): Promise<ModBatchResult[]> {
    if (!Array.isArray(paths) || !paths.length || paths.length > 200) throw new Error("请选择 1 至 200 个文件");
    const results: ModBatchResult[] = [];
    for (const path of paths) {
      try {await this.importJar(id,path); results.push({fileName:basename(path),status:"completed"});}
      catch(error) {results.push({fileName:basename(path),status:"failed",error:error instanceof Error ? error.message : String(error)});}
    }
    return results;
  }
  async checkUpdates(id: string): Promise<ModUpdate[]> {
    return (await this.checkUpdatesDetailed(id)).updates;
  }
  async identify(id:string, items:ModIdentificationItem[], signal?:AbortSignal):Promise<{scope:string;results:ModIdentificationResult[]}> {
    validateBatch('enable', items);
    const reviewed=items.map(item=>({...item}));
    const results:ModIdentificationResult[]=[];
    for(const item of reviewed) {
      if(signal?.aborted) {results.push({fileName:item.fileName,status:'cancelled',error:'已取消'});continue;}
      try {
        const result=await (async ():Promise<ModIdentificationResult>=>{
          const current=(await this.list(id)).find(mod=>mod.fileName===item.fileName);
          if(!current || current.sha1!==item.sha1.toLowerCase()) throw new Error('Mod 已发生变化，请刷新后重新选择');
          if(current.projectId) return {fileName:item.fileName,status:'trusted',projectId:current.projectId,versionId:current.versionId};
          const identifier=this.identifier??=new HashModIdentifier(this.network.restricted(['api.modrinth.com']));
          let version:ContentVersion|null=null;
          let modrinthStatus:ModIdentificationSourceStatus='unmatched';
          let curseforgeStatus:ModIdentificationSourceStatus='skipped';
          const errors:string[]=[];
          try {
            version=await identifier.lookup(current.sha1,signal);
            modrinthStatus=version?'identified':'unmatched';
          } catch(error) {
            signal?.throwIfAborted();
            modrinthStatus='failed';
            errors.push(`Modrinth：${error instanceof Error?error.message:'查询失败'}`);
          }
          // Query CurseForge only after the exact SHA-1 lookup misses. The user-facing
          // confirmation explains this scope; only the normalized integer fingerprint
          // and one user-owned API key header reach CurseForge.
          if(!version) {
            if(!this.curseforgeIdentifier) {
              curseforgeStatus='unavailable';
              errors.push('CurseForge 指纹识别未初始化');
            } else {
              try {
                if(!await this.curseforgeIdentifier.configured()) {
                  curseforgeStatus='unavailable';
                  errors.push('CurseForge 未配置用户 API Key');
                } else {
                  const path=await safeDestination(await this.directory(id),item.fileName), info=await lstat(path);
                  if(!info.isFile()) throw new Error('Mod 不是普通文件');
                  version=await this.curseforgeIdentifier.lookup(path,info.size,current.sha1,signal);
                  curseforgeStatus=version?'identified':'unmatched';
                }
              } catch(error) {
                signal?.throwIfAborted();
                curseforgeStatus='failed';
                errors.push(`CurseForge：${error instanceof Error?error.message:'指纹查询失败'}`);
              }
            }
          }
          if(!version) {
            const failed=modrinthStatus==='failed'||curseforgeStatus==='failed';
            return {fileName:item.fileName,status:failed?'failed':'unmatched',sources:{modrinth:modrinthStatus,curseforge:curseforgeStatus},...(errors.length?{error:errors.join('；')}:{})};
          }
          const matchedVersion=version;
          await this.locked(id,async()=>{
            signal?.throwIfAborted();
            const dir=await this.directory(id),sources=await this.sources(dir);
            const path=await safeDestination(dir,item.fileName);
            const bytes=await readFile(path);
            if(createHash('sha1').update(bytes).digest('hex')!==current.sha1) throw new Error('Mod 已发生变化，请刷新后重新选择');
            const file=matchedVersion.files.find(file=>file.hashes.sha1===current.sha1);
            if(!file || file.size!==bytes.length) throw new Error('官方文件大小与本地不匹配');
            // Never replace an association that became trusted while the request ran.
            if(sources[item.fileName]?.sha1===current.sha1) throw new Error('来源记录已变化，请刷新后重试');
            sources[item.fileName]={projectId:matchedVersion.project_id,versionId:matchedVersion.id,sha1:current.sha1,fileSize:file.size,...(file.url?{downloads:[file.url]}:{})};
            await this.saveSources(dir,sources);
            this.listCache.delete(id);
          });
          return {fileName:item.fileName,status:'identified',projectId:matchedVersion.project_id,versionId:matchedVersion.id,sources:{modrinth:modrinthStatus,curseforge:curseforgeStatus}};
        })();
        results.push(result);
      } catch(error) {results.push({fileName:item.fileName,status:signal?.aborted?'cancelled':'failed',error:error instanceof Error?error.message:String(error)});}
    }
    return {scope:identificationScope,results};
  }
  async checkUpdatesDetailed(id: string): Promise<ModUpdateCheck> {
    const instance = await this.instances.get(id);
    const result: ModUpdateCheck = {updates:[], errors:[]};
    for (const mod of await this.list(id)) {
      if (!mod.projectId || !mod.versionId) continue;
      try {
        const versions = await this.modrinth.versions(mod.projectId, {
          minecraft: instance.minecraft, loader: instance.loader?.kind,
        });
        const latest = versions[0], current = versions.find(v => v.id === mod.versionId);
        if (latest && latest.id !== mod.versionId && (!current || latest.date_published > current.date_published))
          result.updates.push({fileName:mod.fileName,projectId:mod.projectId,currentVersionId:mod.versionId,version:latest});
      } catch(error) {result.errors.push({fileName:mod.fileName,error:error instanceof Error ? error.message : String(error)});}
    }
    return result;
  }
  async setUpdateLock(id:string,fileName:string,locked:boolean,expectedSha1:string):Promise<void> {
    const name=modFile(fileName);
    if(typeof locked!=="boolean"||!/^[a-f0-9]{40}$/i.test(expectedSha1)) throw new Error("无效 Mod 锁定参数");
    await this.locked(id,async()=>{
      const current=(await this.listUnlocked(id)).find(mod=>mod.fileName===name);
      if(!current||current.sha1.toLowerCase()!==expectedSha1.toLowerCase()) throw new Error("Mod 已变化，请刷新列表后重试");
      const dir=await this.directory(id),locks=await this.updateLocks(dir);
      if(locked) locks[name]=current.sha1.toLowerCase(); else delete locks[name];
      await this.saveLocks(dir,locks);
      this.listCache.delete(id);
    });
  }
  async setUpdateLocks(id:string,items:ModBatchItem[],locked:boolean):Promise<void>{
    if(typeof locked!=="boolean")throw new Error("无效 Mod 更新锁参数");
    validateBatch("enable",items);
    await this.locked(id,async()=>{
      const current=await this.listUnlocked(id),locks=await this.updateLocks(await this.directory(id));
      for(const item of items){const mod=current.find(entry=>entry.fileName===item.fileName);if(!mod||mod.sha1.toLowerCase()!==item.sha1.toLowerCase())throw new Error(`Mod 已变化，请刷新列表后重试：${item.fileName}`);}
      for(const item of items){if(locked)locks[item.fileName]=item.sha1.toLowerCase();else delete locks[item.fileName];}
      await this.saveLocks(await this.directory(id),locks);this.listCache.delete(id);
    });
  }
}
export function validateBatch(action: ModBatchAction, items: ModBatchItem[]): void {
  if (!["enable","disable","remove","update"].includes(action) || !Array.isArray(items) || !items.length || items.length > 200) throw new Error("批量操作须选择 1 至 200 个 Mod");
  const seen = new Set<string>();
  for (const item of items) {
    if (!item || typeof item !== "object" || Object.keys(item).some(k => !["fileName","sha1","versionId"].includes(k)) || typeof item.fileName !== "string" || typeof item.sha1 !== "string" || !/^[a-f0-9]{40}$/i.test(item.sha1)) throw new Error("无效 Mod 快照");
    modFile(item.fileName);
    const key = fileKey(item.fileName);
    if (seen.has(key)) throw new Error("重复 Mod 文件名");
    seen.add(key);
    if (action === "update" && (typeof item.versionId !== "string" || !item.versionId || item.versionId.length > 200 || /[\x00-\x1f]/.test(item.versionId))) throw new Error("无效更新版本");
    if (action !== "update" && item.versionId !== undefined) throw new Error("无效参数字段");
  }
}
