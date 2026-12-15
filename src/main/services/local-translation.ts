import { Worker } from 'node:worker_threads';
import { join } from 'node:path';
export class LocalTranslator {
 private worker?:Worker;
 private queue:Promise<unknown>=Promise.resolve();
 private idle?:ReturnType<typeof setTimeout>;
 constructor(private root:string){}
 translate(text:string):Promise<string>{
  const task=this.queue.then(()=>this.run(text));this.queue=task.catch(()=>{});return task;
 }
 private async run(text:string):Promise<string>{
  if(this.idle)clearTimeout(this.idle);
  if(!this.worker)this.worker=new Worker(join(this.root,'worker.cjs'),{workerData:{root:this.root,ort:require.resolve('onnxruntime-web/wasm'),tokenizers:require.resolve('@huggingface/tokenizers')}});
  const worker=this.worker;
  try{return await new Promise<string>((resolve,reject)=>{
   const clean=()=>{clearTimeout(timer);worker.off('message',message);worker.off('error',error);worker.off('exit',exit)};
   const message=(result:{text?:string;error?:string})=>{clean();result.error?reject(Error(result.error)):result.text?resolve(result.text):reject(Error('未生成译文'));};
   const error=(e:Error)=>{clean();this.worker=undefined;void worker.terminate();reject(e)};
   const exit=()=>error(Error('离线翻译进程已退出，请重试'));
   const timer=setTimeout(()=>error(Error('离线翻译超时，请缩短段落后重试')),30000);
   worker.once('message',message);worker.once('error',error);worker.once('exit',exit);worker.postMessage(text);
  });}finally{this.idle=setTimeout(()=>{if(this.worker===worker){this.worker=undefined;void worker.terminate();}},30000);this.idle.unref();}
 }
}
