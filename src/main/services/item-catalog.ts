import {decodeTexture,drawItem,sprite,specialItem} from './item-render';
import type {PNG} from 'pngjs';
import { open as openZip, readAllEntries } from '@xmcl/unzip';
import { closeSync, openSync, readSync, fstatSync, lstatSync } from 'node:fs';
import { readFile, readdir, lstat } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { parentPort,workerData } from 'node:worker_threads';
import type { Instance } from '../../shared/types';
import type { CatalogItem } from '../../shared/world';
import { safeDestination } from './network';

type Archive={file:string;size:number;mtime:number};
type Resource={jar:Archive;offset:number;compressed:number;size:number;method:number};
const resourceName=/^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const clean=(s:string)=>s.replace(/§./g,'').trim().slice(0,100);
function parseJson(bytes:Buffer|undefined){
  try{return bytes?JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,'')):undefined;}catch{return;}
}

// Keep only offsets between requests. No JAR handles remain open when a mod is disabled.
class Reader {
  private files=new Map<Archive,number>();
  close(){for(const fd of this.files.values())closeSync(fd);this.files.clear();}
  read(ref:Resource|undefined,max:number){
    if(!ref||!ref.size||ref.size>max||ref.compressed>max+4096)return;
    const {jar,offset,compressed,size,method}=ref;
    try{
      let fd=this.files.get(jar);
      if(fd===undefined){
        if(this.files.size>=32)this.close();
        if(!lstatSync(jar.file).isFile())return;
        fd=openSync(jar.file,'r');this.files.set(jar,fd);
      }
      const stat=fstatSync(fd);
      if(stat.size!==jar.size||stat.mtimeMs!==jar.mtime)return;
      const head=Buffer.alloc(30);
      if(readSync(fd,head,0,30,offset)!==30||head.readUInt32LE(0)!==0x04034b50)return;
      const start=offset+30+head.readUInt16LE(26)+head.readUInt16LE(28);
      const buf=Buffer.alloc(compressed);
      if(readSync(fd,buf,0,compressed,start)!==compressed)return;
      const bytes=method===0?buf:inflateRawSync(buf,{maxOutputLength:max});
      if(bytes.length===size)return bytes;
    }catch{return;}
  }
}

export class ItemCatalog {
  private files=new Map<string,Resource>();
  private names=new Map<string,string>();
  private en=new Map<string,string>();
  private ids=new Set<string>();
  private aliases=new Map<string,string>();
  private sources=new Map<string,string>();
  private lang(bytes:Buffer|undefined,chinese:boolean){
    if(!bytes)return;
    const data=parseJson(bytes)??Object.fromEntries(bytes.toString().split(/\r?\n/).map(x=>[x.split('=')[0],x.slice(x.indexOf('=')+1)]));
    for(const [key,value] of Object.entries(data)){
      if(typeof value!=='string'||!value.trim())continue;
      const m=/^(?:item|block|tile)\.([a-z0-9_-]+)\.([a-z0-9_/-]+)(?:\.name)?$/.exec(key);
      if(m)(chinese?this.names:this.en).set(m[1]+':'+m[2],clean(value));
      if(key.endsWith('.name'))this.aliases.set(key.slice(0,-5).split('.').pop()!.toLowerCase(),clean(value));
    }
  }
  private async jar(file:string,vanilla:boolean){
    const info=await lstat(file);
    if(!info.isFile()||info.size>512*1024*1024)return;
    const jar={file,size:info.size,mtime:info.mtimeMs};
    const zip=await openZip(info.size<64*1024*1024?await readFile(file):file,{lazyEntries:true,autoClose:false,strictFileNames:true});
    const reader=new Reader();
    try{
      if(zip.entryCount>150000)return;
      const entries=await readAllEntries(zip);
      const languages:{ref:Resource;zh:boolean}[]=[];
      for(const entry of entries){
        if(entry.isEncrypted()||![0,8].includes(entry.compressionMethod)||entry.fileName.length>320)continue;
        const ref={jar,offset:entry.relativeOffsetOfLocalHeader,size:entry.uncompressedSize,compressed:entry.compressedSize,method:entry.compressionMethod};
        if(!vanilla&&entry.fileName==='fabric.mod.json'){
          const mod=parseJson(reader.read(ref,256*1024));
          if(typeof mod?.id==='string'&&typeof mod.name==='string')this.sources.set(mod.id,clean(mod.name));
        }
        const path=/^assets\/([a-z0-9_.-]+)\/(.+)$/.exec(entry.fileName);
        if(!path)continue;
        const [,ns,part]=path;
        if(/^lang\/(en_us|zh_cn)\.(json|lang)$/i.test(part)&&languages.length<40){
          languages.push({ref,zh:part.toLowerCase().includes('zh_cn')});continue;
        }
        const key=/^(textures|models|items)\/([a-z0-9_./-]+)\.(json|png)$/.exec(part);
        if(!key||this.files.size>=450000)continue;
        const [,kind,name]=key;
        this.files.set(kind+'/'+ns+':'+name,ref);
        const item=kind==='items'?name:kind==='models'&&name.startsWith('item/')?name.slice(5):'';
        if(item&&item.length<150&&!item.includes('..')&&!item.includes('/')&&!item.startsWith('template_')&&this.ids.size<60000)
          this.ids.add(ns+':'+item);
      }
      for(const {ref,zh} of languages)this.lang(reader.read(ref,4*1024*1024),zh);
    }finally{reader.close();zip.close();}
  }
  private async language(root:string,asset:string){
    if(!/^[a-z0-9_.-]+$/i.test(asset))return;
    const index=await safeDestination(root,'assets/indexes/'+asset+'.json');
    if((await lstat(index)).size>12*1024*1024)return;
    const objects=parseJson(await readFile(index))?.objects;
    const hash=(objects?.['minecraft/lang/zh_cn.json']??objects?.['minecraft/lang/zh_cn.lang'])?.hash;
    if(!/^[a-f0-9]{40}$/.test(hash))return;
    const file=await safeDestination(root,'assets/objects/'+hash.slice(0,2)+'/'+hash);
    if((await lstat(file)).size<=4*1024*1024)this.lang(await readFile(file),true);
  }
  async build(instance:Instance){
    let asset='';
    for(const ver of new Set([instance.minecraft,instance.versionId])){
      if(!ver||ver.length>200||/[\\/:\0]/.test(ver)||ver==='.'||ver==='..')continue;
      const base='versions/'+ver+'/'+ver;
      try{
        const file=await safeDestination(instance.resourceDir,base+'.json');
        if((await lstat(file)).size<8*1024*1024){
          const profile=parseJson(await readFile(file));asset=profile?.assetIndex?.id||profile?.assets||asset;
        }
      }catch{}
      if(!this.ids.size)try{await this.jar(await safeDestination(instance.resourceDir,base+'.jar'),true);}catch{}
    }
    await this.language(instance.resourceDir,asset).catch(()=>{});
    for(const folder of ['mods','mods/'+instance.minecraft]){
      try{
        const mods=await safeDestination(instance.gameDir,folder);
        for(const entry of await readdir(mods,{withFileTypes:true})){
          if(entry.isFile()&&/\.jar$/i.test(entry.name))await this.jar(await safeDestination(mods,entry.name),false).catch(()=>{});
        }
      }catch{/* A vanilla instance may have no mod directory. */}
    }
    const rows:CatalogItem[]=[];
    for(const id of this.ids){
      const [ns,key]=id.split(':');
      if(id==='minecraft:air'||/^(?:generated|handheld|handheld_rod|builtin|bow_pulling_\d+|clock_\d+|compass_\d+|recovery_compass_\d+)$/.test(key))continue;
      const english=this.en.get(id);
      let name=this.names.get(id);
      if(!name&&ns==='minecraft'&&!english&&!this.aliases.has(key)&&this.en.size>200)continue;
      if(!name&&ns!=='minecraft'){
        for(let split=key.indexOf('_');split>0;split=key.indexOf('_',split+1)){
          const base=this.names.get('minecraft:'+key.slice(split+1)),prefix=this.names.get(ns+':'+key.slice(0,split));
          if(base&&prefix){name=base+prefix.replace(/\s*模板$/,'');break;}
        }
      }
      rows.push({id,name:name||english||this.aliases.get(key)||key.replace(/_/g,' '),english,source:ns==='minecraft'?'原版':this.sources.get(ns)||ns});
    }
    const favorites=['diamond_sword','diamond_pickaxe','diamond_axe','bow','arrow','shield','elytra','torch','golden_apple','diamond','iron_ingot','gold_ingot','emerald','grass_block','stone','oak_planks','crafting_table','furnace','apple','bread','water_bucket','ender_pearl'].map(x=>'minecraft:'+x);
    const order=new Map(favorites.map((id,index)=>[id,index]));
    const rank=(id:string)=>order.get(id)??favorites.length;
    return rows.sort((a,b)=>rank(a.id)-rank(b.id));
  }
  icons(ids:string[]){
    const reader=new Reader(),result:Record<string,string>={};
    try{
      for(const id of ids){
        if(!resourceName.test(id))continue;
        const [ns,name]=id.split(':');
        const full=(key:string)=>key.includes(':')?key:'minecraft:'+key;
        const def=parseJson(reader.read(this.files.get('items/'+id),128*1024))?.model;
        let model=typeof def?.model==='string'?full(def.model):ns+':item/'+name;
        const values=new Map<string,string>();
        let elements,gui;
        const seen=new Set<string>();
        for(let i=0;i<10&&!seen.has(model);i++){
          seen.add(model);
          const json=parseJson(reader.read(this.files.get('models/'+model),512*1024));
          if(!json)break;
          if(Array.isArray(json.elements))elements??=json.elements;
          gui??=json.display?.gui;
          for(const [k,v] of Object.entries(json.textures??{}))if(typeof v==='string'&&!values.has(k))values.set(k,v);
          if(typeof json.parent!=='string')break;
          model=full(json.parent);
        }
        const cache=new Map<string,PNG|undefined>();
        function resolve(key:string){
          let ref=key;
          for(let j=0;j<8&&ref.startsWith('#');j++)ref=values.get(ref.slice(1))||'';
          return ref?full(ref):'';
        }
        const texture=(key:string)=>{
          const path=resolve(key);
          if(!path||cache.size>24)return;
          if(cache.has(path))return cache.get(path);
          const png=reader.read(this.files.get('textures/'+path),128*1024);
          let image;
          if(png&&png.length>=24&&png.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&png.readUInt32BE(16)<=512&&png.readUInt32BE(20)<=2048)
            image=decodeTexture(png);
          cache.set(path,image);
          return image;
        };
        try{
          let bytes=elements?.length?undefined:specialItem(id,texture);
          if(elements?.length)bytes=drawItem(elements,gui??{},texture,id);
          if(!bytes){
            const layers=['#layer0','#layer1','#layer2','#layer3','#layer4'].map(texture).filter((v):v is PNG=>!!v);
            if(!layers.length){
              for(const path of ['item','items','block','blocks'].map(kind=>ns+':'+kind+'/'+name).concat(['#all','#side','#front'])){
                const image=texture(path);
                if(image){layers.push(image);break;}
              }
            }
            bytes=sprite(layers);
          }
          if(bytes)result[id]='data:image/png;base64,'+bytes.toString('base64');
        }catch{/* Unsupported or malformed models use the placeholder. */}
      }
    }finally{reader.close();}
    return result;
  }
}
if(parentPort&&workerData?.kind==='item-catalog'){
  const catalog=new ItemCatalog();
  parentPort.on('message',({serial,ids})=>parentPort!.postMessage({serial,icons:catalog.icons(ids)}));
  void catalog.build(workerData.instance).then(rows=>parentPort!.postMessage({rows}));
}
