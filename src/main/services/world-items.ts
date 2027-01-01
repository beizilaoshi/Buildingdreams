import {Worker} from 'node:worker_threads';
import {join} from 'node:path';
import type {Instance} from '../../shared/types';
import type {CatalogItem} from '../../shared/world';

export class WorldItems {
  private current?:{id:string;worker:Worker;ready:Promise<CatalogItem[]>};
  private idle?:NodeJS.Timeout;
  private serial=0;
  private requests=new Map<number,{ok:(icons:Record<string,string>)=>void;fail:(err:Error)=>void}>();
  private touch(){
    clearTimeout(this.idle);
    this.idle=setTimeout(()=>this.dispose(),120000);
    this.idle.unref();
  }
  dispose(){
    clearTimeout(this.idle);
    const old=this.current;
    this.current=undefined;
    if(old)void old.worker.terminate();
    for(const request of this.requests.values())request.fail(Error('物品库已切换'));
    this.requests.clear();
  }
  list(item:Instance){
    this.dispose();
    const {id,minecraft,versionId,gameDir,resourceDir}=item;
    const worker=new Worker(join(__dirname,'item-catalog.js'),{
      workerData:{kind:'item-catalog',instance:{minecraft,versionId,gameDir,resourceDir}},
      resourceLimits:{maxOldGenerationSizeMb:384}
    });
    this.touch();
    const ready=new Promise<CatalogItem[]>((resolve,reject)=>{
      const failed=()=>{
        reject(Error('物品库加载失败，请刷新存档后重试'));
        if(this.current?.worker===worker)this.dispose();
      };
      worker.once('error',failed);worker.once('exit',failed);
      worker.on('message',({rows,serial,icons})=>{
        if(rows)resolve(rows);
        else {this.requests.get(serial)?.ok(icons);this.requests.delete(serial);}
      });
    });
    this.current={id,worker,ready};
    return ready;
  }
  async icons(item:Instance,ids:string[]){
    if(this.current?.id!==item.id)await this.list(item);
    if(this.current?.id!==item.id)throw Error('请重新选择物品库');
    this.touch();
    const {worker}=this.current;
    return new Promise<Record<string,string>>((ok,fail)=>{
      const serial=++this.serial;
      this.requests.set(serial,{ok,fail});
      worker.postMessage({serial,ids});
    });
  }
}
