import { it,expect } from 'vitest';
import { mkdtemp,mkdir,writeFile,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { updateApplyScript } from '../src/main/services/update-apply';
import { hashBytes } from '../src/shared/update-chunks';
it.runIf(process.platform==='win32')('applies a staged update and restores earlier replacements when a later file fails',async()=>{
 for(const fail of [false,true]){
  const base=await mkdtemp(join(tmpdir(),'zhumeng-apply-')),root=join(base,'app'),stage=join(base,'stage');await mkdir(root);await mkdir(join(stage,'payload'),{recursive:true});
  try{
   await writeFile(join(root,'one'),'old one');await writeFile(join(root,'two'),'old two');await writeFile(join(stage,'payload/one'),'new one');await writeFile(join(stage,'payload/two'),fail?'corrupt':'new two');
   const plan={root,stage,pid:99999999,version:'test',executable:join(process.env.SystemRoot||'C:\\Windows','System32','whoami.exe'),files:[{path:'one',sha256:hashBytes(Buffer.from('new one'))},{path:'two',sha256:hashBytes(Buffer.from('new two'))}]};
   await writeFile(join(stage,'plan.json'),JSON.stringify(plan));await writeFile(join(stage,'apply.ps1'),'\ufeff'+updateApplyScript);
   await promisify(execFile)(join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(stage,'apply.ps1'),'-Plan',join(stage,'plan.json')],{windowsHide:true,timeout:15000});
   expect(await readFile(join(root,'one'),'utf8'),await readFile(join(stage,'result.txt'),'utf8')).toBe(fail?'old one':'new one');expect(await readFile(join(root,'two'),'utf8')).toBe(fail?'old two':'new two');expect(await readFile(join(stage,'result.txt'),'utf8')).toContain(fail?'rolled back':'Updated');
  }finally{await rm(base,{recursive:true,force:true,maxRetries:5,retryDelay:150});}
 }
},30000);
