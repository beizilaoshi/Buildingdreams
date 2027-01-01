import { createHash, randomUUID } from 'node:crypto';
import { lstat, open, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { safeDestination } from './network';
import { numeric, parseLevel, replaceTags, textBytes, type Tag } from './world-nbt';
import { worldFields, type FieldKey, type WorldDetail, type WorldChange, type WorldSummary, type WorldSlot } from '../../shared/world';

const inflate=promisify(gunzip),compress=promisify(gzip);
const hash=(data:Buffer)=>createHash('sha256').update(data).digest('hex');
const keys=Object.keys(worldFields) as FieldKey[];
const boxes=['Inventory','EnderItems'] as const;
const validSlot=(box:string,n:number)=>Number.isInteger(n)&& (box==='Inventory'?(n>=0&&n<=35)||[100,101,102,103,-106].includes(n):box==='EnderItems'&&n>=0&&n<=26);
async function file(dir:string,name:string,max:number){
  const path=await safeDestination(dir,name),info=await lstat(path);
  if(!info.isFile()||info.size>max)throw Error('存档文件大小或格式异常');
  return readFile(path);
}
const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function playerUuid(fields:Map<string,Tag>|undefined,raw:Buffer){
  const uuid=fields?.get('UUID'),hi=fields?.get('UUIDMost')?.v,lo=fields?.get('UUIDLeast')?.v;
  let hex='';
  if(uuid?.type===11&&uuid.end-uuid.start===20)hex=raw.toString('hex',uuid.start+4,uuid.end);
  else if(typeof hi==='bigint'&&typeof lo==='bigint')hex=[hi,lo].map(n=>BigInt.asUintN(64,n).toString(16).padStart(16,'0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5');
}
function revision(bytes:Buffer,id?:string){
  return id?createHash('sha256').update(id).update(bytes).digest('hex'):hash(bytes);
}
async function load(dir:string,playerId?:string){
  const guest=playerId!==undefined;
  if(guest&&(typeof playerId!=='string'||!uuidPattern.test(playerId)))throw Error('无效玩家 UUID');
  const level=await file(dir,'level.dat',16*1024*1024);
  const levelRaw=await inflate(level,{maxOutputLength:32*1024*1024});
  const data=parseLevel(levelRaw),host=data.get('Player')?.fields,hostId=playerUuid(host,levelRaw);
  if(guest&&hostId===playerId.toLowerCase())throw Error('请从单人房主入口编辑此玩家');
  const path=guest?'playerdata/'+playerId+'.dat':'level.dat';
  const bytes=guest?await file(dir,path,16*1024*1024):level;
  const raw=guest?await inflate(bytes,{maxOutputLength:32*1024*1024}):levelRaw;
  const player=guest?parseLevel(raw,true):host,rules=data.get('GameRules')?.fields;
  const targets=new Map<FieldKey,Tag>();
  const version=playerId?player?.get('DataVersion')?.v:undefined;
  const detail:WorldDetail={name:String(data.get('LevelName')?.v??''),revision:revision(bytes,playerId),players:[],values:{},slots:[],boxes:[],modern:Number(version??data.get('DataVersion')?.v)>=3837};
  if(host)detail.players.push({host:true,uuid:hostId});
  const seed=data.get('WorldGenSettings')?.fields?.get('seed')??data.get('RandomSeed');
  if(seed?.v!==undefined)detail.seed=String(seed.v);
  const pos=player?.get('Pos')?.list;
  if(pos?.length===3)detail.position=pos.map(t=>Number(t.v).toFixed(1)).join('  /  ');
  for(const key of keys){
    if(guest&&!['Health','playerGameType','foodLevel','XpLevel'].includes(key))continue;
    const t=(['Health','playerGameType','foodLevel','XpLevel'].includes(key)?player:
      ['keepInventory','doMobSpawning','mobGriefing','doDaylightCycle','doWeatherCycle','doFireTick'].includes(key)?rules:data)?.get(key);
    if(!t||t.v===undefined)continue;
    const n=t.v==='true'?1:t.v==='false'?0:Number(t.v);
    if(!Number.isFinite(n)||t.type===8&&!['true','false'].includes(String(t.v)))continue;
    targets.set(key,t);detail.values[key]=n;
  }
  for(const box of boxes){
    const t=player?.get(box);
    if(!t?.list||![0,10].includes(raw[t.start]))continue;
    const slots:WorldSlot[]=[];
    let valid=true;
    for(const entry of t.list){
      const f=entry.fields!,slot=Number(f.get('Slot')?.v),id=f.get('id')?.v,count=Number(f.get('count')?.v??f.get('Count')?.v??1);
      if(!validSlot(box,slot)||typeof id!=='string'||!Number.isInteger(count)||slots.some(x=>x.slot===slot)){valid=false;break;}
      slots.push({box,slot,id,count});
    }
    if(valid){detail.boxes.push(box);detail.slots.push(...slots);}
  }
  return {detail,targets,raw,data,player,path};
}
export async function readWorld(dir:string,playerId?:string,gameDir?:string){
  const {detail,player}=await load(dir,playerId);
  const host=detail.players[0]?.uuid;
  try{
    const folder=await safeDestination(dir,'playerdata');
    const files=await readdir(folder,{withFileTypes:true});
    for(const entry of files){
      const uuid=entry.name.slice(0,-4);
      if(entry.isFile()&&entry.name.endsWith('.dat')&&uuidPattern.test(uuid)&&uuid.toLowerCase()!==host)
        detail.players.push({uuid,host:false});
    }
  }catch(err){if((err as NodeJS.ErrnoException).code!=='ENOENT')throw err;}
  const names=new Map<string,string>();
  if(gameDir)try{
    const rows=JSON.parse((await file(gameDir,'usercache.json',4*1024*1024)).toString());
    for(const row of rows)if(typeof row?.uuid==='string'&&typeof row?.name==='string')names.set(row.uuid.toLowerCase(),row.name.slice(0,64));
  }catch{/* User cache is optional. */}
  const known=player?.get('bukkit')?.fields?.get('lastKnownName')?.v;
  for(const entry of detail.players){
    entry.name=names.get(entry.uuid.toLowerCase());
    if(!entry.name&&typeof known==='string'&&(entry.host?!playerId:entry.uuid===playerId))entry.name=known.slice(0,64);
  }
  return detail;
}
export async function summarize(dir:string,world:string):Promise<WorldSummary>{
  const result:WorldSummary={world,name:world,last:0};
  try {
    const {detail,data}=await load(dir);
    result.name=detail.name||world;
    result.last=Number(data.get('LastPlayed')?.v)||0;
    result.version=String(data.get('Version')?.fields?.get('Name')?.v??'');
  }catch(err){result.error=(err as NodeJS.ErrnoException).code==='ENOENT'?'没有 level.dat，可尝试恢复备份':'无法解析世界数据，可尝试恢复备份';}
  try{
    const png=await file(dir,'icon.png',1024*1024);
    if(png.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&png.readUInt32BE(16)<=1024&&png.readUInt32BE(20)<=1024)
      result.icon='data:image/png;base64,'+png.toString('base64');
  }catch{/* Optional world icon. */}
  return result;
}
function inventory(raw:Buffer,list:Tag,changes:WorldSlot[],modern:boolean){
  const items=new Map<number,Buffer>();
  const originals=new Map(list.list!.map(item=>[Number(item.fields!.get('Slot')!.v),item]));
  for(const [slot,item] of originals)if(!changes.some(x=>x.slot===slot))items.set(slot,raw.subarray(item.start,item.end));
  const used=new Set<number>();
  for(const change of changes)if(change.count){
    const origin=change.origin??change.slot;
    const item=originals.get(origin);
    const same=!change.fresh&&item&&item.fields!.get('id')!.v===change.id;
    if(change.origin!==undefined&&(!same||!changes.some(x=>x.slot===origin)))throw Error('无效的物品来源');
    if(same){
      if(used.has(origin))throw Error('不能重复移动物品');
      used.add(origin);
      const f=item.fields!,slotTag=f.get('Slot')!,count=f.get('count')??f.get('Count');
      const patches=new Map<Tag,Buffer>([[slotTag,numeric(slotTag.type,change.slot)]]);
      if(count)patches.set(count,numeric(count.type,change.count));
      else if(change.count!==1)patches.set({type:0,start:item.end-1,end:item.end-1},Buffer.concat([Buffer.from([3]),textBytes('count'),numeric(3,change.count)]));
      const relative=new Map<Tag,Buffer>();
      for(const [t,v] of patches)relative.set({...t,start:t.start-item.start,end:t.end-item.start},v);
      items.set(change.slot,replaceTags(raw.subarray(item.start,item.end),relative));
      continue;
    }

    const type=modern?3:1;
    items.set(change.slot,Buffer.concat([Buffer.from([1]),textBytes('Slot'),numeric(1,change.slot),
      Buffer.from([8]),textBytes('id'),textBytes(change.id),Buffer.from([type]),textBytes(modern?'count':'Count'),numeric(type,change.count),Buffer.from([0])]));
  }
  return Buffer.concat([Buffer.from([10]),numeric(3,items.size),...items.values()]);
}
async function checkIdle(dir:string){
  try{
    const lock=await open(await safeDestination(dir,'session.lock'),'r');
    try{await lock.read(Buffer.alloc(1),0,1,0);}finally{await lock.close();}
  }catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw Error('世界可能正在使用，请先退出游戏');}
}
export async function updateWorld(dir:string,change:WorldChange,backup:()=>Promise<unknown>){
  await checkIdle(dir);
  const {detail,data,targets,raw,player,path}=await load(dir,change.playerId);
  if(change.playerId&&change.name!==undefined)throw Error('不能通过玩家文件修改世界名称');
  const edits=new Map<Tag,Buffer>();
  if(detail.revision!==change.revision)throw Error('存档已变化，请刷新后重新编辑');
  if(change.name!==undefined){
    const name=data.get('LevelName');
    if(name?.type!==8||typeof change.name!=='string'||!change.name.trim()||change.name.length>128||/[\0-\x1f]/.test(change.name))throw Error('世界名称无效');
    edits.set(name,textBytes(change.name.trim()));
  }
  if(!change.values||typeof change.values!=='object'||!Array.isArray(change.slots)||change.slots.length>68)throw Error('无效修改');
  for(const [k,n] of Object.entries(change.values)){
    const key=k as FieldKey,t=targets.get(key);
    if(!t||!Number.isSafeInteger(n)||n<worldFields[key][1]||n>worldFields[key][2])throw Error('世界设置超出范围或版本不支持');
    edits.set(t,t.type===8?textBytes(n?'true':'false'):numeric(t.type,n));
  }
  const seen=new Set<string>();
  for(const x of change.slots){
    if(!x||!detail.boxes.includes(x.box)||!validSlot(x.box,x.slot)||seen.has(x.box+x.slot)||
      !Number.isInteger(x.count)||x.count<0||x.count>64||typeof x.id!=='string'||x.id.length>200||
      (x.count&&(!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(x.id)||x.id.includes('..')||x.id==='minecraft:air')))throw Error('物品 ID、数量或槽位无效');
    seen.add(x.box+x.slot);
  }
  for(const box of detail.boxes){
    const changes=change.slots.filter(x=>x.box===box);
    if(changes.length){
      const list=player!.get(box)!;
      edits.set(list,inventory(raw,list,changes,detail.modern));
    }
  }
  if(!edits.size)throw Error('尚未修改存档');
  const next=replaceTags(raw,edits);
  parseLevel(next,change.playerId!==undefined);
  const encoded=await compress(next);
  await backup();
  const tmp=join(dir,'.zhumeng-'+randomUUID()+'.tmp');
  try{
    await writeFile(tmp,encoded,{flag:'wx'});
    await checkIdle(dir);
    if(revision(await file(dir,path,16*1024*1024),change.playerId)!==detail.revision)throw Error('备份期间存档已变化，已停止写入');
    await rename(tmp,await safeDestination(dir,path));
  }finally{await rm(tmp,{force:true});}
}
