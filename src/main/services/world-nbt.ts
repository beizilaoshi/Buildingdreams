// Index big-endian Java NBT by byte span. Unknown mod data, numeric types,
// compound order and Java modified UTF-8 survive unrelated edits verbatim.
export type Tag={type:number;start:number;end:number;v?:number|string|bigint;fields?:Map<string,Tag>;list?:Tag[]};
export function textBytes(s:string){
  const bytes:number[]=[];
  for(let i=0;i<s.length;i++){
    const n=s.charCodeAt(i);
    if(n>0&&n<128)bytes.push(n);
    else if(n<2048)bytes.push(192|(n>>6),128|(n&63));
    else bytes.push(224|(n>>12),128|((n>>6)&63),128|(n&63));
  }
  if(bytes.length>65535)throw Error('文本过长');
  return Buffer.from([bytes.length>>8,bytes.length&255,...bytes]);
}
export function parseLevel(b:Buffer,standalonePlayer=false){
  let p=0,nodes=0;
  function take(n:number){if(n<0||p+n>b.length)throw Error('存档数据不完整');const from=p;p+=n;return from;}
  function str(){
    const length=b.readUInt16BE(take(2)),start=take(length);
    let s='';
    for(let i=start;i<p;){
      const a=b[i++];
      if(a<128)s+=String.fromCharCode(a);
      else if(a<224)s+=String.fromCharCode((a&31)<<6|b[i++]&63);
      else if(a<240)s+=String.fromCharCode((a&15)<<12|(b[i++]&63)<<6|b[i++]&63);
      else return b.toString('utf8',start,p);
    }
    return s;
  }
  function tag(type:number,depth:number):Tag{
    if(depth>100||++nodes>350000)throw Error('存档结构过大');
    const t:Tag={type,start:p,end:p};
    switch(type){
      case 1:t.v=b.readInt8(take(1));break;
      case 2:t.v=b.readInt16BE(take(2));break;
      case 3:t.v=b.readInt32BE(take(4));break;
      case 4:t.v=b.readBigInt64BE(take(8));break;
      case 5:t.v=b.readFloatBE(take(4));break;
      case 6:t.v=b.readDoubleBE(take(8));break;
      case 7:case 11:case 12:take(b.readInt32BE(take(4))*(type===7?1:type===11?4:8));break;
      case 8:t.v=str();break;
      case 9:{
        const kind=b[take(1)],count=b.readInt32BE(take(4));
        if(count<0||count>350000)throw Error('无效列表');
        t.list=[];for(let i=0;i<count;i++)t.list.push(tag(kind,depth+1));break;
      }
      case 10:{
        t.fields=new Map();
        for(let kind=b[take(1)];kind;kind=b[take(1)]){
          const key=str();if(t.fields.has(key))throw Error('存档含重复字段');
          t.fields.set(key,tag(kind,depth+1));
        }
        break;
      }
      default:throw Error('未知 NBT 类型');
    }
    t.end=p;return t;
  }
  if(b[take(1)]!==10)throw Error('不支持的存档格式');
  str();const root=tag(10,0).fields;
  const data=standalonePlayer?root:root?.get('Data')?.fields;
  if(!data||p!==b.length)throw Error('世界数据不完整');
  return data;
}
export function numeric(type:number,n:number){
  const b=Buffer.alloc(8);
  const end=type===1?b.writeInt8(n):type===2?b.writeInt16BE(n):type===3?b.writeInt32BE(n):
    type===4?b.writeBigInt64BE(BigInt(n)):type===5?b.writeFloatBE(n):type===6?b.writeDoubleBE(n):0;
  if(!end)throw Error('字段类型不匹配');
  return b.subarray(0,end);
}
export function replaceTags(raw:Buffer,edits:Map<Tag,Buffer>){
  let pos=0;const parts:Buffer[]=[];
  for(const [t,b] of [...edits].sort(([a],[b])=>a.start-b.start)){
    if(t.start<pos)throw Error('字段冲突');
    parts.push(raw.subarray(pos,t.start),b);pos=t.end;
  }
  return Buffer.concat([...parts,raw.subarray(pos)]);
}
