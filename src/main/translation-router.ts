import type { CommandRouter } from './ipc';
export function registerTranslation(router: CommandRouter, translate:(text:string)=>Promise<string>) {
 const cache=new Map<string,string>();
 router.register('content.translate',value=>{if(typeof value!=='string'||!value.trim()||value.length>4000)throw Error('翻译文字长度需为 1–4000 字');return value;},async text=>{
  if(cache.has(text))return cache.get(text)!;
  const chunks=text.match(/[^.!?\n]+[.!?\n]*|[.!?\n]+/g)??[text];const result:string[]=[];
  for(const chunk of chunks){for(let i=0;i<chunk.length;i+=240)result.push(await translate(chunk.slice(i,i+240)));}
  const translated=result.join(' ');if(!translated.trim())throw Error('未生成译文');
  if(cache.size>=500)cache.clear();cache.set(text,translated);return translated;
 });
}
