import {mkdir,readFile,writeFile,rename,rm} from 'node:fs/promises';
import {dirname} from 'node:path';
import {randomInt,randomUUID} from 'node:crypto';
import {dailyLots,type DailyLotState} from '../../shared/toolbox';
export class DailyLotService {
  private queue:Promise<unknown>=Promise.resolve();
  constructor(private file:string,private now:()=>Date=()=>new Date(),private pick:(max:number)=>number=randomInt){}
  private run(draw:boolean):Promise<DailyLotState>{
    const job=this.queue.then(async()=>{
      const now=this.now(),date=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
      let history:Record<string,NonNullable<DailyLotState['lot']>>={};
      try{const data=await readFile(this.file,'utf8');if(data.length>1048576)throw Error('签记录过大');const saved=JSON.parse(data);if(saved.version!==1||!saved.days||typeof saved.days!=='object'||Array.isArray(saved.days))throw Error('签记录无效');history=saved.days;
        for(const [day,lot] of Object.entries(history))if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isInteger(lot.index)||typeof lot.title!=='string'||typeof lot.verse!=='string'||typeof lot.suggestion!=='string')throw Error('签记录无效');
      }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw Error('今日签记录无法读取，未重新抽取，请保留记录文件后重试');}
      if(!history[date]&&draw){const index=this.pick(dailyLots.length);if(!Number.isInteger(index)||!dailyLots[index])throw Error('抽签失败');history[date]={index,...dailyLots[index]};
        await mkdir(dirname(this.file),{recursive:true});const temp=this.file+'.'+randomUUID()+'.tmp';try{await writeFile(temp,JSON.stringify({version:1,days:history}),{mode:0o600,flag:'wx'});await rename(temp,this.file);}finally{await rm(temp,{force:true});}
      }
      return {date,lot:history[date]??null};
    });this.queue=job.catch(()=>{});return job;
  }
  get(){return this.run(false);}
  draw(){return this.run(true);}
}
