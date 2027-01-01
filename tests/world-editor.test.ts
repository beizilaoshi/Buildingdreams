import {it,expect,vi} from 'vitest';
import {mkdir,mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {numeric,textBytes} from '../src/main/services/world-nbt';
import {readWorld,updateWorld} from '../src/main/services/world-editor';
import type {WorldChange} from '../src/shared/world';

const b=(...numbers:number[])=>Buffer.from(numbers);
const tag=(type:number,key:string,...v:Buffer[])=>Buffer.concat([b(type),textBytes(key),...v]);
const attr=tag(10,'components',tag(8,'example:attribute',textBytes('附魔🌸')),b(0));
function fixture(modern:boolean){
  return gzipSync(tag(10,'',tag(10,'Data',
    tag(8,'LevelName',textBytes('原始世界')),tag(3,'DataVersion',numeric(3,modern?3955:3700)),
    tag(1,'Difficulty',b(1)),tag(4,'RandomSeed',numeric(4,2035)),
    tag(10,'GameRules',tag(8,'keepInventory',textBytes('false')),b(0)),
    tag(10,'Player',tag(9,'Inventory',b(10),numeric(3,1),tag(1,'Slot',b(0)),tag(8,'id',textBytes('minecraft:stone')),
      modern?tag(3,'count',numeric(3,3)):tag(1,'Count',b(3)),attr,b(0)),
    tag(9,'EnderItems',b(0),numeric(3,0)),b(0)),b(0)),b(0)));
}
it.each([true,false])('edits only requested tags and guards stale files (modern %s)',async modern=>{
  const root=await mkdtemp(join(tmpdir(),'zm-editor-')),path=join(root,'level.dat');
  try{
    const original=fixture(modern);await writeFile(path,original);
    const d=await readWorld(root);
    const patch:WorldChange={id:'demo',world:'Demo',name:'春日🌸',revision:d.revision,values:{Difficulty:3,keepInventory:1},slots:[
      {box:'Inventory',slot:0,id:'minecraft:stone',count:32},{box:'EnderItems',slot:22,id:'minecraft:diamond',count:2}
    ]};
    const backup=vi.fn(async()=>{expect(await readFile(path)).toEqual(original);});
    await expect(updateWorld(root,{...patch,values:{Difficulty:9}},backup)).rejects.toThrow();
    await expect(updateWorld(root,{...patch,slots:[{...patch.slots[0],slot:90}]},backup)).rejects.toThrow();
    expect(backup).not.toHaveBeenCalled();
    await expect(updateWorld(root,patch,async()=>{throw Error('磁盘空间不足');})).rejects.toThrow('磁盘空间');
    await updateWorld(root,patch,backup);
    expect(backup).toHaveBeenCalledTimes(1);
    const result=await readWorld(root);
    expect(result).toMatchObject({name:patch.name,slots:patch.slots,values:patch.values,seed:'2035'});
    expect(gunzipSync(await readFile(path)).includes(attr)).toBe(true);
    await expect(updateWorld(root,patch,backup)).rejects.toThrow('已变化');
    await updateWorld(root,{...patch,revision:result.revision,slots:[{...patch.slots[0],count:0}]},async()=>{});
    expect((await readWorld(root)).slots).toEqual([patch.slots[1]]);
  }finally{await rm(root,{recursive:true,force:true});}
});

it('moves original components with a stack and permits a fresh replacement',async()=>{
  const root=await mkdtemp(join(tmpdir(),'zm-swap-')),path=join(root,'level.dat');
  try{
    await writeFile(path,fixture(true));
    const {revision}=await readWorld(root);
    await updateWorld(root,{id:'test',world:'Demo',revision,values:{},slots:[
      {box:'Inventory',slot:0,id:'minecraft:stone',count:1,fresh:true},
      {box:'Inventory',slot:9,id:'minecraft:stone',count:3,origin:0}
    ]},async()=>{});
    const data=await readWorld(root);
    expect(data.slots.find(x=>x.slot===9)?.count).toBe(3);
    await updateWorld(root,{id:'test',world:'Demo',revision:data.revision,values:{},slots:[
      {box:'Inventory',slot:0,id:'',count:0}
    ]},async()=>{});
    expect(gunzipSync(await readFile(path)).includes(attr)).toBe(true);
  }finally{await rm(root,{recursive:true,force:true});}
});

it('isolates player files by UUID, revision and data version',async()=>{
  const root=await mkdtemp(join(tmpdir(),'zm-guests-'));
  const a='00000000-0000-0000-0000-000000000001',bId='00000000-0000-0000-0000-000000000002';
  try{
    const path=join(root,'playerdata');await mkdir(path);
    const level=fixture(true);await writeFile(join(root,'level.dat'),level);
    const guest=gzipSync(tag(10,'',tag(3,'DataVersion',numeric(3,3000)),tag(9,'Inventory',b(0),numeric(3,0)),tag(9,'EnderItems',b(0),numeric(3,0)),b(0)));
    for(const uuid of [a,bId])await writeFile(join(path,uuid+'.dat'),guest);
    const d=await readWorld(root,a);
    expect(d.players).toHaveLength(3);
    expect(d.modern).toBe(false);
    const change:WorldChange={id:'demo',world:'demo',playerId:a,revision:d.revision,values:{},slots:[{box:'Inventory',slot:4,id:'minecraft:apple',count:3}]};
    const backup=vi.fn(async()=>{});
    await expect(readWorld(root,'../level')).rejects.toThrow();
    await expect(updateWorld(root,{...change,name:'test'},backup)).rejects.toThrow();
    await expect(updateWorld(root,{...change,playerId:bId},backup)).rejects.toThrow();
    await expect(updateWorld(root,{...change,values:{Difficulty:2}},backup)).rejects.toThrow();
    expect(backup).not.toHaveBeenCalled();
    await updateWorld(root,change,backup);
    expect(backup).toHaveBeenCalledOnce();
    expect((await readWorld(root,a)).slots).toEqual(change.slots);
    expect(await readFile(join(root,'level.dat'))).toEqual(level);
    expect(await readFile(join(path,bId+'.dat'))).toEqual(guest);
    await expect(updateWorld(root,change,backup)).rejects.toThrow('变化');
  }finally{await rm(root,{recursive:true,force:true});}
});
