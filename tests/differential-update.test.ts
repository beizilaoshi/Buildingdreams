import { it,expect } from 'vitest';
import { mkdtemp,mkdir,readFile,writeFile,readdir,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { chunkBytes,hashBytes,type UpdateManifest,type UpdateFile } from '../src/shared/update-chunks';
import { DifferentialUpdater,parseUpdateManifest,validUpdatePath } from '../src/main/services/differential-update';
import { NetworkService } from '../src/main/services/network';
function file(path:string,bytes:Buffer):UpdateFile{const sha256=hashBytes(bytes);return {path,size:bytes.length,sha256,url:`https://github.com/beizilaoshi/Buildingdreams/releases/download/v0.0.2/Buildingdreams-${sha256}.bin`,chunks:chunkBytes(bytes).map(({size,sha256})=>({size,sha256}))};}
it('rejects traversal, Windows aliases, path collisions and foreign update files',()=>{
 for(const p of ['../bad','C:/bad','a\\b','a//b','a/../b','CON.txt','x.','x ','a:b','%2e%2e/x'])expect(validUpdatePath(p)).toBe(false);
 const files=[file('筑梦启动器.exe',Buffer.from('exe')),file('resources/app.asar',Buffer.from('app'))];
 const manifest={schema:1,version:'0.0.2',platform:'win32',arch:'x64',files};expect(parseUpdateManifest(manifest,'0.0.2')).toEqual(manifest);
 expect(()=>parseUpdateManifest({...manifest,files:[...files,{...files[0],path:'resources'}]},'0.0.2')).toThrow();
 expect(()=>parseUpdateManifest({...manifest,files:files.map(f=>({...f,url:'https://evil.test/file'}))},'0.0.2')).toThrow();
 expect(()=>parseUpdateManifest({...manifest,files:[...files,{...files[0],path:'RESOURCES/APP.ASAR'}]},'0.0.2')).toThrow();
});
async function fixture(mode='ok'){
 const base=await mkdtemp(join(tmpdir(),'zhumeng-delta-')),root=join(base,'app'),cache=join(base,'cache');await mkdir(join(root,'resources'),{recursive:true});
 const before=randomBytes(3*1024*1024),after=Buffer.concat([before.subarray(0,1024*1024),Buffer.from('new release data'),before.subarray(1024*1024)]),exe=Buffer.from('unchanged executable');
 await writeFile(join(root,'resources/app.asar'),before);await writeFile(join(root,'筑梦启动器.exe'),exe);
 const files=[file('筑梦启动器.exe',exe),file('resources/app.asar',after)],manifest:UpdateManifest={schema:1,version:'0.0.2',platform:'win32',arch:'x64',files};const requests:string[]=[];
 const network=new NetworkService({fetch:async(input,options)=>{
  const url=String(input);if(url.endsWith('update.json'))return new Response(JSON.stringify(manifest));
  const bytes=url.includes(files[1].sha256)?after:exe;const range=(options?.headers as any)?.Range;
  if(!range&&url.startsWith('https://github.com/'))return new Response(null,{status:302,headers:{location:`https://release-assets.githubusercontent.com/${url.split('/').pop()}?signed=test`}});
  if(!range)return new Response(bytes);
  requests.push(range);const [,start,end]=/^bytes=(\d+)-(\d+)$/.exec(range)!;
  const chunk=mode==='corrupt'?Buffer.alloc(Number(end)-Number(start)+1):bytes.subarray(Number(start),Number(end)+1);
  return new Response(chunk,{status:206,headers:{'content-range':`bytes ${start}-${end}/${bytes.length}`}});
 }});
 return {base,root,cache,before,after,requests,updater:new DifferentialUpdater(root,cache,true,network)};
}
it('reuses shifted blocks, resolves asset redirects, verifies new bytes and leaves live files untouched',async()=>{
 const f=await fixture();try{
 const state=await f.updater.prepare('https://github.com/beizilaoshi/Buildingdreams/releases/download/v0.0.2/update.json','0.0.2');expect(state.state).toBe('ready');expect(state.reusedBytes).toBeGreaterThan(1024*1024);expect(state.downloadedBytes).toBeLessThan(f.after.length);expect(f.requests.length).toBeGreaterThan(0);
 const prepared=await f.updater.takePrepared();expect(prepared.files.map(f=>f.path)).toEqual(['resources/app.asar']);expect(hashBytes(await readFile(join(prepared.stage,'payload/resources/app.asar')))).toBe(hashBytes(f.after));expect(hashBytes(await readFile(join(f.root,'resources/app.asar')))).toBe(hashBytes(f.before));
 await writeFile(join(prepared.stage,'payload/resources/app.asar'),'tampered');await expect(f.updater.takePrepared()).rejects.toThrow('发生变化');
 }finally{await rm(f.base,{recursive:true,force:true});}
});
it('rejects corrupt chunks and cleans staging without changing the installed application',async()=>{
 const f=await fixture('corrupt');try{expect((await f.updater.prepare('https://github.com/beizilaoshi/Buildingdreams/releases/download/v0.0.2/update.json','0.0.2')).state).toBe('error');expect(hashBytes(await readFile(join(f.root,'resources/app.asar')))).toBe(hashBytes(f.before));expect(await readdir(f.cache)).toEqual([]);}finally{await rm(f.base,{recursive:true,force:true});}
});
