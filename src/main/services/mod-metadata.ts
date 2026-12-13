import { open, readAllEntries, openEntryReadStream } from "@xmcl/unzip";
import { validateArchive } from "./archive";
import type { LocalMod } from "../../shared/content";
import {readFile,stat,mkdir,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import Piscina from 'piscina';
type Metadata = Pick<LocalMod, "name" | "version" | "loader" | "parseWarning" | "modId" | "icon">;
function label(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 256 && !/[\x00-\x1f]/.test(value) && !value.includes("${") ? value.trim() : undefined;
}
// Only single-line quoted literal fields in the first [[mods]] table are supported.
// This deliberately does not claim to implement TOML interpolation or multiline strings.
function toml(text: string): { name?: string; version?: string } {
  // Fail closed on unsupported multiline strings before interpreting any apparent field.
  // Otherwise description content could impersonate a displayName assignment.
  if (text.includes('"""') || text.includes("'''")) throw new Error("不支持多行 TOML 字符串");
  for (const line of text.split(/\r?\n/)) {
    let quote: string | undefined;
    for (let index = 0; index < line.length; index++) {
      const char = line[index];
      if (!quote) {
        if (char === "#") break;
        if (char === '"' || char === "'") quote = char;
      } else if (char === "\\" && quote === '"') index++;
      else if (char === quote) quote = undefined;
    }
    if (quote) throw new Error("不支持未闭合的 TOML 字符串");
  }
  const first = text.split(/^\s*\[\[mods\]\]\s*$/m)[1]?.split(/^\s*\[/m)[0];
  if (!first) throw new Error("不支持的 TOML 元数据结构");
  const field = (key: string) => label(first.match(new RegExp("^[ \\t]*"+key+"[ \\t]*=[ \\t]*([\"'])([^\"'\\r\\n\\\\]*)\\1[ \\t]*(?:#.*)?$", "m"))?.[2]);
  const name=field("displayName"),version=field("version");
  if (!name && !version) throw new Error("不支持的 TOML 元数据字段");
  return {name,version};
}
const metadataRequests=new Map<string,Promise<Metadata>>();
let metadataPool:Piscina|undefined;
async function extractMetadata(path:string):Promise<Metadata>{
  // Source-only previews have no emitted worker; retain the in-process reader there.
  const worker=join(__dirname,'mod-metadata-worker.js');
  if(!existsSync(worker))return readMetadata(path);
  try{
    metadataPool??=new Piscina({filename:worker,minThreads:0,maxThreads:Math.min(4,Math.max(1,availableParallelism()-1)),idleTimeout:30000,maxQueue:64});
    return await metadataPool.run(path);
  }catch{return readMetadata(path);}
}
export async function modMetadata(path:string):Promise<Metadata>{
  const info=await stat(path);
  const key=createHash('sha256').update(`${path}:${info.size}:${info.mtimeMs}:${info.ctimeMs}`).digest('hex');
  const existing=metadataRequests.get(key);if(existing)return existing;
  const request=(async()=>{
    const directory=join(tmpdir(),'zhumeng-mod-display-v1'),file=join(directory,key+'.json');
    try{
      const bytes=await readFile(file);
      if(bytes.length<=400*1024){const cached=JSON.parse(bytes.toString('utf8'));if(cached&&typeof cached==='object'&&!Array.isArray(cached)&&Object.entries(cached).every(([key,value])=>['name','version','loader','parseWarning','modId','icon'].includes(key)&&typeof value==='string')&&(!cached.icon||/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(cached.icon)))return cached as Metadata;}
    }catch{}
    const metadata=await extractMetadata(path);
    if(!metadata.parseWarning){
      try{await mkdir(directory,{recursive:true});const temporary=join(directory,key+'-'+randomUUID()+'.tmp');await writeFile(temporary,JSON.stringify(metadata));await rename(temporary,file);}catch{}
    }
    return metadata;
  })();
  if(metadataRequests.size>=4096)metadataRequests.delete(metadataRequests.keys().next().value!);
  metadataRequests.set(key,request);
  try{return await request;}catch(error){metadataRequests.delete(key);throw error;}
}
export async function readMetadata(path: string): Promise<Metadata> {
  let close: (()=>void)|undefined;
  let expired=false;
  let timer: ReturnType<typeof setTimeout>|undefined;
  const timeout = new Promise<Metadata>(resolve=>{
    timer=setTimeout(()=>{expired=true;close?.();resolve({parseWarning:'读取元数据超时，已保留文件名显示'});},2000);
  });
  const read = async ():Promise<Metadata> => {
  try {
    // JAR central directories contain thousands of entries. File-backed yauzl
    // performs a disk read per entry; a bounded buffer removes that latency.
    const size=(await stat(path)).size;
    const zip = await open(size<=32*1024*1024?await readFile(path):path,{lazyEntries:true,autoClose:false,strictFileNames:true});
    close=()=>zip.close();
    if(expired){zip.close();return {parseWarning:'读取元数据超时'};}
    const archive = {
      entries: [] as Awaited<ReturnType<typeof readAllEntries>>,
      close:()=>zip.close(),
      async read(name:string,limit:number) {
        const entry=this.entries.find(e=>e.fileName===name);
        if(!entry || entry.uncompressedSize>limit)throw new Error("元数据过大");
        const stream=await openEntryReadStream(zip,entry),chunks:Buffer[]=[];let size=0;
        try {for await(const chunk of stream){size+=chunk.length;if(size>limit||size>entry.uncompressedSize)throw new Error("元数据大小无效");chunks.push(chunk);}if(size!==entry.uncompressedSize)throw new Error("元数据大小无效");return Buffer.concat(chunks);}
        finally{stream.destroy();}
      }
    };
    try {
      if(zip.entryCount>20000)throw new Error("JAR 条目过多");
      // Consume yauzl events directly: the helper generator can remain pending
      // after malformed archive events, leaving the entire Mod scan unresolved.
      archive.entries=await new Promise<Awaited<ReturnType<typeof readAllEntries>>>((resolve,reject)=>{
        const entries: Awaited<ReturnType<typeof readAllEntries>>=[];
        const cleanup=()=>{zip.removeListener('entry',entry);zip.removeListener('end',end);zip.removeListener('error',error);zip.removeListener('close',closed);};
        const error=(cause:Error)=>{cleanup();reject(cause);};
        const closed=()=>error(new Error('JAR 在解析完成前关闭'));
        const end=()=>{cleanup();resolve(entries);};
        const entry=(value:Awaited<ReturnType<typeof readAllEntries>>[number])=>{
          entries.push(value);
          if(entries.length>20000){error(new Error('JAR 条目过多'));return;}
          zip.readEntry();
        };
        zip.on('entry',entry).once('end',end).once('error',error).once('close',closed);
        zip.readEntry();
      });
      validateArchive(archive.entries.map(e=>({path:e.fileName,size:e.uncompressedSize,symlink:((e.externalFileAttributes>>>16)&0xf000)===0xa000})));
      const icon = async(value:unknown):Promise<string|undefined>=>{
        if(value&&typeof value==='object')value=Object.entries(value).sort((a,b)=>Math.abs(Number(a[0])-64)-Math.abs(Number(b[0])-64))[0]?.[1];
        if(typeof value!=='string'||!archive.entries.some(e=>e.fileName===value))return;
        try{
          const bytes=await archive.read(value,256*1024);
          const mime=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':undefined;
          if(mime)return `data:${mime};base64,${bytes.toString('base64')}`;
        }catch{}
      };
      for (const [file, loader] of [["fabric.mod.json","fabric"],["quilt.mod.json","quilt"],["META-INF/neoforge.mods.toml","neoforge"],["META-INF/mods.toml","forge"]] as const) {
        if (!archive.entries.some(e => e.fileName === file)) continue;
        const text = (await archive.read(file, 128 * 1024)).toString("utf8");
        if (file.endsWith(".toml")) {
          const value=toml(text);
          const modId=label(text.split(/^\s*\[\[mods\]\]\s*$/m)[1]?.match(/^[ \t]*modId[ \t]*=[ \t]*["']([^"'\r\n]+)["']/m)?.[1]);
          const image=await icon(text.match(/^[ \t]*logoFile[ \t]*=[ \t]*["']([^"'\r\n]+)["']/m)?.[1]);
          return {...value,...(modId?{modId}:{}),loader,...(image?{icon:image}:{})};
        }
        const data = JSON.parse(text);
        const info = loader === "quilt" ? data.quilt_loader : data;
        if (!info || typeof info !== "object") throw new Error("无效元数据");
        const name = label(loader === "quilt" ? info.metadata?.name : info.name), version = label(info.version);
        const modId=label(loader === "quilt" ? info.id : info.id);
        if (!name && !version) throw new Error("元数据没有可验证名称或版本");
        const image=await icon(loader==='quilt'?info.metadata?.icon:info.icon);
        return {name,version,...(modId?{modId}:{}),loader,...(image?{icon:image}:{})};
      }
      const legacy=archive.entries.find(e=>e.fileName==="mcmod.info");
      if(legacy){
        const info=JSON.parse((await archive.read("mcmod.info",128*1024)).toString("utf8"));
        const first=Array.isArray(info)?info[0]:Array.isArray(info?.modList)?info.modList[0]:info;
        if(first&&typeof first==="object"){
          const name=label(first.name),version=label(first.version),modId=label(first.modid);
          if(name||version||modId)return {...(name?{name}:{}),...(version?{version}:{}),...(modId?{modId}:{}),loader:"forge"};
        }
      }
      const manifest=archive.entries.find(e=>e.fileName==="META-INF/MANIFEST.MF");
      if(manifest){
        const text=(await archive.read("META-INF/MANIFEST.MF",64*1024)).toString("utf8").replace(/\r?\n[ \t]/g,"");
        const get=(key:string)=>label(text.match(new RegExp(`^${key}:\\s*(.+)$`,`im`))?.[1]);
        const name=get("Implementation-Title")??get("Bundle-Name")??get("Specification-Title");
        const version=get("Implementation-Version")??get("Bundle-Version")??get("Specification-Version");
        if(name||version)return {...(name?{name}:{}),...(version?{version}:{})};
      }
      return {};
    } finally {archive.close();}
  } catch {return {parseWarning:"无法读取或不支持的 Mod 元数据"};}
  };
  try{return await Promise.race([read(),timeout]);}
  finally{clearTimeout(timer);}
}
