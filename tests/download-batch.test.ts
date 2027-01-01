import { expect, it } from 'vitest';
import { downloadBatch, stage } from '../src/main/services/download-batch';

it('limits parallel files, combines by size and never resets on mirror retry',async()=>{
  const values:number[]=[];
  const ctx={signal:new AbortController().signal,report:(p:number)=>values.push(p)};
  let active=0,peak=0;
  await downloadBatch([2,5,3],stage(ctx,.1,.9),2,async(_,worker)=>{
    peak=Math.max(peak,++active);
    await Promise.resolve();
    worker.report(.5);
    worker.report(.1);
    active--;
  },size=>size);
  expect(peak).toBe(2);
  expect(values[1]).toBeCloseTo(.18);
  expect(values).toEqual([...values].sort((a,b)=>a-b));
  expect(values.at(-1)).toBeCloseTo(.9);
});

it('stops queued files and drains active writes before cleanup',async()=>{
  const started:number[]=[];
  let drained=false;
  await expect(downloadBatch([1,2,3],{signal:new AbortController().signal,report(){}},2,async(i,worker)=>{
    started.push(i);
    if(i===1)throw Error('checksum');
    await new Promise<void>(resolve=>worker.signal.addEventListener('abort',()=>resolve(),{once:true}));
    drained=true;
  })).rejects.toThrow('checksum');
  expect(started).toEqual([1,2]);
  expect(drained).toBe(true);
});
