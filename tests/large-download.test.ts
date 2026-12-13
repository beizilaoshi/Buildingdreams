import { it, expect, vi } from 'vitest';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const fixture=vi.hoisted(()=>({url:''}));
vi.mock('node:child_process',async()=>{const actual=await vi.importActual<typeof import('node:child_process')>('node:child_process');return {...actual,execFile:(file:string,args:string[],options:any,done:any)=>actual.execFile(file,[...args.slice(0,-1),fixture.url],options,done)};});
import { acceleratedDownload, canAccelerateDownload } from '../src/main/services/large-download';
import { safeDestination } from '../src/main/services/network';
it('only accelerates verified large official HTTPS files',()=>{
 const spec={url:'https://piston-data.mojang.com/v1/objects/file',path:'file.jar',size:16*1024*1024,sha1:'a'.repeat(40)};
 expect(canAccelerateDownload(spec)).toBe(true);
 for(const change of [{url:'https://example.org/file'},{url:'http://piston-data.mojang.com/file'},{url:'https://user:password@piston-data.mojang.com/file'},{size:1024},{sha1:undefined}])expect(canAccelerateDownload({...spec,...change})).toBe(false);
});
it.runIf(process.platform==='win32'&&process.arch==='x64')('actual aria2 validates, cleans up corrupt files, cancels and returns to the fallback path',async()=>{
 const root=await mkdtemp(join(tmpdir(),'zhumeng-large-test-')),payload=Buffer.alloc(8*1024*1024,7),sha1=createHash('sha1').update(payload).digest('hex');let mode='ok';
 const server=createServer((req,res)=>{const range=req.headers.range?.match(/bytes=(\d+)-(\d*)/),start=Number(range?.[1]??0),end=range?.[2]?Number(range[2]):payload.length-1;res.writeHead(range?206:200,{'Content-Length':end-start+1,...(range?{'Content-Range':`bytes ${start}-${end}/${payload.length}`}:{})});if(req.method==='HEAD'){res.end();return;}if(mode==='wait'){res.write(payload.subarray(0,32));return;}res.end((mode==='corrupt'?Buffer.alloc(payload.length):payload).subarray(start,end+1));});
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));fixture.url=`http://127.0.0.1:${(server.address() as any).port}/file`;
 const spec={url:'https://piston-data.mojang.com/file',path:'file.jar',size:payload.length,sha1};
 // Multiple real aria2 processes plus antivirus checks can exceed 15s when the
 // full Windows suite is running concurrently. Cancellation is tested below
 // with its own explicit controller, independent of this overall budget.
 const context={signal:AbortSignal.timeout(45000),report:vi.fn()};
 try{
 expect(await acceleratedDownload(root,spec,join(root,'file.jar'),context,safeDestination,()=>true)).toBe(true);expect(await readFile(join(root,'file.jar'))).toEqual(payload);
 mode='corrupt';expect(await acceleratedDownload(root,{...spec,path:'bad.jar'},join(root,'bad.jar'),context,safeDestination,()=>true)).toBe(false);expect((await readdir(root)).sort()).toEqual(['file.jar']);
 mode='wait';const controller=new AbortController();const job=acceleratedDownload(root,{...spec,path:'cancel.jar'},join(root,'cancel.jar'),{...context,signal:controller.signal},safeDestination,()=>true);setTimeout(()=>controller.abort(),100);await expect(job).rejects.toBeDefined();
 expect(await acceleratedDownload(root,{...spec,path:'limited.jar'},join(root,'limited.jar'),context,safeDestination,()=>false)).toBe(false);
 await new Promise(r=>setTimeout(r,100));expect((await readdir(root)).sort()).toEqual(['file.jar']);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));await rm(root,{recursive:true,force:true});}
},60000);
