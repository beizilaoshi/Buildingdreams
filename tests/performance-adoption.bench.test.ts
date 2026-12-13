import { it, expect } from 'vitest';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { NetworkService } from '../src/main/services/network';
import { download, DefaultRangePolicy } from '@xmcl/file-transfer';
it('compares the integrated transport against the baseline on the actual game CDN',async()=>{
 const report=JSON.parse(await readFile('docs/performance/comparison-results.json','utf8')),root=await mkdtemp(join(tmpdir(),'zhumeng-adopt-'));
 const hash='fd19469fed4a4b4c15b2d5133985f0e3e7816a8a',size=24445539,url=`https://piston-data.mojang.com/v1/objects/${hash}/client.jar`;
 report.adoption=[];
 for(let round=0;round<2;round++)for(const name of round?['xmcl','baseline','integrated-aria2']:['integrated-aria2','baseline','xmcl']){
 const path=`${name}-${round}.jar`,at=performance.now();let error;
 try{
  if(name==='xmcl')await download({url,destination:join(root,path),expectedTotal:size,rangePolicy:new DefaultRangePolicy(2*1024*1024,4),validator:{algorithm:'sha1',hash},abortSignal:AbortSignal.timeout(40000)});
  else await new NetworkService(name==='baseline'?{fetch:(...args)=>fetch(...args)}:{}).download(root,{url,path,size,sha1:hash},{signal:AbortSignal.timeout(40000),report(){}});
  expect(createHash('sha1').update(await readFile(join(root,path))).digest('hex')).toBe(hash);
 }catch(e){error=String(e);}
 report.adoption.push({name,round,ms:Math.round(performance.now()-at),valid:!error,error});
 }
 await writeFile('docs/performance/comparison-results.json',JSON.stringify(report,null,2));
},240000);
