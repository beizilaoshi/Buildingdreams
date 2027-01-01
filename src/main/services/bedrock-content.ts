import { extname, basename } from 'node:path';
import { lstat } from 'node:fs/promises';
import { bedrockPageSize, matchesBedrock, type BedrockDetails, type BedrockInstall, type BedrockKind, type BedrockPack, type BedrockProject, type BedrockSearch } from '../../shared/bedrock-content';
import type { BedrockBuild } from '../../shared/types';
import { buildId, instanceName, type FixedVersions, type Run } from './bedrock-versions';
import { NetworkService } from './network';
import type { TaskContext, TaskService } from './tasks';

const classes={addons:4984,textures:6929,scripts:6940};
const classNames:Record<string,BedrockKind>={'Addons':'addons','Texture Packs':'textures','Scripts':'scripts'};
const queryAliases:Record<string,string>={
  '连锁挖矿':'vein miner','连锁采矿':'vein miner','枪械':'guns','家具':'furniture','恐龙':'dinosaurs',
  '背包':'backpack','生存':'survival','地图':'map','光影':'shader','动物':'animals','矿石':'ore','武器':'weapons',
};
const text=(v:unknown,max=240)=>typeof v==='string'?v.trim().slice(0,max):'';
const strings=(v:unknown)=>Array.isArray(v)?v.slice(0,500).map(x=>text(x,120)).filter(Boolean):[];
const count=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0?Number(v):0;
export function contentId(value:unknown) {
  if (!count(value)) throw Error('无效的基岩版资源编号');
  return Number(value);
}
export function bedrockSearch(value:unknown):BedrockSearch {
  const v=value as BedrockSearch;
  if (!v || !Object.hasOwn(classes,v.kind) || typeof v.kind!=='string' || !['downloads','updated','popularity'].includes(v.sort)
    || typeof v.query!=='string' || v.query.length>90 || /[\u0000-\u001f]/.test(v.query) || v.query.trim().startsWith('-')
    || typeof v.game!=='string' || !/^(?:\d{1,5}(?:\.\d{1,5}){0,3})?$/.test(v.game)
    || !count(v.page) || v.page>Math.ceil(10000/bedrockPageSize)) throw Error('请检查关键词、版本号与页码');
  return {kind:v.kind,sort:v.sort,query:v.query.trim(),game:v.game,page:v.page};
}
export function bedrockInstall(value:unknown):BedrockInstall {
  const v=value as BedrockInstall;
  return {target:buildId(v?.target),projectId:contentId(v?.projectId),fileId:contentId(v?.fileId)};
}
function summarize(v:any,kind:BedrockKind):BedrockProject {
  return {id:contentId(v.id),name:text(v.name),summary:text(v.summary,700),kind,author:strings(v.authors).join('、').slice(0,200),
    downloads:count(v.downloads),latest:text(v.latestGame,32)};
}
function official(url:unknown) {
  if (typeof url!=='string'||!/^https:\/\/www\.curseforge\.com\/minecraft-bedrock\/(?:addons|texture-packs|scripts)\/[a-z0-9_-]+\/?$/i.test(url))
    throw Error('没有可用的 CurseForge 项目地址');
  return url;
}

export class BedrockContent {
  private readonly pages=new Map<string,{expires:number;items:BedrockProject[];total:number}>();
  private readonly detailsCache=new Map<number,{expires:number;detail:BedrockDetails}>();
  private readonly urls=new Map<number,string>();
  private readonly icons=new Map<number,Promise<string|null>>();
  private readonly widget=new NetworkService({allowedHosts:['api.cfwidget.com'],idleTimeoutMs:5000,retries:0});
  private readonly media=this.widget.restricted(['media.forgecdn.net','mediafilez.forgecdn.net','static.forgecdn.net']);
  private readonly busy=new Set<string>();
  constructor(private run:Run,private versions:Pick<FixedVersions,'installed'>,private tasks:TaskService) {}

  async search(input:BedrockSearch) {
    const q=bedrockSearch(input);
    const key=JSON.stringify(q);
    const hit=this.pages.get(key);
    if(hit && hit.expires>Date.now()) return {items:hit.items,total:hit.total};
    const term=Object.hasOwn(queryAliases,q.query)?queryAliases[q.query]:q.query;
    const data:any=await this.run(['curseforge','search',...(term?[term]:[]),'--class',String(classes[q.kind]),
      '--sort',q.sort,'--page',String(q.page),'--limit',String(bedrockPageSize),...(q.game?['--game',q.game]:[])]);
    if(!Array.isArray(data?.items)) throw Error('无法读取 CurseForge 基岩版目录');
    const items:BedrockProject[]=[];
    for(const row of data.items.slice(0,bedrockPageSize)) {
      if(row?.classId!==classes[q.kind] || !count(row.id)) continue;
      items.push(summarize(row,q.kind));
      this.remember(row.id,row.url);
    }
    const total=Math.min(10000,count(data.totalCount));
    if(this.pages.size>=40)this.pages.delete(this.pages.keys().next().value!);
    this.pages.set(key,{items,total,expires:Date.now()+180000});
    return {items,total};
  }
  private remember(id:number,url:unknown) {
    if (this.urls.size>=1200) this.urls.delete(this.urls.keys().next().value!);
    try {this.urls.set(id,official(url));} catch { /* Not all projects expose a web page. */ }
  }
  async details(id:number):Promise<BedrockDetails> {
    const cached=this.detailsCache.get(contentId(id));
    if(cached && cached.expires>Date.now()) return cached.detail;
    const args=['curseforge','show',String(id),'--files'];
    const v:any=await this.run([...args,'--description']).catch(()=>this.run(args));
    if(v?.id!==id || !Object.hasOwn(classNames,v.class)) throw Error('该项目不属于基岩版模组分区');
    const result:BedrockDetails={
      ...summarize(v,classNames[v.class]),description:text(v.description,14000),categories:strings(v.categories),
      files:(Array.isArray(v.files)?v.files:[]).slice(0,500).filter((f:any)=>count(f?.id)).map((f:any)=>({
        id:f.id,name:text(f.name),fileName:text(f.fileName),size:count(f.size),versions:strings(f.gameVersions),
        downloadable:f.downloadable===true && typeof f.fileName==='string' && /^[^\\/:*?"<>|\u0000-\u001f]+\.(mcaddon|mcpack|zip)$/i.test(f.fileName),
      })),
    };
    this.remember(id,v.website);
    if(this.detailsCache.size>=60) this.detailsCache.delete(this.detailsCache.keys().next().value!);
    this.detailsCache.set(id,{expires:Date.now()+120000,detail:result});
    return result;
  }
  async projectUrl(id:number) {
    if(!this.urls.has(id))await this.details(id);
    return official(this.urls.get(id));
  }
  private async thumbnail(id:number) {
    const data=await this.widget.json<{thumbnail?:string}>('https://api.cfwidget.com/'+id);
    const url=data.thumbnail;
    if(typeof url!=='string' || !/^https:\/\/(?:media|static|mediafilez)\.forgecdn\.net\/avatars\/[a-z0-9_./%-]+\.(?:png|jpe?g|webp|gif)$/i.test(url))return null;
    const response=await this.media.response(url,AbortSignal.timeout(6500));
    const reader=response.body?.getReader();
    if(!reader)return null;
    const type=response.headers.get('content-type')?.split(';')[0];
    const chunks:Uint8Array[]=[];
    let size=0;
    try {
      if(!type || !/^image\/(png|jpeg|gif|webp)$/.test(type)) return null;
      while(true) {
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>512*1024)return null;
        chunks.push(value);
      }
      return size?'data:'+type+';base64,'+Buffer.concat(chunks).toString('base64'):null;
    } finally { await reader.cancel().catch(()=>{}); }
  }
  icon(id:number) {
    contentId(id);
    const cached=this.icons.get(id);
    if(cached)return cached;
    if(this.icons.size>=48)this.icons.delete(this.icons.keys().next().value!);
    const result=this.thumbnail(id).catch(()=>null);
    this.icons.set(id,result);
    void result.then(url=>{ if(!url && this.icons.get(id)===result)this.icons.delete(id); });
    return result;
  }
  private async target(build:BedrockBuild,writing=false) {
    const key=instanceName(buildId(build));
    const item=(await this.versions.installed()).find(x=>instanceName(x)===key);
    if(!item)throw Error('未找到指定的基岩版固定实例，请重新选择');
    if(writing && item.running)throw Error('请先关闭目标游戏再安装附加包');
    if(writing && !item.isolated)throw Error('此旧版共用存档，暂不直接写入。请选择支持隔离的基岩版实例。');
    return key;
  }
  async packs(build:BedrockBuild):Promise<BedrockPack[]> {
    const key=await this.target(build);
    const data=await this.run(['pack','list','-i',key,'--kind','resource','--kind','behavior']);
    if(!Array.isArray(data))throw Error('无法读取本地基岩版资源');
    return data.map(p=>({name:text(p.name)||text(p.id),version:text(p.version),kind:text(p.kind),description:text(p.description,400)}));
  }
  private queue(build:BedrockBuild,label:string,job:(key:string,ctx:TaskContext)=>Promise<void>) {
    return this.tasks.start('基岩版模组 · '+label+' → '+build.version,async ctx=>{
      const key=await this.target(build,true);
      ctx.signal.throwIfAborted();
      if(this.busy.has(key))throw Error('目标实例正在安装其他附加包，请稍后重试');
      this.busy.add(key);
      try {await job(key,ctx);} finally {this.busy.delete(key);}
    });
  }
  async install(input:BedrockInstall) {
    const {target,projectId,fileId}=bedrockInstall(input);
    const project=await this.details(projectId);
    if(!project.files.some(x=>x.id===fileId && x.downloadable && matchesBedrock(x.versions,target.version)))
      throw Error('项目没有适配此实例的指定文件');
    return this.queue(target,project.name,async(key,ctx)=>{
      const result:any=await this.run(['curseforge','install',String(projectId),'--file',String(fileId),'-i',key],ctx);
      if(result?.projectId!==projectId || result?.fileId!==fileId || result?.instance!==key || result?.status==='skipped')
        throw Error('未确认所选文件已经导入，请查看已安装列表');
    });
  }
  importFile(build:BedrockBuild,path:string) {
    if(!['.mcpack','.mcaddon'].includes(extname(path).toLowerCase()))throw Error('请选择 .mcpack 或 .mcaddon 文件');
    return this.queue(build,basename(path),async(key,ctx)=>{
      if(!(await lstat(path)).isFile())throw Error('本地文件不可用');
      await this.run(['pack','import',path,'-i',key],ctx);
    });
  }
}
