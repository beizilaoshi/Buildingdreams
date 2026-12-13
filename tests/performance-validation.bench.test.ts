import { it } from 'vitest';
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { NetworkService } from '../src/main/services/network';
import { download, DefaultRangePolicy } from '@xmcl/file-transfer';
import { modMetadata } from '../src/main/services/mod-metadata';
import { chromium } from '@playwright/test';
it('validates large CDN, incompatible range servers, corruption and browser decoding', async()=>{
 const report=JSON.parse(await readFile('docs/performance/comparison-results.json','utf8')),root=join(report.root,'validation-'+Date.now());await mkdir(root,{recursive:true});
 const aria=resolve('vendor/aria2/aria2c.exe');
 const engines:any={current:async(path:string,url:string,size:number,sha1:string)=>new NetworkService({allowHttpLocalhost:true,retries:0,idleTimeoutMs:15000}).download(root,{url,path,size,sha1},{signal:AbortSignal.timeout(35000),report(){}}),xmcl:async(path:string,url:string,size:number,sha1:string)=>download({url,destination:join(root,path),expectedTotal:size,rangePolicy:new DefaultRangePolicy(2*1024*1024,4),validator:{algorithm:'sha1',hash:sha1},abortSignal:AbortSignal.timeout(35000)}),aria2:async(path:string,url:string,size:number,sha1:string)=>promisify(execFile)(aria,['--no-conf','--console-log-level=error','--summary-interval=0','--max-tries=1','--timeout=15','--split=4','--max-connection-per-server=4','--min-split-size=1M','--file-allocation=none','--checksum=sha-1='+sha1,'--dir='+root,'--out='+path,url],{timeout:35000,windowsHide:true})};
 report.compatibility=[];
 for(const [name,run] of Object.entries(engines)){
  const at=performance.now(),path=`client-${name}.jar`,sha1='fd19469fed4a4b4c15b2d5133985f0e3e7816a8a';
  try{await (run as any)(path,`https://piston-data.mojang.com/v1/objects/${sha1}/client.jar`,24445539,sha1);report.downloads.push({scenario:'minecraft-client-cdn',name,ms:Math.round(performance.now()-at),valid:createHash('sha1').update(await readFile(join(root,path))).digest('hex')===sha1});}catch(e){report.downloads.push({scenario:'minecraft-client-cdn',name,error:String(e)});}
 }
 const payload=Buffer.alloc(8*1024*1024,19),sha1=createHash('sha1').update(payload).digest('hex');let corrupt=false;
 const server=createServer((req,res)=>{res.writeHead(200,{'Content-Length':payload.length});if(req.method==='HEAD')res.end();else res.end(corrupt?Buffer.alloc(payload.length):payload);});
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${(server.address() as any).port}/file`;
 try{for(corrupt of [false,true])for(const [name,run] of Object.entries(engines)){const at=performance.now();let success=false,error;try{await (run as any)(`compat-${name}-${corrupt}.bin`,url,payload.length,sha1);success=true;}catch(e){error=String(e);}report.compatibility.push({name,scenario:corrupt?'corrupt-checksum':'ignores-range',success,ms:Math.round(performance.now()-at),error});}}finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
 const folder='D:/桌面/.minecraft/versions/乌托邦探险之旅3.5.1fix/mods';const icons=[];for(const f of (await readdir(folder)).filter(x=>x.endsWith('.jar'))){const m=await modMetadata(join(folder,f));if(m.icon)icons.push(m.icon);}
 report.browser=[];const browser=await chromium.launch({headless:true,channel:'msedge'});try{for(const lazy of [true,false]){const page=await browser.newPage({viewport:{width:1280,height:800}});await page.setContent('<body style="margin:0;background:#111"></body>');report.browser.push(await page.evaluate(async({icons,lazy})=>{const at=performance.now();const images=icons.map(src=>{const row=document.createElement('div');row.style.height='48px';const image=new Image(36,36);image.loading=lazy?'lazy':'eager';image.src=src;row.append(image);document.body.append(row);return image;});await Promise.all(images.slice(0,16).map(x=>x.decode()));const visibleMs=Math.round(performance.now()-at);const before=images.filter(x=>x.complete&&x.naturalWidth>0).length;images.forEach(x=>x.loading='eager');await Promise.all(images.map(x=>x.decode()));return {lazy,visibleMs,loadedBeforeExplicitDecode:before,allDecodedMs:Math.round(performance.now()-at),count:images.length};},{icons,lazy}));await page.close();}}finally{await browser.close();}
 await writeFile('docs/performance/comparison-results.json',JSON.stringify(report,null,2));
},180000);
