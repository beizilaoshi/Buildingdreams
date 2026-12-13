import type {LocalMod,ModUpdate,ModBatchAction,ModBatchItem,ModBatchResult} from "../../shared/content";
import type {Instance} from '../../shared/types';
import {api,selected,e,button,input,field,notify,go} from "../ui";
import {choice} from "./choice";
import {dialog} from "./dialog";
import {identificationScope} from '../../shared/mod-identification';
import lockIcon from 'lucide-static/icons/lock.svg?raw';
const fallbackIcon='./assets/logos/mengmiao-404.png';
function lockGlyph(source:string){const template=document.createElement('template');template.innerHTML=source.trim();const svg=template.content.firstElementChild as SVGElement;svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');return svg;}
export function localMods(target?:Instance) {
 const node=e("div","local-mods"),instance=target??selected();
 if(!instance){node.append(e("p","muted","请先在游戏库中选择实例。"));return node;}
 const id=instance.id;
 let mods:LocalMod[]=[], updates:ModUpdate[]=[], generation=0, busy=false, autoIdentificationStarted=false;
 const selection=new Map<string,ModBatchItem>();
 const search=input("","搜索名称或文件名");search.type="search";
 const status=choice([["all","全部"],["enabled","已启用"],["disabled","已禁用"],["update","可更新"]],"all");status.setAttribute("aria-label","Mod 状态");
 const tools=e("div","local-mod-tools"), rows=e("div","local-mod-list"),summary=e("p","local-selection-summary muted"),report=e("div","local-operation-report"), checks=e("div","local-check-report");
 const backToTop=button('↑ 回到顶部',()=>{
  const reduced=document.documentElement.dataset.motion==='reduced'||matchMedia('(prefers-reduced-motion: reduce)').matches;
  rows.scrollTo({top:0,behavior:reduced?'instant':'smooth'});
 },'local-mod-back-top');
 backToTop.hidden=true;backToTop.setAttribute('aria-label','回到 Mod 列表顶部');
 rows.addEventListener('scroll',()=>{backToTop.hidden=rows.scrollTop<180;},{passive:true});
 const actionBar=e('div','local-mod-actionbar'),actionCount=e('div','local-mod-action-count'),actionButtons=e('div','local-mod-actions');
 actionBar.hidden=true;actionBar.append(actionCount,actionButtons);
 report.setAttribute("role","status");checks.setAttribute("role","status");
 // This view is also mounted lazily inside the version settings workspace. Its first
 // IPC scan can finish while the page is still detached from the document.
 // This view is bound to the instance it was created for. The management workspace
 // moves section nodes between containers; that must not invalidate its scan.
 let disposed=false, scanning=false, signature='';
 const current=()=>!disposed;
 const visible=()=>mods.filter(m=>(!search.value.trim() || `${m.chineseName??""} ${m.name??""} ${m.fileName}`.toLowerCase().includes(search.value.trim().toLowerCase())) && (status.value==="all" || status.value==="enabled" && m.enabled || status.value==="disabled" && !m.enabled || status.value==="update" && updates.some(u=>u.fileName===m.fileName)));
 const render=()=>{
  rows.replaceChildren();const shown=visible();
  summary.textContent=`共 ${mods.length} 个 Mod · 已启用 ${mods.filter(m=>m.enabled).length} 个 · 已选择 ${selection.size} 项${mods.some(m=>!m.sha1)?' · 正在后台读取名称和版本…':''}`;
  actionBar.hidden=!selection.size;actionCount.textContent=`已选择 ${selection.size} 个文件`;
  for(const control of Array.from(actionButtons.querySelectorAll<HTMLButtonElement>('button'))){
   const action=control.dataset.action;
   const chosen=mods.filter(m=>selection.has(m.fileName));
   control.disabled=busy||(action!=='clear'&&chosen.some(m=>!m.sha1))||(action==='enable'&&!chosen.some(m=>!m.enabled))||(action==='disable'&&!chosen.some(m=>m.enabled))||(action==='update'&&!chosen.some(m=>!m.updateLocked&&updates.some(u=>u.fileName===m.fileName)))||(action==='lock'&&!chosen.some(m=>!m.updateLocked))||(action==='unlock'&&!chosen.some(m=>m.updateLocked));
  }
  for(const mod of shown){
   const row=e("div","local-mod-card");row.tabIndex=0;row.setAttribute('role','checkbox');row.setAttribute('aria-checked',String(selection.has(mod.fileName)));
   const check=document.createElement("input");check.type="checkbox";check.checked=selection.has(mod.fileName);check.disabled=busy;check.setAttribute("aria-label",`选择 ${mod.fileName}`);
   row.classList.toggle('selected',check.checked);row.classList.toggle('mod-disabled',!mod.enabled);row.title=mod.fileName;
   const select=()=>{if(busy)return;if(selection.has(mod.fileName))selection.delete(mod.fileName);else selection.set(mod.fileName,{fileName:mod.fileName,sha1:mod.sha1});render();};
   check.onchange=()=>{if(check.checked)selection.set(mod.fileName,{fileName:mod.fileName,sha1:mod.sha1});else selection.delete(mod.fileName);render();};
   row.onclick=event=>{if((event.target as HTMLElement).closest('button,input'))return;select();};
   row.onkeydown=event=>{if((event.target as HTMLElement).closest('button,input'))return;if(event.key===' '||event.key==='Enter'){event.preventDefault();select();}};
   const image=document.createElement('img');image.className='local-mod-icon';image.src=mod.icon??fallbackIcon;image.alt='';image.loading='lazy';
   image.onerror=()=>{image.onerror=null;image.src=fallbackIcon;};
   const detail=e("div","local-mod-detail"),headline=e('div','local-mod-headline');headline.append(e("strong","",mod.chineseName??mod.name??mod.fileName));
   for(const text of [mod.chineseName?mod.name:undefined,mod.version,!mod.enabled?'已禁用':undefined,updates.some(u=>u.fileName===mod.fileName)?'↑ 可更新':undefined].filter(Boolean))headline.append(e('span','muted',text));
   if(mod.updateLocked){const state=e('span','local-mod-locked-state');state.title='此 Mod 的自动更新已锁定';state.append(lockGlyph(lockIcon),e('span','','已锁定'));headline.append(state);}
   detail.append(headline,e('span','muted local-mod-filename',[mod.loader,mod.fileName].filter(Boolean).join(' · ')));
   const downgrade=button('降级',async()=>{
    if(!mod.projectId){notify('暂时无法读取该 Mod 的版本：请先运行“识别本地 Mod”');return;}
    downgrade.disabled=true;
    const body=e('div','local-mod-downgrade');
    const statusText=e('p','muted','正在读取此游戏版本和加载器兼容的 Mod 版本…');
    const error=e('p','error');
    const picker=choice([], '', true);picker.setAttribute('aria-label','选择 Mod 版本');
    const install=button('安装所选版本',async()=>{
     if(!picker.value){error.textContent='请选择要安装的版本';return;}
     install.disabled=true;
     try{await api('mods.install',{instanceId:id,versionId:picker.value});notify('所选 Mod 版本安装已加入任务');modal.close();await load(false);}
     catch(err){error.textContent=err instanceof Error?err.message:String(err);install.disabled=false;}
    },'primary');
    body.append(e('p','',`${mod.chineseName??mod.name??mod.fileName} · 当前 ${mod.version??'版本未知'}`),statusText,picker,error,install);
    const modal=dialog('选择 Mod 版本',body);
    try{
     const versions=await api('content.versions',{projectId:mod.projectId,filter:{projectType:'mod',minecraft:instance.minecraft,...(instance.loader?.kind?{loader:instance.loader.kind}:{})}});
     if(!modal.open)return;
     const compatible=versions.filter(version=>version.game_versions.includes(instance.minecraft)&&(!instance.loader?.kind||version.loaders.includes(instance.loader.kind))&&version.files.some(file=>!!file.url&&!file.unavailableReason)).sort((a,b)=>Date.parse(b.date_published)-Date.parse(a.date_published));
     picker.setOptions(compatible.map(version=>({value:version.id,label:`${version.version_number||version.name}${version.id===mod.versionId?' · 当前版本':''} · ${new Date(version.date_published).toLocaleDateString('zh-CN')}`})));
     statusText.textContent=compatible.length?`找到 ${compatible.length} 个兼容版本。选择任一版本即可切换，旧版本可用于降级。`:'没有找到兼容版本，请检查 Mod 来源或实例加载器。';
     install.disabled=!compatible.length;
    }catch(err){statusText.textContent='读取版本列表失败';error.textContent=err instanceof Error?err.message:String(err);}
    finally{downgrade.disabled=false;}
   },'quiet local-mod-downgrade-button');
   downgrade.disabled=busy||!mod.projectId;
   downgrade.title=mod.projectId?'选择此 Mod 的兼容版本':'先识别 Mod 后即可选择版本';
   row.append(check,image,detail,downgrade);rows.append(row);
  }
  if(!shown.length)rows.append(e("p","muted",mods.length?"没有匹配的 Mod。":"扫描完成：还没有安装 Mod。"));
  for(const b of Array.from(tools.querySelectorAll("button"))) (b as HTMLButtonElement).disabled=busy;
 };
 const showResults=(results:ModBatchResult[])=>{
  report.replaceChildren(e("h3","","逐项操作结果"));
  for(const r of results)report.append(e("p","",`${r.fileName}：${r.status==="completed"?"已完成":r.status==="failed"?"失败":"已跳过"}${r.error?` · ${r.error}`:""}`));
 };
 const load=async(allowAutomatic=true,quiet=false)=>{
  if(scanning||disposed)return;
  scanning=true;
  const request=++generation;if(!quiet&&!mods.length)rows.replaceChildren(e("p","muted","正在扫描此实例的 mods 文件夹…"));
  try {
   if(!mods.length){
    mods=await api('mods.preview',id);
    if(!current()||request!==generation)return;
    render();
    // Icons and display names are independent of the full-file SHA-1 scan.
    void api('mods.display',id).then(display=>{
     if(!current()||request!==generation)return;
     const byName=new Map(display.map(mod=>[mod.fileName,mod]));
     mods=mods.map(mod=>({...byName.get(mod.fileName),...mod,icon:mod.icon??byName.get(mod.fileName)?.icon,name:mod.name??byName.get(mod.fileName)?.name,version:mod.version??byName.get(mod.fileName)?.version}));
     render();
    }).catch(()=>{});
   }
   const next=await api("mods.list",id);
   if(!current()||request!==generation)return;
   const nextSignature=JSON.stringify(next);
   const changed=signature!==nextSignature;signature=nextSignature;mods=next;
   for(const [name,item] of selection)if(!item.sha1){const mod=mods.find(m=>m.fileName===name);if(mod)selection.set(name,{fileName:name,sha1:mod.sha1});else selection.delete(name);}
   // Never silently update a reviewed snapshot: stale selected entries stay stale until cleared.
   if(changed||!quiet)render();
   if(allowAutomatic&&!autoIdentificationStarted){
    autoIdentificationStarted=true;
    const unknown=mods.filter(mod=>!mod.projectId).slice(0,200).map(mod=>({fileName:mod.fileName,sha1:mod.sha1}));
    if(unknown.length)void identify(unknown,true).catch(notify);
   }
  } catch(error) {
   if(request!==generation)return;
   rows.replaceChildren(e("p","account-error",`读取 Mod 列表失败：${error instanceof Error?error.message:String(error)}`),button("重试扫描",()=>{void load(allowAutomatic).catch(notify)},"quiet"));
   throw error;
  } finally {scanning=false;}
 };
 const run=async(action:ModBatchAction,items:ModBatchItem[])=>{
  if(!current()||busy)return;busy=true;checks.replaceChildren(e('p','muted',`正在${{enable:'启用',disable:'禁用',remove:'删除',update:'更新'}[action]} ${items.length} 个 Mod…`));render();
  try{
   let results:ModBatchResult[];
   if(action==="update"){
    const taskId=await api("mods.batchUpdate",{instanceId:id,items});
    while(true){
     const tasks=await api("tasks.list",undefined),task=tasks.find(t=>t.id===taskId);
     if(task && ["completed","failed","cancelled"].includes(task.status)){
      results=(await api("mods.batchResult",taskId))??items.map(i=>({fileName:i.fileName,status:"skipped" as const,error:task.error??"任务未执行"}));break;
     }
     await new Promise(resolve=>setTimeout(resolve,180));
    }
   }else results=await api("mods.batch",{instanceId:id,action,items});
   if(!current())return;
   showResults(results);checks.replaceChildren(e('p','muted',`已完成 ${results.filter(r=>r.status==='completed').length} 项 · 失败 ${results.filter(r=>r.status==='failed').length} 项`));for(const r of results)if(r.status==="completed")selection.delete(r.fileName);
   updates=[];await load();
  }finally{busy=false;if(current())render();}
 };
 const confirm=(action:ModBatchAction)=>{
  if(!selection.size)throw new Error("请先选择 Mod");
  if(selection.size>200)throw new Error("最多选择 200 个 Mod");
  const verb={enable:"启用",disable:"禁用",remove:"移除",update:"更新"}[action];
  const items=[...selection.values()].filter(item=>action==='update'?updates.some(u=>u.fileName===item.fileName)&&!mods.find(m=>m.fileName===item.fileName)?.updateLocked:action==='enable'?mods.some(m=>m.fileName===item.fileName&&!m.enabled):action==='disable'?mods.some(m=>m.fileName===item.fileName&&m.enabled):true).map(item=>({...item,...(action==="update"?{versionId:updates.find(u=>u.fileName===item.fileName)?.version.id}: {})}));
  if(items.some(item=>!item.sha1))throw new Error('正在读取所选 Mod，请稍候');
  if(action==="update" && items.some(i=>!i.versionId))throw new Error("所选项中有不可更新文件，请先检查更新并选择可更新项");
  const body=e("div");body.append(e("p","",`将在 ${instance.name} 中${verb}以下 ${items.length} 个文件：`));
  const names=e("ul","local-confirm-files");for(const item of items)names.append(e("li","",item.fileName));body.append(names);
  const modal=dialog(`批量${verb} Mod`,body);
  body.append(button(`确认${verb}`,async()=>{modal.close();await run(action,items);},action==="remove"?"danger":"primary"));
 };
 const identify=async(items:ModBatchItem[],automatic=false)=>{
  if(!items.length||!current()||busy)return;
  if(items.length>200)throw new Error('每次最多识别 200 个 Mod');
  if(!automatic)busy=true;checks.replaceChildren(e('p','muted',`${automatic?'正在后台':'正在'}识别 ${items.length} 个本地 Mod…`));render();
  try{
   const result=await api('mods.identify',{id,items});if(!current())return;
   const labels={identified:'已识别',trusted:'已有可信来源',unmatched:'未匹配',failed:'失败',cancelled:'已取消'};
   const sourceLabels={identified:'已匹配',unmatched:'未匹配',failed:'查询失败',unavailable:'未配置密钥',skipped:'未查询'};
   if(automatic){checks.replaceChildren(e('p','muted',`后台来源识别完成 · ${result.results.filter(r=>r.status==='identified'||r.status==='trusted').length} 个已匹配`));}
   else {
    report.replaceChildren(e('h3','','本地 Mod 识别结果'),e('p','muted',result.scope));
    for(const r of result.results)report.append(e('p','',`${r.fileName}：${labels[r.status]}${r.projectId?` · ${r.projectId}`:''}${r.sources?` · Modrinth ${sourceLabels[r.sources.modrinth]} · CurseForge ${sourceLabels[r.sources.curseforge]}`:''}${r.error?` · ${r.error}`:''}`));
   }
   await load(false);
  }finally{if(!automatic)busy=false;if(current())render();}
 };
 tools.append(button('识别本地 Mod',()=>{
  if(!current()||busy)return;
  const chosen=selection.size
   ? [...selection.values()].filter(item=>mods.some(m=>m.fileName===item.fileName&&!m.projectId))
   : mods.filter(mod=>!mod.projectId).slice(0,200).map(mod=>({fileName:mod.fileName,sha1:mod.sha1}));
  if(!chosen.length){notify('没有待识别的本地 Mod');return;}
  const items=chosen.map(item=>({...item}));
  const body=e('div');body.append(e('p','',identificationScope),e('p','',`识别所选的 ${items.length} 个未知文件，已有可信来源的选择将跳过：`));
  const names=e('ul','local-confirm-files');for(const item of items)names.append(e('li','',item.fileName));body.append(names);
  const modal=dialog('识别本地 Mod',body);
  body.append(button('确认识别',async()=>{
   modal.close();await identify(items);
  },'primary'));
 },'quiet'),button("导入本地 Mod",async()=>{
  const picked=await api("dialog.chooseMods",undefined);if(!picked||!current())return;
  const body=e("div");body.append(e("p","",`导入到 ${instance.name}：`));for(const name of picked.names)body.append(e("p","",name));
  const modal=dialog("导入本地 Mod",body);
  body.append(button("确认导入",async()=>{
   modal.close();if(!current()||busy)return;busy=true;render();
   try{const result=await api("mods.importMany",{instanceId:id,selectionId:picked.selectionId});if(current()){showResults(result);await load();}}finally{busy=false;if(current())render();}
  },"primary"));
 },"quiet"),button("检查更新",async()=>{
  const request=++generation;const result=await api("mods.checkUpdatesDetailed",id);if(!current()||request!==generation)return;
  updates=result.updates;checks.replaceChildren(e("p","muted",`找到 ${updates.length} 项更新 · ${result.errors.length} 项检查失败`));
  for(const error of result.errors)checks.append(e("p","",`${error.fileName}：${error.error}`));render();
 },"quiet"),button("刷新列表",load,"quiet"),button("全选筛选结果",()=>{for(const m of visible())if(!selection.has(m.fileName))selection.set(m.fileName,{fileName:m.fileName,sha1:m.sha1});render();},"quiet"),button("清除选择",()=>{selection.clear();render();},"quiet"));
 for(const [action,title] of [["update","↑ 更新"],["enable","✓ 启用"],["disable","⊖ 禁用"],["remove","删除"]] as const){const control=button(title,()=>confirm(action),'quiet');control.dataset.action=action;actionButtons.append(control);}
 for(const [locked,title,action] of [[true,'锁定更新','lock'],[false,'解除锁定','unlock']] as const){const control=button(title,async()=>{const items=mods.filter(mod=>selection.has(mod.fileName)&&mod.updateLocked!==locked).map(mod=>({fileName:mod.fileName,sha1:mod.sha1}));if(!items.length)return;busy=true;checks.replaceChildren(e('p','muted',`${locked?'正在锁定':'正在解除锁定'} ${items.length} 个 Mod 更新…`));render();try{await api('mods.updateLocks',{instanceId:id,items,locked});checks.replaceChildren(e('p','muted',`已${locked?'锁定':'解除锁定'} ${items.length} 个 Mod 更新。`));await load(false);}finally{busy=false;if(current())render();}},'quiet');control.dataset.action=action;actionButtons.append(control);}
 const clear=button('× 取消选择',()=>{selection.clear();render();},'quiet');clear.dataset.action='clear';actionButtons.append(clear);
 const secondary=document.createElement('details');secondary.className='local-mod-more';
 secondary.append(e('summary','','更多'));const moreItems=e('div','local-mod-more-items');secondary.append(moreItems);
 const oldButtons=Array.from(tools.children);for(const index of [0,3,5])moreItems.append(oldButtons[index]);
 tools.prepend(button('打开 Mod 文件夹',()=>api('instances.openFolder',{id,folder:'mods'}),'quiet'),button('浏览 Mod',()=>go('mods'),'quiet'));
 tools.append(secondary);
 search.oninput=render;status.onchange=render;
 node.append(field("搜索 Mod",search),tools,status,summary,rows,backToTop,checks,report,actionBar);
 node.append(e('p','muted local-mod-directory',`目录：${instance.gameDir}\\mods`));
 node.addEventListener("mods-refresh",()=>{void load().catch(notify);});
 // Refresh only while this list is actually visible. Mutation observation also
 // covers lazy mounting and returning to the Mod tab without another click.
 const visibleNow=()=>node.isConnected&&!node.closest('[hidden]');
 const refreshVisible=()=>{if(visibleNow()&&!busy&&!scanning)void load(true,true).catch(()=>{});};
 let wasVisible=false,wasConnected=false,owner:Element|null=null;
 const observer=new MutationObserver(()=>{
  if(node.isConnected){wasConnected=true;owner=node.closest('.instance-manage-page,.instance-manager-page,.mods-view')??node;}
  else if(wasConnected&&!owner?.isConnected){disposed=true;observer.disconnect();clearInterval(timer);window.removeEventListener('focus',refreshVisible);return;}
  const visible=visibleNow();if(visible&&!wasVisible)refreshVisible();wasVisible=visible;
 });
 observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 const timer=setInterval(refreshVisible,4000);
 window.addEventListener('focus',refreshVisible);
 void load().catch(notify);return node;
}
