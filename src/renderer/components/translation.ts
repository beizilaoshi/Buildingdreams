import { api, button, notify } from '../ui';
export function translationButton(host:HTMLElement){
 let originals:Array<{node:Text;text:string;translated:string}>=[],translated=false;
 const control=button('离线翻译',async()=>{
  if(translated){for(const item of originals)item.node.textContent=item.text;translated=false;control.textContent='离线翻译';return;}
  control.disabled=true;
  try{
   if(!originals.length){
    const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT),items:Array<{node:Text;text:string;translated:string}>=[];
    for(let node=walker.nextNode();node;node=walker.nextNode()){
     const text=node.textContent??'';
     if(!/[a-zA-Z]{3}/.test(text)||node.parentElement?.closest('button,input,select,code,pre,script,style'))continue;
     if(text.length>4000)throw Error('介绍段落过长，暂无法翻译');
     items.push({node:node as Text,text,translated:''});
    }
    let next=0,done=0;await Promise.all(Array.from({length:Math.min(3,items.length)},async()=>{while(next<items.length){const item=items[next++];item.translated=await api('content.translate',item.text);control.textContent=`翻译中 ${++done}/${items.length}`;}}));
    originals=items;
   }
   for(const item of originals)item.node.textContent=item.translated;
   translated=true;control.textContent='显示原文';
  }catch(error){notify(error);control.textContent='重试翻译';}finally{control.disabled=false;}
 },'quiet');
 control.title='XS 本地离线英译中，无需联网；机器译文可能不准确，安装要求请核对原文';return control;
}
