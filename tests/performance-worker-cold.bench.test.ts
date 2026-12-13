import { it } from 'vitest';
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { availableParallelism } from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { buildSync } from 'esbuild';
import Piscina from 'piscina';
it('includes production worker startup in uncached metadata extraction timings',async()=>{
 const report=JSON.parse(await readFile('docs/performance/comparison-results.json','utf8'));
 await mkdir('.perf-tools',{recursive:true});const filename=resolve('.perf-tools/production-worker.cjs');
 buildSync({entryPoints:['src/main/services/mod-metadata-worker.ts'],outfile:filename,bundle:true,platform:'node',format:'cjs',packages:'external'});
 const folder='D:/桌面/.minecraft/versions/乌托邦探险之旅3.5.1fix/mods',paths=(await readdir(folder)).filter(x=>x.endsWith('.jar')).map(x=>join(folder,x));
 for(let round=0;round<2;round++){
 const delay=monitorEventLoopDelay({resolution:10});delay.enable();const at=performance.now(),pool=new Piscina({filename,minThreads:0,maxThreads:Math.min(4,Math.max(1,availableParallelism()-1)),maxQueue:64});let cursor=0,icons=0,warnings=0,firstIconMs;
 try{await Promise.all(Array.from({length:8},async()=>{while(cursor<paths.length){const m=await pool.run(paths[cursor++]);if(m.icon){icons++;firstIconMs??=Math.round(performance.now()-at);}if(m.parseWarning)warnings++;}}));delay.disable();report.icons.push({mode:'production-piscina-cold-'+round,ms:Math.round(performance.now()-at),firstIconMs,icons,warnings,eventLoopMaxMs:Math.round(delay.max/1e6)});}finally{delay.disable();await pool.destroy();}
 }
 await writeFile('docs/performance/comparison-results.json',JSON.stringify(report,null,2));
},30000);
