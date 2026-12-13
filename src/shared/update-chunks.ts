import { createHash } from 'node:crypto';
export interface UpdateChunk { size:number; sha256:string }
export interface UpdateFile { path:string; size:number; sha256:string; url:string; chunks:UpdateChunk[] }
export interface UpdateManifest { schema:1; version:string; platform:'win32'; arch:'x64'; files:UpdateFile[] }
export const hashBytes=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex');
const gear=Array.from({length:256},(_,i)=>{let value=i+1;for(let n=0;n<4;n++)value=(Math.imul(value,1664525)+1013904223)>>>0;return value;});
/** Content-defined boundaries survive insertions; fixed offsets would re-download shifted assets. */
export function chunkBytes(data:Uint8Array):Array<UpdateChunk & {offset:number}>{
 const chunks:Array<UpdateChunk & {offset:number}>=[];let start=0,rolling=0;
 for(let i=0;i<data.length;i++){
  rolling=((rolling<<1)+gear[data[i]])>>>0;
  const size=i-start+1;
  if(size>=65536&&((rolling&0x3ffff)===0||size>=1048576)){
   chunks.push({offset:start,size,sha256:hashBytes(data.subarray(start,i+1))});start=i+1;rolling=0;
  }
 }
 if(start<data.length)chunks.push({offset:start,size:data.length-start,sha256:hashBytes(data.subarray(start))});
 return chunks;
}
