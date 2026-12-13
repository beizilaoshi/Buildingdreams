import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { lstat, rm, rename } from 'node:fs/promises';
import { join, dirname, basename, relative, resolve } from 'node:path';
import type { DownloadSpec } from './network';
import type { TaskContext } from './tasks';

const acceleratedHosts=new Set(['piston-data.mojang.com','launcher.mojang.com','libraries.minecraft.net','resources.download.minecraft.net']);
export function canAccelerateDownload(spec:DownloadSpec):boolean {
  try { const url=new URL(spec.url);return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&acceleratedHosts.has(url.hostname)&&Number.isSafeInteger(spec.size)&&spec.size!>=8*1024*1024&&!!(spec.sha1||spec.sha256); } catch{return false;}
}
function executable():string|undefined{
  if(process.platform!=='win32'||process.arch!=='x64')return;
  const resources=(process as NodeJS.Process & {resourcesPath?:string}).resourcesPath;
  return [resources&&join(resources,'aria2','aria2c.exe'),resolve(__dirname,'../../../vendor/aria2/aria2c.exe')].find((file):file is string=>!!file&&existsSync(file));
}
export async function acceleratedDownload(root:string,spec:DownloadSpec,target:string,context:TaskContext,check:(root:string,path:string)=>Promise<string>,unlimited:()=>boolean):Promise<boolean>{
 const exe=executable();if(!exe||!canAccelerateDownload(spec))return false;
 const partial=target+'.'+randomUUID()+'.accelerated';await check(root,relative(root,partial));
 const started=Date.now();let timer:ReturnType<typeof setInterval>|undefined;
 try{
  // Only selected public artifact endpoints enter this engine; no account credentials are passed.
  // Unsupported endpoints fall back to the launcher's validated HTTP transport.
  await new Promise<void>((resolve,reject)=>{
   const child=execFile(exe,['--no-conf','--console-log-level=error','--summary-interval=1','--enable-color=false','--human-readable=false','--max-tries=1','--timeout=20','--connect-timeout=10','--split=4','--max-connection-per-server=4','--min-split-size=2M','--file-allocation=none','--auto-file-renaming=false','--allow-overwrite=false','--check-certificate=true','--user-agent=ZhumengLauncher/0.1.0','--checksum='+(spec.sha256?'sha-256='+spec.sha256:'sha-1='+spec.sha1),'--dir='+dirname(partial),'--out='+basename(partial),spec.url],{windowsHide:true,signal:context.signal,timeout:120000,maxBuffer:64*1024},error=>error?reject(error):resolve());
   // aria2 preallocates the logical file length; file size is not download progress.
   child.stdout?.on('data',chunk=>{const text=String(chunk),progress=/(\d+)B\/(\d+)B/.exec(text),speed=/DL:(\d+)B/.exec(text);if(progress)context.report(Math.min(.99,Number(progress[1])/spec.size!),speed?Number(speed[1]):undefined);});
   timer=setInterval(()=>{if(!unlimited())child.kill();},250);timer.unref();
  });
  context.signal.throwIfAborted();
  const info=await lstat(partial);if(!info.isFile()||info.nlink!==1||info.size!==spec.size)throw Error('下载大小校验失败');
  const sha1=createHash('sha1'),sha256=createHash('sha256');for await(const bytes of createReadStream(partial,{signal:context.signal})){sha1.update(bytes);sha256.update(bytes);}
  if(spec.sha1&&sha1.digest('hex')!==spec.sha1.toLowerCase()||spec.sha256&&sha256.digest('hex')!==spec.sha256.toLowerCase())throw Error('下载校验失败');
  await check(root,spec.path);context.signal.throwIfAborted();await rename(partial,target);
  context.report(1,spec.size!*1000/Math.max(1,Date.now()-started));return true;
 }catch(error){context.signal.throwIfAborted();return false;}
 finally{if(timer)clearInterval(timer);await rm(partial,{force:true}).catch(()=>{});await rm(partial+'.aria2',{force:true}).catch(()=>{});}
}
