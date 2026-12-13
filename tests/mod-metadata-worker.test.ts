import { it, expect } from 'vitest';
import { buildSync } from 'esbuild';
import Piscina from 'piscina';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { ZipFile } from 'yazl';
import { readMetadata } from '../src/main/services/mod-metadata';
it('worker preserves metadata and embedded icons with the production default export',async()=>{
 await mkdir('.perf-tools',{recursive:true});const root=await mkdtemp(resolve('.perf-tools/worker-test-'));
 const zip=new ZipFile();zip.addBuffer(Buffer.from(JSON.stringify({id:'sample',name:'Sample',version:'1.0',icon:'icon.png'})),'fabric.mod.json');
 zip.addBuffer(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==','base64'),'icon.png');
 const chunks:Buffer[]=[];const finished=new Promise<Buffer>((resolve,reject)=>{zip.outputStream.on('data',chunk=>chunks.push(chunk));zip.outputStream.on('end',()=>resolve(Buffer.concat(chunks)));zip.outputStream.on('error',reject);});zip.end();const path=join(root,'sample.jar');await writeFile(path,await finished);
 const worker=join(root,'worker.cjs');buildSync({entryPoints:['src/main/services/mod-metadata-worker.ts'],outfile:worker,bundle:true,platform:'node',format:'cjs',packages:'external'});
 const pool=new Piscina({filename:worker,maxThreads:2,minThreads:0});
 try{const expected=await readMetadata(path);expect(expected.icon).toMatch(/^data:image\/png;base64,/);expect(await pool.run(path)).toEqual(expected);expect(await pool.run(join(root,'missing.jar'))).toHaveProperty('parseWarning');}finally{await pool.destroy();await rm(root,{recursive:true,force:true});}
});
