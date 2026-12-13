import { readFile, writeFile, mkdir, mkdtemp, open, rm, lstat,statfs } from 'node:fs/promises';
import { dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { chunkBytes, hashBytes, type UpdateFile, type UpdateManifest } from '../../shared/update-chunks';
import { NetworkService, safeDestination } from './network';
import type { DifferentialUpdateStatus } from '../../shared/types';

const releasePrefix='https://github.com/beizilaoshi/Buildingdreams/releases/download/';
const validHash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function validUpdatePath(path:unknown):path is string{
 return typeof path==='string'&&path.length<240&&!path.includes('\\')&&!path.includes(':')&&!path.includes('%')&&!/[\x00-\x1f]/.test(path)&&!isAbsolute(path)&&path.split('/').every(p=>!!p&&p!=='.'&&p!=='..'&&!/[ .]$/.test(p)&&!/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(p))&&path!=='.zhumeng-update-files.json';
}
export function parseUpdateManifest(raw:unknown,version:string):UpdateManifest{
 const m=raw as UpdateManifest;if(!m||m.schema!==1||m.version!==version||m.platform!=='win32'||m.arch!=='x64'||!Array.isArray(m.files)||m.files.length<1||m.files.length>2000)throw Error('差量更新清单无效');
 const names=new Set<string>();let total=0;
 for(const f of m.files){
  if(!f||!validUpdatePath(f.path)||names.has(f.path.toLowerCase())||!Number.isSafeInteger(f.size)||f.size<0||f.size>512*1024*1024||!validHash(f.sha256)||!Array.isArray(f.chunks)||f.chunks.length>8192)throw Error('差量更新文件无效');
  names.add(f.path.toLowerCase());total+=f.size;
  const url=new URL(f.url);if(url.href!==f.url||url.username||url.password||url.search||url.hash||!f.url.startsWith(releasePrefix)||!new RegExp('^'+releasePrefix.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[A-Za-z0-9.+_-]+/Buildingdreams-'+f.sha256+'\\.bin$').test(f.url))throw Error('差量更新来源无效');
  let size=0;for(const c of f.chunks){if(!c||!validHash(c.sha256)||!Number.isSafeInteger(c.size)||c.size<1||c.size>1048576)throw Error('差量更新数据块无效');size+=c.size;}
  if(size!==f.size)throw Error('差量更新数据块大小不符');
 }
 if(total>2*1024*1024*1024||!names.has('resources/app.asar')||!names.has('筑梦启动器.exe'))throw Error('差量更新内容不完整');
 // A file cannot also be the parent directory of another file.
 for(const name of names)for(let p=dirname(name).replaceAll('\\','/');p!=='.';p=dirname(p).replaceAll('\\','/'))if(names.has(p))throw Error('更新路径冲突');
 return m;
}
export interface PreparedUpdate { stage:string; files:UpdateFile[]; version:string }
export class DifferentialUpdater{
 private state:DifferentialUpdateStatus;private controller?:AbortController;private prepared?:PreparedUpdate;private flight?:Promise<DifferentialUpdateStatus>;
 private resolved=new Map<string,string>();
 constructor(private root:string,private cache:string,supported:boolean,private network=new NetworkService({allowedHosts:['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']})){
  this.state={supported,state:'idle',downloadedBytes:0,reusedBytes:0,totalBytes:0};
 }
 read(){return structuredClone(this.state);}
 cancel(){this.controller?.abort(new Error('已取消差量更新'));}
 prepare(url:string,version:string):Promise<DifferentialUpdateStatus>{
  if(!this.state.supported)throw Error('单文件自解压版不支持原地差量更新，请使用解压即用版');
  if(this.flight)return this.flight;
  this.flight=this.run(url,version).finally(()=>{this.flight=undefined;this.controller=undefined;});return this.flight;
 }
 private async run(url:string,version:string){
  const controller=this.controller=new AbortController();let stage:string|undefined;
  this.prepared=undefined;this.resolved.clear();this.state={supported:true,state:'planning',version,downloadedBytes:0,reusedBytes:0,totalBytes:0};
  try{
   // Check write permission before a potentially large download.
   const probe=await mkdtemp(join(this.root,'.zhumeng-write-'));await rm(probe,{recursive:true,force:true});
   const manifest=parseUpdateManifest(await this.network.json(url,controller.signal),version);
   const bytes=manifest.files.reduce((n,f)=>n+f.size,0);
   const cache=await this.chooseCache(bytes*2+64*1024*1024);
   stage=await mkdtemp(join(cache,'update-'));await mkdir(join(stage,'payload'));
   this.state.totalBytes=manifest.files.reduce((n,f)=>n+f.size,0);this.state.state='downloading';
   const changed:UpdateFile[]=[];
   for(const file of manifest.files){
    controller.signal.throwIfAborted();const installed=await safeDestination(this.root,file.path);let old:Buffer=Buffer.alloc(0);
    try{const info=await lstat(installed);if(!info.isFile()||info.nlink!==1||info.size>512*1024*1024)throw Error('本地更新文件无效');old=await readFile(installed);}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
    if(old.length===file.size&&hashBytes(old)===file.sha256){this.state.reusedBytes+=file.size;continue;}
    const index=new Map(chunkBytes(old).map(c=>[c.sha256,c]));
    const output=await safeDestination(join(stage,'payload'),file.path);await mkdir(dirname(output),{recursive:true});const handle=await open(output,'wx');
    try{let offset=0;for(const chunk of file.chunks){
     controller.signal.throwIfAborted();const existing=index.get(chunk.sha256);let bytes:Uint8Array;
     if(existing?.size===chunk.size){bytes=old.subarray(existing.offset,existing.offset+existing.size);this.state.reusedBytes+=chunk.size;}
     else{bytes=await this.range(file,offset,chunk.size,controller.signal);if(hashBytes(bytes)!==chunk.sha256)throw Error('差量数据块校验失败');this.state.downloadedBytes+=bytes.length;}
     let written=0;while(written<bytes.length){const result=await handle.write(bytes,written,bytes.length-written,offset+written);if(!result.bytesWritten)throw Error('差量更新写入失败');written+=result.bytesWritten;}offset+=chunk.size;
    }}finally{await handle.close();}
    if(hashBytes(await readFile(output))!==file.sha256)throw Error('差量更新文件校验失败');changed.push(file);
   }
   controller.signal.throwIfAborted();await writeFile(join(stage,'manifest.json'),JSON.stringify(manifest));
   this.prepared={stage,files:changed,version};this.state.state='ready';
  }catch(error){if(stage)await rm(stage,{recursive:true,force:true}).catch(()=>{});this.state.state='error';this.state.error=error instanceof Error?error.message:String(error);}
  return this.read();
 }
 private async chooseCache(required:number):Promise<string>{
  for(const directory of [this.cache,join(this.root,'.zhumeng-updates')]){
   try{await mkdir(directory,{recursive:true});const space=await statfs(directory);if(space.bavail*space.bsize<required)continue;const probe=await mkdtemp(join(directory,'probe-'));await rm(probe,{recursive:true,force:true});return directory;}catch{}
  }
  throw Error('更新缓存所在磁盘空间不足或不可写，请腾出空间后重试');
 }
 private async range(file:UpdateFile,start:number,size:number,signal:AbortSignal):Promise<Uint8Array>{
  let url=this.resolved.get(file.url);if(!url){url=await this.network.resolveDownloadUrl(file.url,signal);this.resolved.set(file.url,url);}
  const response=await this.network.response(url,signal,{Range:`bytes=${start}-${start+size-1}`});
  const full=response.status===200&&start===0&&size===file.size;
  if(!full&&(response.status!==206||response.headers.get('content-range')!==`bytes ${start}-${start+size-1}/${file.size}`)){await response.body?.cancel();throw Error('更新服务器不支持差量下载，请下载完整版本');}
  const reader=response.body?.getReader();if(!reader)throw Error('差量更新响应为空');let length=0;const parts:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>size)throw Error('差量更新数据超限');parts.push(value);}if(length!==size)throw Error('差量更新数据不完整');return Buffer.concat(parts);}finally{await reader.cancel().catch(()=>{});}
 }
 async takePrepared():Promise<PreparedUpdate>{
  if(!this.prepared||this.state.state!=='ready')throw Error('请先下载并校验更新');
  // Recheck staged bytes before handing them to an external apply process.
  for(const f of this.prepared.files)if(hashBytes(await readFile(await safeDestination(join(this.prepared.stage,'payload'),f.path)))!==f.sha256)throw Error('更新暂存文件发生变化，请重新下载');
  return structuredClone(this.prepared);
 }
}
