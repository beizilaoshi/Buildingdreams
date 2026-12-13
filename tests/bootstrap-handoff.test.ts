import { it,expect } from 'vitest';
import { mkdtemp,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bootstrapSignal,finishBootstrapSplash } from '../src/main/services/bootstrap-handoff';
it('only accepts a native bootstrap signal in the expected user-local directory',()=>{
 const local='C:\\Users\\Test\\AppData\\Local',file=join(local,'Buildingdreams','signals','a'.repeat(32));
 expect(bootstrapSignal({LOCALAPPDATA:local,ZHUMENG_BOOTSTRAP_READY_FILE:file})).toBe(file);
 expect(bootstrapSignal({LOCALAPPDATA:local,ZHUMENG_BOOTSTRAP_READY_FILE:join(local,'bad','a'.repeat(32))})).toBeUndefined();
 expect(bootstrapSignal({LOCALAPPDATA:local,ZHUMENG_BOOTSTRAP_READY_FILE:join(local,'Buildingdreams','signals','..')})).toBeUndefined();
});
it('hands off the logo and acknowledges its fade before showing the app',async()=>{
 const root=await mkdtemp(join(tmpdir(),'zhumeng-handoff-')),file=join(root,'ready');
 try{const acknowledge=setTimeout(()=>void writeFile(file+'.closed','closed'),30);await finishBootstrapSplash(file);clearTimeout(acknowledge);}finally{await rm(root,{recursive:true,force:true});}
});
