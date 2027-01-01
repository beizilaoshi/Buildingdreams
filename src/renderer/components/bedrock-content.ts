import { api, button, e, go, input, notify, panel } from '../ui';
import { choice } from './choice';
import { bedrockKinds, bedrockPageSize, matchesBedrock, type BedrockFile, type BedrockKind, type BedrockProject, type BedrockSearch } from '../../shared/bedrock-content';
import type { BedrockBuild, BedrockInstance } from '../../shared/types';
import star from 'lucide-static/icons/star.svg?raw';
import './bedrock-content.css';

const storageKey='zhumeng:bedrock-favorites';
const channels={release:'正式版',preview:'预览版',beta:'Beta'};
const targetId=(x:BedrockBuild)=>[x.channel,x.type,x.version].join('-');
const identity=({version,type,channel}:BedrockBuild)=>({version,type,channel});
const downloads=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1});
let lastTarget='';
function favorites():BedrockProject[] {
  try {
    return JSON.parse(localStorage.getItem(storageKey)??'[]').filter((x:BedrockProject)=>
      x && Number.isSafeInteger(x.id) && typeof x.name==='string' && Object.hasOwn(bedrockKinds,x.kind));
  } catch {return [];}
}
function favorite(item:BedrockProject,changed?:()=>void) {
  const toggle=button('',()=>{
    const data=favorites();
    const next=data.some(x=>x.id===item.id)?data.filter(x=>x.id!==item.id):[item,...data];
    localStorage.setItem(storageKey,JSON.stringify(next));
    sync();
    changed?.();
  },'quiet be-star');
  toggle.innerHTML=star;
  const sync=()=>{
    const on=favorites().some(x=>x.id===item.id);
    toggle.setAttribute('aria-pressed',String(on));
    toggle.title=on?'取消收藏':'收藏';
    toggle.setAttribute('aria-label',toggle.title+' '+item.name);
  };
  sync();
  return toggle;
}
function cover(item:BedrockProject) {
  const image=document.createElement('img');
  image.className='be-icon'; image.alt=''; image.referrerPolicy='no-referrer';
  const fallback='./assets/logos/mengmiao-404.png';
  image.src=fallback;
  const visible=new IntersectionObserver(entries=>{
    if(!entries.some(x=>x.isIntersecting))return;
    visible.disconnect();
    void api('bedrock.icon',item.id).then(url=>{
      if(!url||!image.isConnected)return;
      image.onerror=()=>{image.onerror=null;image.src=fallback;};
      image.src=url;
    }).catch(()=>{});
  },{rootMargin:'90px'});
  visible.observe(image);
  return image;
}
function goInstall() {
  go('download');
  document.querySelector<HTMLButtonElement>('.download-edition [data-value="bedrock"]')?.click();
}
function targets(games:BedrockInstance[],onSelect:(b:BedrockInstance)=>void) {
  const box=e('div','be-target');
  const eligible=games.filter(x=>x.isolated);
  if(!eligible.length) {
    box.append(e('span','muted',games.length?'当前版本只支持共享存档，请安装支持隔离的版本。':'还没有固定版本。商店版可在项目官网手动下载导入。'),
      button('安装基岩版',goInstall,'primary'));
    return box;
  }
  const current=eligible.find(x=>targetId(x)===lastTarget)??eligible.find(x=>!x.running)??eligible[0];
  const picker=choice(eligible.map(x=>[targetId(x),x.version+' · '+channels[x.channel]+' · '+x.type.toUpperCase()+(x.running?' · 运行中':'')]),targetId(current),eligible.length>5);
  picker.setAttribute('aria-label','目标基岩版实例');
  picker.onchange=()=>{
    const target=eligible.find(x=>targetId(x)===picker.value)!;
    lastTarget=picker.value;
    onSelect(target);
  };
  box.append(e('strong','','目标实例'),picker);
  onSelect(current);
  return box;
}
function fileRow(project:BedrockProject,file:BedrockFile,target?:BedrockInstance) {
  const line=e('div','be-line be-file');
  const info=e('div','be-copy');
  const compatible=target&&matchesBedrock(file.versions,target.version);
  const versions=file.versions.join('、') || '未标注版本';
  const size=file.size>=1048576?(file.size/1048576).toFixed(2)+' MB':Math.ceil(file.size/1024)+' KB';
  const meta=e('span','muted',size+' · '+(file.versions.length>3?file.versions.slice(0,3).join('、')+' 等 '+file.versions.length+' 个版本':versions));
  meta.title=versions;
  info.append(e('strong','',file.name||file.fileName),meta);
  const label=!file.downloadable?'仅官网':!target?'未选实例':target.running?'游戏运行中':compatible?'安装':'未标注兼容';
  const install=button(label,async()=>{
    if(!target||!compatible||!file.downloadable)return;
    install.disabled=true;
    try {
      await api('bedrock.addon',{target:identity(target),projectId:project.id,fileId:file.id});
      install.textContent='已加入任务';
      notify('已加入任务。安装完成后，在世界设置里启用对应的包。');
    } catch(error) {install.disabled=false;throw error;}
  },compatible&&file.downloadable?'primary':'quiet');
  install.disabled=!target||target.running||!compatible||!file.downloadable;
  install.title=file.fileName;
  line.append(info,install);
  return line;
}

export function bedrockContent() {
  const root=e('section','be-content');
  const browse=e('div','be-browse');
  const filters=e('div','glass catalog-filters');
  const header=e('div','be-bar catalog-nav');
  const tabs=choice([['addons','附加包'],['textures','材质包'],['scripts','脚本'],['favorites','收藏'],['local','已安装']]);
  tabs.setAttribute('aria-label','基岩版内容');
  tabs.classList.add('mods-categories');
  header.append(tabs,e('span','muted','CurseForge · 基岩版'));
  const searchBar=e('div','be-search');
  const term=input('','搜索附加包，例如 连锁挖矿、家具、backpack');
  term.type='search';term.maxLength=90;term.setAttribute('aria-label','搜索基岩版模组');
  const game=input('','游戏版本');game.maxLength=20;game.setAttribute('aria-label','筛选基岩版版本号');
  const sort=choice([['downloads','下载量'],['updated','最近更新'],['popularity','热门']]);
  sort.setAttribute('aria-label','基岩版排序');
  const search=button('搜索',()=>list(1),'primary');
  const results=e('div','be-results glass');
  results.setAttribute('aria-live','polite');
  const pager=e('div','be-pager');
  const detail=e('div','be-detail');
  detail.hidden=true;
  searchBar.append(term,game,search,sort);
  filters.append(header,searchBar);
  browse.append(filters,results,pager);
  root.append(browse,detail);
  let generation=0;
  let filter:BedrockSearch;
  let localTarget:BedrockInstance|undefined;
  let localRequest=0;
  const showLocal=async(target:BedrockInstance,body:HTMLElement)=>{
    const request=++localRequest;
    localTarget=target;
    const packs=e('div','be-packs');
    packs.append(e('p','muted','正在读取资源包和行为包…'));
    const add=button('从文件导入',async()=>{
      add.disabled=true;
      try {
        if(await api('bedrock.importPack',identity(target))) notify('已加入本地导入任务');
      } finally {add.disabled=target.running;}
    },'primary');
    add.disabled=target.running;
    const actions=e('div','be-actions');
    actions.append(add,button('刷新',()=>showLocal(target,body),'quiet'),
      e('span','muted',target.running?'请关闭游戏后再导入':'支持 .mcpack 和 .mcaddon，导入后请在世界设置里启用。'));
    body.replaceChildren(actions,packs);
    try {
      const items=await api('bedrock.packs',identity(target));
      if(request!==localRequest)return;
      packs.replaceChildren();
      if(!items.length)packs.append(e('p','muted','此版本还没有资源包或行为包。'));
      for(const pack of items) {
        const line=e('div','be-line');
        const copy=e('div','be-copy');
        copy.append(e('strong','',pack.name+' · '+pack.version),e('span','muted',pack.description));
        line.append(e('span','be-badge',pack.kind==='behavior'?'行为包':'资源包'),copy);
        packs.append(line);
      }
    } catch {packs.replaceChildren(e('p','muted','未能读取本地资源，请重新选择实例或刷新。'));}
  };
  const open=async(item:BedrockProject)=>{
    const id=++generation;
    const main=root.closest('main');
    const scroll=main?.scrollTop??0;
    const back=button('返回列表',()=>{
      generation++;
      browse.hidden=false;detail.hidden=true;detail.replaceChildren();
      if(main)main.scrollTop=scroll;
    },'quiet');
    const website=button('项目官网',()=>api('bedrock.project',item.id),'quiet');
    const nav=e('div','be-actions');
    nav.append(back,website,favorite(item,()=>{if(tabs.value==='favorites')void list(1);}));
    const card=panel(item.name,item.author+' · '+bedrockKinds[item.kind]+' · '+downloads.format(item.downloads)+' 次下载');
    card.prepend(cover(item));
    const wait=e('p','muted','正在获取项目文件和实例…');
    card.append(e('p','be-summary',item.summary),wait);
    detail.replaceChildren(nav,card);
    browse.hidden=true;detail.hidden=false;
    if(main)main.scrollTop=0;
    try {
      const [project,games]=await Promise.all([api('bedrock.details',item.id),api('bedrock.fixed',undefined)]);
      if(id!==generation||!root.isConnected)return;
      wait.remove();
      const files=e('div','be-files');
      const draw=(target?:BedrockInstance)=>{
        const compatible=project.files.filter(f=>target&&matchesBedrock(f.versions,target.version)&&f.downloadable);
        const others=project.files.filter(f=>!compatible.includes(f));
        files.replaceChildren();
        if(!target)return;
        files.append(e('p','muted',compatible.length?'适配 '+target.version+' 的文件 · 安装后请在世界设置中启用':'作者没有为这个版本标注可安装文件。可选择其他实例或查看项目官网。'));
        for(const f of compatible)files.append(fileRow(item,f,target));
        if(others.length){
          const more=document.createElement('details');
          more.append(e('summary','','其他文件（'+others.length+'）'));
          for(const f of others)more.append(fileRow(item,f,target));
          files.append(more);
        }
      };
      card.append(targets(games??[],draw),files);
      if(project.description) {
        const desc=document.createElement('details');
        desc.append(e('summary','','项目介绍'),e('div','be-description',project.description));
        card.append(desc);
      }
    } catch {
      if(id===generation)wait.replaceWith(button('获取失败，重试',()=>open(item),'quiet'));
    }
  };
  const projectRow=(item:BedrockProject)=>{
    const row=e('div','be-line');
    const more=button('',()=>open(item),'be-project');
    const copy=e('div','be-copy');
    const summary=e('span','muted',item.summary||item.author);summary.title=summary.textContent??'';
    copy.append(e('strong','',item.name),summary,e('span','be-info',
      [bedrockKinds[item.kind],item.author,item.latest,downloads.format(item.downloads)+' 次下载'].filter(Boolean).join(' · ')));
    more.append(cover(item),copy);
    row.append(more,favorite(item,()=>{if(tabs.value==='favorites')void list(1);}),button('查看详情',()=>open(item),'quiet be-open'));
    return row;
  };
  const list=async(number:number,paging=false)=>{
    const id=++generation;
    const kind=tabs.value;
    const local=kind==='local',saved=kind==='favorites';
    term.placeholder=saved?'搜索收藏':kind==='addons'?'搜索附加包，例如 连锁挖矿、家具、backpack':'搜索'+bedrockKinds[kind as BedrockKind];
    searchBar.hidden=local;game.hidden=sort.hidden=saved;
    pager.replaceChildren();
    results.replaceChildren(e('p','muted',local?'正在读取基岩版实例…':'正在获取基岩版资源…'));
    try {
      if(local){
        const games=await api('bedrock.fixed',undefined);
        if(id!==generation)return;
        const body=e('div','be-local-body');
        results.replaceChildren(targets(games??[],x=>void showLocal(x,body)),body);
        return;
      }
      if(!paging)filter={query:term.value.trim(),game:game.value.trim(),sort:sort.value as BedrockSearch['sort'],kind:kind as BedrockKind,page:1};
      const savedItems=saved?favorites().filter(x=>(x.name+' '+x.summary+' '+x.author).toLowerCase().includes(filter.query.toLowerCase())):[];
      const {items,total}=saved?{items:savedItems.slice((number-1)*bedrockPageSize,number*bedrockPageSize),total:savedItems.length}
        :await api('bedrock.search',{...filter,page:number});
      if(id!==generation)return;
      results.replaceChildren(...items.map(projectRow));
      if(!items.length)results.append(e('p','muted',saved?'没有匹配的收藏。点击项目旁的星标即可收藏。':'未找到资源，试试英文关键词或清空版本号。'));
      const pages=Math.ceil(total/bedrockPageSize);
      if(pages>1){
        const jump=(n:number)=>{void list(n,true);root.scrollIntoView({block:'start'});};
        const prev=button('上一页',()=>jump(number-1),'quiet');
        const next=button('下一页',()=>jump(number+1),'quiet');
        prev.disabled=number<=1;next.disabled=number>=pages;
        pager.append(prev,e('span','muted',number+' / '+pages),next);
      }
    } catch(error){
      if(id!==generation)return;
      results.replaceChildren(e('p','muted',error instanceof Error?error.message:'获取失败'),button('重试',()=>list(number),'quiet'));
    }
  };
  const start=async()=>{
    try{
      if(!await api('bedrock.available',undefined)) {
        const setup=button('启用基岩版组件',async()=>{
          setup.disabled=true;
          try{await api('bedrock.prepare',undefined);root.replaceChildren(browse,detail);await list(1);}
          finally {setup.disabled=false;}
        },'primary');
        const card=panel('基岩版模组','启用 LeviLauncher 多版本组件（约 37 MB）后，即可浏览 CurseForge 资源并安装到固定版本。');
        card.append(setup);
        root.replaceChildren(card);
      } else if(root.isConnected && !generation)void list(1);
    }catch(error){results.replaceChildren(e('p','muted','组件检测失败'),button('重试',start,'quiet'));}
  };
  tabs.onchange=()=>{term.value='';void list(1);};
  sort.onchange=()=>void list(1);
  term.onkeydown=game.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing)void list(1);};
  root.addEventListener('bedrock-pack-change',()=>{
    const body=root.querySelector<HTMLElement>('.be-local-body');
    if(body && localTarget && tabs.value==='local')void showLocal(localTarget,body);
  });
  results.append(e('p','muted','正在检查基岩版组件…'));
  void start();
  return root;
}
