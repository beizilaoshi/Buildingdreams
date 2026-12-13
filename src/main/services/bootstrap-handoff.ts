import { dirname,basename,resolve,join } from 'node:path';
import { writeFile,access,rm } from 'node:fs/promises';
export function bootstrapSignal(env:NodeJS.ProcessEnv=process.env):string|undefined{
 const file=env.ZHUMENG_BOOTSTRAP_READY_FILE,local=env.LOCALAPPDATA;
 if(!file||!local||!/^[a-f0-9]{32}$/.test(basename(file)))return;
 return resolve(dirname(file)).toLowerCase()===resolve(local,'Buildingdreams','signals').toLowerCase()?file:undefined;
}
export async function finishBootstrapSplash(signal:string):Promise<void>{
 await writeFile(signal,'ready');
 const closed=signal+'.closed',until=Date.now()+1200;
 while(Date.now()<until){try{await access(closed);break;}catch{await new Promise(resolve=>setTimeout(resolve,25));}}
 await rm(signal,{force:true}).catch(()=>{});await rm(closed,{force:true}).catch(()=>{});
}
