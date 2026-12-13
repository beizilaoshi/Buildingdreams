/** authlib-injector launcher drag-and-drop URI, not an executable URL. */
export function externalAuthDrop(raw:string):string|null {
  if(typeof raw!=='string'||raw.length>8192)return null;
  const text=raw.trim();
  if(!text.startsWith('authlib-injector:yggdrasil-server:'))return null;
  try{
    const url=new URL(decodeURIComponent(text.slice('authlib-injector:yggdrasil-server:'.length)));
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.href.length>2048)return null;
    return url.href;
  }catch{return null;}
}
