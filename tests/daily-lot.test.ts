import {test,expect} from 'vitest';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DailyLotService} from '../src/main/services/daily-lot';
test('daily draw is single-shot across concurrent calls, restart and revisiting a date',async()=>{
  const file=join(await mkdtemp(join(tmpdir(),'zhumeng-lot-')),'lots.json');let date=new Date(2026,11,13,23,59),calls=0;
  const service=new DailyLotService(file,()=>date,()=>calls++);
  expect((await service.get()).lot).toBeNull();
  const draws=await Promise.all(Array.from({length:10},()=>service.draw()));expect(calls).toBe(1);expect(new Set(draws.map(x=>JSON.stringify(x))).size).toBe(1);
  expect(await new DailyLotService(file,()=>date,()=>5).draw()).toEqual(draws[0]);
  date=new Date(2026,11,14,0,0);expect((await service.get()).lot).toBeNull();expect((await service.draw()).lot?.index).toBe(1);
  date=new Date(2026,11,13,10);expect(await service.draw()).toEqual(draws[0]);expect(calls).toBe(2);
});
test('damaged history never silently resets a daily draw',async()=>{
 const file=join(await mkdtemp(join(tmpdir(),'zhumeng-lot-bad-')),'lots.json');await writeFile(file,'invalid');const service=new DailyLotService(file);await expect(service.draw()).rejects.toThrow('未重新抽取');
});
