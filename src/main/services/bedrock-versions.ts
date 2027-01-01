import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, open, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { BedrockBuild, BedrockInstance } from '../../shared/types';
import { NetworkService, safeDestination } from './network';
import type { TaskContext, TaskService } from './tasks';

// Pinned upstream Windows CLI. No PATH lookup, arbitrary executables, automatic
// upgrades, shell commands, or renderer-provided arguments.
const component = {
  url:'https://github.com/LiteLDev/LeviLauncher/releases/download/v1.1.0/LeviLauncher.exe',
  path:'LeviLauncher.exe', size:39242240,
  sha256:'2bfa5d2666096eb7a25b32d4dcc5e5a17a117c3a78a68f35c3123cb1e277cc65',
};
export function buildId(value: unknown): BedrockBuild {
  const b = value as Partial<BedrockBuild> | null;
  if (!b || typeof b.version!=='string' || !/^\d{1,5}(?:\.\d{1,5}){3}$/.test(b.version)
    || (b.channel!=='release' && b.channel!=='preview' && b.channel!=='beta')
    || (b.type!=='uwp' && b.type!=='gdk') || (b.channel==='beta' && b.type!=='uwp')
    || Object.keys(b).length!==3) throw Error('请选择明确的基岩版版本');
  return {version:b.version,channel:b.channel,type:b.type};
}
export function instanceName(b:BedrockBuild) {
  return 'ZM-'+b.channel+'-'+b.type+'-'+b.version;
}
export function readInstances(rows:unknown):BedrockInstance[] {
  if (!Array.isArray(rows)) throw Error('基岩版实例列表无效');
  const result:BedrockInstance[]=[];
  for (const row of rows) {
    if (typeof row?.name!=='string' || !row.name.startsWith('ZM-')) continue;
    const version=row.name.split('-')[3];
    let b:BedrockBuild;
    try { b=buildId({version,type:row.type,channel:row.channel}); } catch {continue;}
    // Some package metadata omits leading zeroes. Never accept another patch.
    if (row.name!==instanceName(b) || typeof row.gameVersion!=='string' ||
        !/^\d{1,5}(?:\.\d{1,5}){3}$/.test(row.gameVersion) ||
        row.gameVersion.split('.').map(Number).join('.')!==version.split('.').map(Number).join('.')) continue;
    result.push({...b,isolated:row.isolated===true,running:row.running===true});
  }
  return result;
}

export type Run = (args:string[],ctx?:TaskContext)=>Promise<unknown>;
const errors:Record<number,string>={
  3:'未找到指定的基岩版或实例，请重新获取列表。',
  4:'实例已存在或正在运行，请先关闭游戏，再刷新游戏库。',
  5:'需要基岩版授权，请在基岩版页面登录拥有游戏的微软账号。',
  6:'无法连接基岩版下载服务，请检查网络并重试。',
  8:'请检查 Windows 开发人员模式、游戏服务与相关权限。',
  9:'等待基岩版启动超时，请检查游戏窗口。',
  10:'操作已取消。',
};
export class LeviComponent {
  private readonly dir:string;
  private profile?:Promise<NodeJS.ProcessEnv>;
  constructor(private root:string, private installRoot:()=>string) {this.dir=join(root,'bedrock','levi-1.1.0');}
  // Keep this launcher's accounts and instances separate from a standalone
  // LeviLauncher installation. Persist the initial library even if drive space changes.
  private async environment() {
    const local=join(this.root,'bedrock','local');
    const roaming=join(this.root,'bedrock','roaming');
    const config=join(roaming,'LeviLauncher');
    await mkdir(config,{recursive:true});
    await mkdir(local,{recursive:true});
    const location=join(this.installRoot(),'Bedrock');
    try {
      await writeFile(join(config,'config.json'),JSON.stringify({base_root:location}),{flag:'wx'});
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code!=='EEXIST') throw error;
    }
    return {...process.env,APPDATA:roaming,LOCALAPPDATA:local};
  }
  async available() {
    const exe=await safeDestination(this.dir,component.path);
    try {
      const file=await lstat(exe);
      if (!file.isFile() || file.size!==component.size) return false;
      const hash=createHash('sha256');
      for await (const chunk of createReadStream(exe)) hash.update(chunk);
      return hash.digest('hex')===component.sha256;
    } catch(error) {
      if((error as NodeJS.ErrnoException).code==='ENOENT') return false;
      throw error;
    }
  }
  async prepare(ctx:TaskContext) {
    if (process.platform!=='win32' || process.arch!=='x64') throw Error('基岩版多版本组件需要 Windows x64');
    await new NetworkService({allowedHosts:['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']})
      .download(this.dir,component,ctx);
    if (!await this.available()) throw Error('基岩版组件校验失败');
  }
  run:Run = async (args,ctx)=>{
    if (!await this.available()) throw Error('请在下载页启用基岩版多版本组件');
    const env=await (this.profile??=this.environment().catch(error=>{this.profile=undefined;throw error;}));
    const interactive=args[0]==='account' && args[1]==='login';
    let executable=join(this.dir,component.path);
    if(interactive){
      // The GUI CLI can enter WAM on an incompatible COM apartment.
      const bundled=process.resourcesPath && join(process.resourcesPath,'bedrock-login','login.exe');
      executable=bundled && await lstat(bundled).then(f=>f.isFile(),()=>false)
        ? bundled : resolve(__dirname,'../../../tools/bedrock-login/login.exe');
      const hash=createHash('sha256');
      for await(const chunk of createReadStream(executable))hash.update(chunk);
      if(hash.digest('hex')!=='5395cf66079df1b1b5a1a09099ea71bbc7242338c5e80ae9be32f44b456d8d2c')
        throw Error('基岩版登录组件校验失败，请重新安装启动器');
    }
    ctx?.signal.throwIfAborted();
    return new Promise((resolve,reject)=>{
      const child=execFile(executable,interactive?[]:[...args,'--json','--no-input'],{
        windowsHide:true,cwd:this.dir,env,encoding:'utf8',maxBuffer:12*1024*1024,
        signal:ctx?.signal,timeout:interactive?610000:args[0]==='install'||args[1]==='install'||args[1]==='download'?0:args[0]==='instance'||args[0]==='curseforge'?30000:240000,
      },(err,out,stderr)=>{
        if (err) {
          // Do not forward raw CLI logs, account identifiers or URLs to the UI.
          const code=Number(err.code);
          const detail=(stderr+' '+out).match(/\bERR_[A-Z_0-9]{2,60}\b/)?.[0];
          const reason=/no space|not enough space|disk full/i.test(stderr)?'磁盘空间不足，请先清理安装位置。'
            : interactive && detail==='ERR_ACCOUNT_XBOX'?'Xbox 授权失败，请在 Xbox 应用确认账号可用后重试。'
            : interactive && detail==='ERR_AUTH_ACCOUNT_SELECTION'?'无法保存基岩版账号，请检查本地数据目录权限。'
            : interactive && detail==='ERR_CANCELED'?'已取消登录，已下载的安装包会保留。'
            : interactive && (err.killed||detail==='ERR_AUTH_TIMEOUT')?'登录超时，请重新选择账号。'
            : interactive?'Windows 未完成基岩版登录，请重新选择微软账号。安装包已保留。'
            : /ERR_DUPLICATE_UUID|ERR_DUPLICATE_FOLDER/.test(stderr)?'目标实例已存在相同的包，已保留原文件。'
            : /ERR_OPEN_ZIP/.test(stderr)?'无法打开附加包，请确认文件完整。'
            : args[0]==='curseforge' && (code===6 || err.killed)?'无法连接 CurseForge 基岩版服务，请稍后重试。'
            : args[0]==='curseforge' && code===3?'CurseForge 未找到该项目或文件。'
            : /ERR_UWP_DOWNLOAD_URL/.test(stderr)?'Windows Update 未返回此版本的下载地址。请稍后重试，或手动选择其他版本。'
            : /ERR_UWP_INTEGRITY/.test(stderr)?'游戏包校验失败，请重新下载。'
            : /ERR_UWP_EXTRACT|ERR_UWP_ARCHIVE/.test(stderr)?'解压基岩版失败，请检查磁盘可用空间和目录权限。'
            : /ERR_DEV_MODE_REQUIRED/i.test(stderr)?errors[8]
            : errors[code] || '基岩版组件未能完成操作，请检查游戏服务、授权与网络。';
          reject(Error(reason+'（'+(detail || '退出码 '+(code||'未知'))+'）')); return;
        }
        try {resolve(JSON.parse(out.trim()));} catch {reject(Error('基岩版组件返回了无效数据'));}
      });
      child.stdin?.end();
      child.stderr?.on('data',data=>{
        const percent=/\b(\d{1,3}(?:\.\d+)?)%/.exec(String(data));
        if (percent && ctx) ctx.report(Math.min(.98,Number(percent[1])/100));
      });
    });
  };
}

export class FixedVersions {
  private sources=new Map<string,string[]>();
  private catalog=new Map<string,BedrockBuild>();
  private pending?:Promise<BedrockBuild[]>;
  private expires=0;
  private active=new Set<string>();
  private launching=false;
  constructor(private run:Run,private tasks:TaskService) {}
  async list():Promise<BedrockBuild[]> {
    if (this.catalog.size && Date.now()<this.expires) return Array.from(this.catalog.values());
    return this.pending ??= this.load().finally(()=>{this.pending=undefined;});
  }
  private async load() {
    const rows=await this.run(['installer','search','--channel','release','--channel','preview','--channel','beta','--limit','0']);
    const catalog=new Map<string,BedrockBuild>();
    const sources=new Map<string,string[]>();
    if (Array.isArray(rows)) for (const row of rows) {
      try {
        const b=buildId({version:row.version,channel:row.channel,type:row.type});
        catalog.set(instanceName(b),b);
        if(Array.isArray(row.urls)) sources.set(instanceName(b),row.urls.filter((u:unknown)=>
          typeof u==='string' && /^https?:\/\/(?:assets[12]|d[12]|xvcf[12])\.xboxlive\.(?:com|cn)\/[a-z0-9_./%-]+\.msixvc$/i.test(u)));
      } catch { /* Skip malformed entries and unsupported channels. */ }
    }
    if (!catalog.size) throw Error('没有获取到基岩版版本，请稍后重试');
    this.catalog=catalog;
    this.sources=sources;
    this.expires=Date.now()+600000;
    return Array.from(catalog.values());
  }
  async installed() {return readInstances(await this.run(['instance','list']));}
  // In JSON mode the CLI may emit no percentage. Inspect its own cache index
  // so resumed downloads count existing bytes without inflating transfer speed.
  private async transfer(b:BedrockBuild,args:string[],ctx:TaskContext) {
    const stop=new AbortController();
    const signal=AbortSignal.any([stop.signal,ctx.signal]);
    let total:number|undefined, timer:ReturnType<typeof setTimeout>|undefined;
    let previous:number|undefined, last=Date.now(), changed=last;
    const size=async()=>{
      for(const url of (this.sources.get(instanceName(b))??[]).slice(0,5)){
        if(signal.aborted)return;
        try {
          const response=await fetch(url,{method:'HEAD',redirect:'error',credentials:'omit',
            signal:AbortSignal.any([signal,AbortSignal.timeout(3500)])});
          const n=Number(response.headers.get('content-length'));
          if(response.ok && Number.isSafeInteger(n) && n>0){ total=n;return; }
        } catch { /* The size is optional and never used to validate the installer. */ }
      }
    };
    let partial:string|undefined;
    // Windows directory listings can retain the size from before the writer
    // opened the file. Query a live handle, releasing it before the next poll.
    const sample=async()=>{
      const current=async(path:string)=>{
        const file=await open(path,'r');
        try {return (await file.stat()).size;} finally {await file.close();}
      };
      if(partial){
        try {return {size:await current(partial),state:'downloading'};}
        catch {partial=undefined;}
      }
      const rows=await this.run(['installer','list']);
      const file=Array.isArray(rows)&&rows.find(x=>x?.channel===b.channel&&x.version===b.version&&x.type===b.type);
      if(typeof file?.path==='string' && file.path.endsWith('.partial.tmp')){
        partial=file.path;
        return {size:await current(file.path).catch(()=>file.size),state:file.state};
      }
      return file;
    };
    const poll=async()=>{
      try {
        const file=await sample();
        if(signal.aborted)return;
        const bytes=file && Number.isSafeInteger(file.size) && file.size>=0 ? file.size : previous??0;
        const now=Date.now();
        const rate=previous===undefined||file?.state==='complete'?0:Math.max(0,bytes-previous)*1000/Math.max(1,now-last);
        if(bytes!==previous)changed=now;
        previous=bytes;last=now;
        const complete=file?.state==='complete';
        if(complete && bytes)total=bytes;
        const phase=complete && args[0]==='install'?'installing':complete || total && bytes>=total?'verifying':
          now-changed>10000?'waiting':bytes?'downloading':'connecting';
        ctx.report(complete ? .99 : total ? Math.min(.99,bytes/total) : 0,rate,{bytes,total,phase});
      } catch { /* A locked index must never interrupt the real transfer. */ }
      if(!signal.aborted)timer=setTimeout(poll,partial?450:900);
    };
    ctx.report(0,0,{bytes:0,phase:'connecting'});
    void size();void poll();
    try {await this.run(args,ctx);}
    finally {stop.abort();clearTimeout(timer);}
  }
  async signedIn() {
    return (await this.run(['account','status']) as {signedIn?:boolean})?.signedIn===true;
  }
  async cached():Promise<BedrockBuild[]> {
    const rows=await this.run(['installer','list']);
    if(!Array.isArray(rows)) throw Error('无法读取基岩版安装包');
    return rows.flatMap(row=>{
      if(row?.state!=='complete') return [];
      try { return [buildId({version:row.version,type:row.type,channel:row.channel})]; }
      catch {return [];}
    });
  }
  download(build:BedrockBuild):string {
    const key=instanceName(buildId(build));
    const b=this.catalog.get(key);
    if(!b) throw Error('请从基岩版列表中选择版本');
    if(this.active.has(key)) throw Error('该版本正在下载或安装');
    this.active.add(key);
    try {
      return this.tasks.start('下载基岩版 '+b.version+' · '+b.type.toUpperCase(),async ctx=>{
        await this.transfer(b,['installer','download',b.version,'--channel',b.channel,'--type',b.type],ctx);
        ctx.signal.throwIfAborted();
        if(!(await this.cached()).some(x=>instanceName(x)===key)) throw Error('安装包未下载完整，请重试续传');
      },()=>this.download(b),()=>this.active.delete(key));
    } catch(error) {this.active.delete(key);throw error;}
  }
  async login() {
    const status=await this.run(['account','login']) as {signedIn?:boolean};
    return status?.signedIn===true || this.signedIn();
  }
  install(build:BedrockBuild):string {
    const key=instanceName(buildId(build));
    const b=this.catalog.get(key);
    if (!b) throw Error('请重新从基岩版列表中选择版本');
    if (this.active.has(key)) throw Error('这个版本正在安装');
    this.active.add(key);
    try {
      return this.tasks.start('安装基岩版 '+b.version+' · '+b.type.toUpperCase(),async ctx=>{
        const exists=async()=> (await this.installed()).some(x=>instanceName(x)===key);
        if (await exists()) throw Error('已安装这个版本，请前往游戏库启动');
        ctx.signal.throwIfAborted();
        await this.transfer(b,['install',b.version,'--channel',b.channel,'--type',b.type,'--name',key],ctx);
        if (!await exists()) throw Error('未检测到匹配的基岩版实例，请刷新游戏库核对版本');
      },()=>this.install(b),()=>this.active.delete(key));
    } catch(error) {this.active.delete(key);throw error;}
  }
  async play(build:BedrockBuild,confirm:(instance:BedrockInstance)=>Promise<boolean>) {
    const key=instanceName(buildId(build));
    if (this.launching) throw Error('正在启动基岩版，请稍候');
    this.launching=true;
    try {
      const find=async()=> (await this.installed()).find(x=>instanceName(x)===key);
      const instance=await find();
      if (!instance) throw Error('本地版本不匹配，已阻止启动。请重新安装指定版本。');
      if (instance.running) throw Error('此版本已经在运行');
      if (!await confirm(instance)) return false;
      const current=await find();
      if (!current || current.running || current.isolated!==instance.isolated) throw Error('实例状态已变化，请刷新游戏库');
      await this.run(['play',key,...(build.type==='uwp'?['--yes']:[])]);
      return true;
    } finally {this.launching=false;}
  }
}
