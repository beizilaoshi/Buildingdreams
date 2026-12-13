import { it } from 'vitest';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { NetworkService } from '../src/main/services/network';
import { modMetadata } from '../src/main/services/mod-metadata';
import { download, DefaultRangePolicy } from '@xmcl/file-transfer';
const require = createRequire(import.meta.url);
const exec = promisify(execFile);
it('compares engines on identical payloads and real local Mod icons', async () => {
 const root=await mkdtemp(join(tmpdir(),'zhumeng-perf-'));await mkdir('.perf-tools',{recursive:true});
 const report:any={date:new Date().toISOString(),root,downloads:[],icons:[]};
 const payload=Buffer.alloc(16*1024*1024,73),sha1=createHash('sha1').update(payload).digest('hex');
 let scenario='bandwidth',requests=0;
 const server=createServer((req,res)=>{
  requests++;const range=req.headers.range?.match(/bytes=(\d+)-(\d*)/);let start=Number(range?.[1]??0),end=range?.[2]?Number(range[2]):payload.length-1;
  res.writeHead(range?206:200,{'Accept-Ranges':'bytes','Content-Length':end-start+1,'ETag':'"fixture-v1"',...(range?{'Content-Range':`bytes ${start}-${end}/${payload.length}`}:{})});
  if(req.method==='HEAD'){res.end();return;}
  const chunk=64*1024;let offset=start;
  const tick=()=>{if(res.destroyed)return;if(offset>end){res.end();return;} const next=Math.min(end+1,offset+chunk);res.write(payload.subarray(offset,next));offset=next;setTimeout(tick,scenario==='bandwidth'?4:0);};tick();
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const url=`http://127.0.0.1:${(server.address() as any).port}/file`;
 const aria=resolve('vendor/aria2/aria2c.exe');
 const engines:any={current:async(path:string,u:string,size:number,hash:string)=>new NetworkService({allowHttpLocalhost:true,retries:0,idleTimeoutMs:20000}).download(root,{url:u,path,size,sha1:hash},{signal:AbortSignal.timeout(45000),report(){}}),xmcl:async(path:string,u:string,size:number,hash:string)=>download({url:u,destination:join(root,path),expectedTotal:size,rangePolicy:new DefaultRangePolicy(2*1024*1024,4),validator:{algorithm:'sha1',hash},abortSignal:AbortSignal.timeout(45000)}),aria2:async(path:string,u:string)=>exec(aria,['--no-conf','--console-log-level=error','--summary-interval=0','--max-tries=2','--timeout=20','--split=4','--max-connection-per-server=4','--min-split-size=1M','--file-allocation=none','--dir='+root,'--out='+path,u],{timeout:45000,windowsHide:true})};
 try{
 for(scenario of ['bandwidth','unthrottled'])for(let round=0;round<3;round++)for(const name of Object.keys(engines).sort(()=>Math.random()-.5)){
  const path=`${scenario}-${name}-${round}.bin`,at=performance.now();requests=0;
  try{await engines[name](path,url,payload.length,sha1);const data=await readFile(join(root,path));report.downloads.push({scenario,name,round,ms:Math.round(performance.now()-at),requests,valid:createHash('sha1').update(data).digest('hex')===sha1});}catch(e){report.downloads.push({scenario,name,error:String(e)});}
 }
 // Real CDN, identical immutable artifact, with validation for every engine.
 try{const response=await fetch('https://api.modrinth.com/v2/project/sodium/version',{signal:AbortSignal.timeout(15000)});const versions:any=await response.json();const f=versions[0].files.find((x:any)=>x.primary)??versions[0].files[0];
 for(let round=0;round<2;round++)for(const name of Object.keys(engines).sort(()=>Math.random()-.5)){const path=`cdn-${name}-${round}.jar`,at=performance.now();try{await engines[name](path,f.url,f.size,f.hashes.sha1);report.downloads.push({scenario:'modrinth-cdn',name,round,ms:Math.round(performance.now()-at),valid:createHash('sha1').update(await readFile(join(root,path))).digest('hex')===f.hashes.sha1});}catch(e){report.downloads.push({scenario:'modrinth-cdn',name,error:String(e)});}}
 }catch(e){report.cdnError=String(e);}
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
 const source=await readFile('src/main/services/mod-metadata.ts','utf8');
 const esbuild=require('esbuild');
 esbuild.buildSync({stdin:{contents:source,resolveDir:resolve('src/main/services'),loader:'ts'},outfile:resolve('.perf-tools/metadata.cjs'),bundle:true,platform:'node',format:'cjs',packages:'external'});
 await writeFile('.perf-tools/icon-worker.cjs',`const {readMetadata}=require('./metadata.cjs');module.exports=path=>readMetadata(path);`);
 const {readMetadata}=require(resolve('.perf-tools/metadata.cjs'));
 const Piscina=require('piscina');
 const folder='D:/桌面/.minecraft/versions/乌托邦探险之旅3.5.1fix/mods';
 const paths=(await readdir(folder)).filter(x=>/\.jar$/i.test(x)).map(x=>join(folder,x));
 report.sampleMods=paths.length;
 const pool=new Piscina({filename:resolve('.perf-tools/icon-worker.cjs'),minThreads:4,maxThreads:4});
 try{for(const mode of ['current-8','current-16','piscina-4','current-8-repeat','piscina-4-repeat','cache-first','cache-warm']){
 const delay=monitorEventLoopDelay({resolution:10});delay.enable();let cursor=0,icons=0,warnings=0,firstIcon:number|undefined;const at=performance.now();
 await Promise.all(Array.from({length:mode.startsWith('piscina')?4:mode==='current-16'?16:8},async()=>{while(cursor<paths.length){const path=paths[cursor++];const m=mode.startsWith('piscina')?await pool.run(path):mode.startsWith('cache')?await modMetadata(path):await readMetadata(path);if(m.icon){icons++;firstIcon??=Math.round(performance.now()-at);}if(m.parseWarning)warnings++;}}));
 delay.disable();report.icons.push({mode,ms:Math.round(performance.now()-at),firstIconMs:firstIcon,icons,warnings,eventLoopMaxMs:Math.round(delay.max/1e6)});
 }}finally{await pool.destroy();}
 await mkdir('docs/performance',{recursive:true});await writeFile('docs/performance/comparison-results.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
},240000);
