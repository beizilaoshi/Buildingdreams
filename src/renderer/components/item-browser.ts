import {api,button,e,input,notify} from '../ui';
import type {CatalogItem,WorldChange,WorldDetail,WorldSlot} from '../../shared/world';
import './item-browser.css';

const inventoryBox='Inventory',enderBox='EnderItems';
type Box=WorldSlot['box'];
const range=(length:number,start=0)=>Array.from({length},(_,i)=>i+start);
const emptyImage='./assets/logos/mengmiao-404.png';
const dragType='application/x-zhumeng-item';
const key=(box:Box,slot:number)=>box+slot;
export function itemBrowser(id:string){
  let pending:Promise<CatalogItem[]>|undefined;
  const icons=new Map<string,string>();
  return function mount(body:HTMLElement,d:WorldDetail,change:WorldChange,update:()=>void){
    if(!d.boxes.length){body.append(e('p','muted','当前世界没有可编辑的单人背包。'));return;}
    const page=e('div','item-workbench'),left=e('div','player-bag'),right=e('div','item-picker');
    const top=e('div','bag-top'),grid=e('div','bag-grids'),controls=e('div','bag-controls'),caption=e('span','bag-caption');
    const catalog=e('div','item-results'),status=e('span','muted item-status'),search=input('','搜索物品、模组或英文名');
    const qty=input('1'),filter=document.createElement('select');
    search.type='search';search.setAttribute('aria-label','搜索物品');
    filter.setAttribute('aria-label','物品来源');
    qty.type='number';qty.min='1';qty.max='64';qty.setAttribute('aria-label','物品数量');
    for(const [name,value] of [['全部','all'],['原版','vanilla'],['模组','mods']])filter.add(new Option(name,value));
    const boxNames={Inventory:'玩家背包',EnderItems:'末影箱'};
    let box=d.boxes[0],selected=box===inventoryBox?9:0;
    let rows:CatalogItem[]=[],names=new Map<string,CatalogItem>(),pageIndex=0;
    const cells=new Map<number,HTMLButtonElement>();
    const originals=new Map(d.slots.map(x=>[key(x.box,x.slot),x]));
    const lookup=(slot:number)=>change.slots.find(x=>x.box===box&&x.slot===slot)??originals.get(key(box,slot));
    const nameOf=(id:string)=>names.get(id)?.name??id.split(':').pop()!.replace(/_/g,' ');
    const icon=(id:string)=>{
      const img=document.createElement('img');
      img.draggable=false;img.alt=nameOf(id);img.dataset.item=id;
      img.src=icons.get(id)||emptyImage;
      img.onerror=()=>{img.onerror=null;img.src=emptyImage;};
      return img;
    };
    const waiting=new Set<string>();
    async function paint(){
      if(!pending)return;
      const needed=new Set<string>();
      for(const img of Array.from(page.querySelectorAll<HTMLImageElement>('img[data-item]'))){
        const value=img.dataset.item!;
        if(!icons.has(value)&&!waiting.has(value))needed.add(value);
      }
      if(!needed.size)return;
      const ids=[...needed];ids.forEach(x=>waiting.add(x));
      try{
        for(let offset=0;offset<ids.length;offset+=72){
          const chunk=ids.slice(offset,offset+72);
          const data=await api('worlds.icons',{id,ids:chunk});
          for(const value of chunk)icons.set(value,data[value]||emptyImage);
        }
        for(const img of Array.from(page.querySelectorAll<HTMLImageElement>('img[data-item]'))){
          const url=icons.get(img.dataset.item!);
          if(url&&img.src!==url)img.src=url;
        }
      }catch(err){if(page.isConnected)notify(err);}
      finally{ids.forEach(x=>waiting.delete(x));}
    }
    function write(slot:number,item?:WorldSlot){
      change.slots=change.slots.filter(x=>x.box!==box||x.slot!==slot);
      const old=originals.get(key(box,slot));
      if(item?.count){
        const origin=item.origin===slot?undefined:item.origin;
        if(item.fresh||origin!==undefined||old?.id!==item.id||old.count!==item.count)change.slots.push({...item,box,slot,origin});
      }else if(old)change.slots.push({box,slot,id:'',count:0});
    }
    function count(){
      const n=Number(qty.value);
      if(!Number.isInteger(n)||n<1||n>64)throw Error('数量需为 1 到 64 的整数');
      return n;
    }
    function place(item:string,slot:number){
      if(!names.has(item))return;
      const fresh=originals.get(key(box,slot))?.id===item&&lookup(slot)?.id!==item;
      write(slot,{box,slot,id:item,count:count(),fresh:fresh||lookup(slot)?.fresh});selected=slot;redraw();update();
    }
    function move(from:number,to:number){
      if(from===to||!cells.has(from))return;
      const carry=(slot:number)=>{
        const x=lookup(slot);
        if(!x?.count)return;
        const origin=x.fresh?undefined:x.origin??(originals.get(key(box,slot))?.id===x.id?slot:undefined);
        return {...x,origin,fresh:origin===undefined};
      };
      const source=carry(from),dest=carry(to);
      if(!source)return;
      write(from,dest);write(to,source);selected=to;redraw();update();
    }
    const apply=button('改数量',()=>{
      const item=lookup(selected);if(!item?.count)return;
      write(selected,{...item,count:count()});redraw();update();
    },'quiet');
    const clear=button('清空',()=>{write(selected);redraw();update();},'quiet');
    function redraw(){
      for(const [slot,cell] of cells){
        const value=lookup(slot),filled=!!value?.count;
        const label=cell.dataset.label!;
        cell.setAttribute('aria-pressed',String(slot===selected));
        cell.classList.toggle('edited',change.slots.some(x=>x.box===box&&x.slot===slot));
        cell.title=filled?nameOf(value!.id)+' × '+value!.count+' · '+label:label+' · 空';
        cell.draggable=filled;
        cell.replaceChildren();
        if(filled){
          cell.append(icon(value!.id));
          if(value!.count>1)cell.append(e('b','',String(value!.count)));
        }else if(cell.dataset.short)cell.append(e('span','',cell.dataset.short));
      }
      const item=lookup(selected);
      apply.disabled=clear.disabled=!item?.count;
      caption.textContent=cells.get(selected)?.dataset.label+' · '+(item?.count?nameOf(item.id)+' × '+item.count:'空');
      caption.title=caption.textContent;
      if(rows.length)void paint();
    }
    let drag:{item?:string;slot?:number}|undefined;
    function draggable(cell:HTMLElement,get:()=>typeof drag){
      cell.ondragstart=ev=>{
        if(!ev.dataTransfer)return;
        drag=get();if(!drag){ev.preventDefault();return;}
        ev.dataTransfer.setData(dragType,'item');
        ev.dataTransfer.effectAllowed=drag.item?'copy':'move';
      };
      cell.ondragend=()=>{drag=undefined;cells.forEach(c=>c.classList.remove('drop-target'));};
    }
    function group(title:string,slots:number[],labels?:string[]){
      const layout=e('div','slot-grid');
      slots.forEach((slot,i)=>{
        const label=title+' '+(labels?.[i]??i+1);
        const cell=button('',()=>{selected=slot;redraw();},'slot');
        cell.dataset.label=label;cell.dataset.short=labels?.[i]??'';
        cell.setAttribute('aria-label',label);
        draggable(cell,()=>lookup(slot)?.count?{slot}:undefined);
        cell.ondragover=ev=>{
          if(!drag||!ev.dataTransfer?.types.includes(dragType))return;
          ev.preventDefault();ev.stopPropagation();ev.dataTransfer.dropEffect=drag.item?'copy':'move';cell.classList.add('drop-target');
        };
        cell.ondragleave=()=>cell.classList.remove('drop-target');
        cell.ondrop=ev=>{
          if(!drag||!ev.dataTransfer?.types.includes(dragType))return;
          ev.preventDefault();ev.stopPropagation();cell.classList.remove('drop-target');
          const source=drag;drag=undefined;
          try{if(source.item)place(source.item,slot);else if(source.slot!==undefined)move(source.slot,slot);}
          catch(error){notify(error);}
        };
        cells.set(slot,cell);layout.append(cell);
      });
      grid.append(e('h3','',title),layout);
    }
    function showBag(){
      grid.replaceChildren();top.replaceChildren();cells.clear();
      for(const b of d.boxes){
        const btn=button(boxNames[b],()=>{box=b;selected=b===inventoryBox?9:0;showBag();},'quiet');
        btn.setAttribute('aria-pressed',String(box===b));top.append(btn);
      }
      top.append(e('span','muted',d.name));
      if(box===inventoryBox){
        group('主背包',range(27,9));group('快捷栏',range(9));
        group('装备',[103,102,101,100,-106],['头盔','胸甲','护腿','靴子','副手']);
      }else group('末影箱',range(27));
      redraw();
    }
    const prev=button('上一页',()=>{pageIndex--;renderCatalog();},'quiet');
    const next=button('下一页',()=>{pageIndex++;renderCatalog();},'quiet');
    function renderCatalog(){
      const query=search.value.trim().toLowerCase();
      const result=rows.filter(x=>{
        if(filter.value==='vanilla'&&!x.id.startsWith('minecraft:')||filter.value==='mods'&&x.id.startsWith('minecraft:'))return false;
        return !query||[x.name,x.english,x.id,x.source].some(v=>v?.toLowerCase().includes(query));
      });
      if(query)result.sort((a,b)=>Number(b.name===query)-Number(a.name===query)||Number(b.name.startsWith(query))-Number(a.name.startsWith(query)));
      const limit=48,pages=Math.max(1,Math.ceil(result.length/limit));
      pageIndex=Math.max(0,Math.min(pageIndex,pages-1));
      prev.disabled=pageIndex===0;next.disabled=pageIndex>=pages-1;
      status.textContent=result.length+' 件 · '+(pageIndex+1)+' / '+pages;
      catalog.replaceChildren();catalog.scrollTop=0;
      for(const row of result.slice(pageIndex*limit,pageIndex*limit+limit)){
        const card=button('',()=>place(row.id,selected),'catalog-item');
        card.draggable=true;card.title=row.name+' · '+row.source+'\n'+row.id;
        card.setAttribute('aria-label',row.name+' · '+row.source);
        card.append(icon(row.id),e('span','',row.name));
        draggable(card,()=>({item:row.id}));catalog.append(card);
      }
      if(!result.length)catalog.append(e('p','muted','没有匹配的物品'));
      void paint();
    }
    function searchNow(){pageIndex=0;renderCatalog();}
    search.oninput=filter.onchange=searchNow;
    const nav=e('div','item-pages'),tools=e('div','item-tools');
    nav.append(prev,status,next);tools.append(search,filter);
    controls.append(e('span','','数量'),qty,apply,clear);
    left.append(top,grid,caption,controls,e('p','muted','从物品库拖入，或先选槽位再点物品。拖动已有物品可交换位置。'));
    right.append(tools,catalog,nav);page.append(left,right);body.append(page);
    catalog.append(e('p','muted','正在读取本地物品和模组…'));prev.disabled=next.disabled=true;
    showBag();
    pending??=api('worlds.items',id);
    void pending.then(items=>{
      if(!page.isConnected)return;
      rows=items;names=new Map(items.map(x=>[x.id,x]));
      redraw();renderCatalog();
    }).catch(err=>{pending=undefined;catalog.replaceChildren(e('p','error',String(err)));});
  };
}
