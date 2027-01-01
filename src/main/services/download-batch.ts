import type { TaskContext } from './tasks';

export function stage(parent:TaskContext,start:number,end:number):TaskContext {
  let high=0;
  parent.report(start);
  return {...parent,report(p,rate){
    high=Math.max(high,Math.min(1,p));
    parent.report(start+(end-start)*high,rate);
  }};
}

// Wait for all writers before the caller removes a failed staging directory.
export async function downloadBatch<T>(items:T[],ctx:TaskContext,limit:number,
  job:(item:T,context:TaskContext)=>Promise<void>,weight:(item:T)=>number=()=>1) {
  const weights=items.map(item=>Math.max(1,weight(item)||1));
  const total=weights.reduce((a,b)=>a+b,0);
  const stop=new AbortController();
  const signal=AbortSignal.any([stop.signal,ctx.signal]);
  let next=0,done=0,speed=0,last=0;
  await Promise.all(Array.from({length:Math.min(items.length,limit)},async()=>{
    while(next<items.length&&!signal.aborted){
      const i=next++;
      let fraction=0,rate=0;
      const report=(value:number,current=0)=>{
        if(signal.aborted)return;
        const p=Math.max(fraction,Math.min(1,value));
        done+=(p-fraction)*weights[i];
        fraction=p;
        speed+=current-rate;
        rate=current;
        const now=Date.now();
        if(now-last>=100 || (items.length<=16 && p===1)){last=now;ctx.report(done/total,Math.max(0,speed));}
      };
      try {
        await job(items[i],{...ctx,signal,report});
        report(1);
      } catch(error){stop.abort(error);}
    }
  }));
  signal.throwIfAborted();
  ctx.report(1);
}
