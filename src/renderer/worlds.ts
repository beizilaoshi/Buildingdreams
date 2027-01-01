import {itemBrowser} from './components/item-browser';
import {api,button,e,field,input,notify,state,go} from './ui';
import {worldFields,type FieldKey,type WorldChange,type WorldDetail,type WorldSummary} from '../shared/world';
import './worlds.css';

let target:{id:string;from:'library'|'instanceManage'}|undefined;
export function openWorlds(id:string,from:'library'|'instanceManage'){
  target={id,from};
  go('instanceSaves');
}
export function instanceSaves(){
const {id,from}=target??{id:state.instanceId,from:'library'};
let inventory=itemBrowser(id);
const page=e('div','world-page'),app=e('div');app.id='world-app';
const toolbar=e('header','world-toolbar');
const back=button(from==='library'?'← 游戏库':'← 版本设置',()=>go(from),'quiet');
back.setAttribute('aria-label',from==='library'?'返回游戏库':'返回版本设置');
const heading=e('div'),search=input('','搜索世界或文件夹'),list=e('div','world-list'),side=e('aside','glass'),
  main=e('section','glass world-main'),tabs=e('div','world-tabs'),body=e('div','world-body'),foot=e('div','world-foot');
const modes=['生存','创造','冒险','旁观'],levels=['和平','简单','普通','困难'];
const action=button('备份并保存',save,'primary'),reset=button('放弃修改',async()=>{if(await canLeave())await switchPlayer(change.playerId,tab,true);},'quiet');
let worlds:WorldSummary[]=[],current:WorldSummary|undefined,detail:WorldDetail|undefined,change:WorldChange;
let tab=0,busy=false,epoch=0;
const date=(n:number)=>n?new Date(n).toLocaleString('zh-CN',{dateStyle:'medium',timeStyle:'short'}):'未知时间';
const changed=()=>!!change&&(change.name!==undefined||change.slots.length>0||Object.keys(change.values).length>0);
let asking=false;
function ask(title:string,message:string,accept:string,cancel='取消',danger=true):Promise<boolean>{
  if(asking||busy)return Promise.resolve(false);
  asking=true;
  const modal=document.createElement('dialog');
  modal.className='glass dialog world-confirm';
  modal.setAttribute('aria-label',title);
  const actions=e('div','world-confirm-actions');
  const back=button(cancel,()=>modal.close(),'quiet');
  back.autofocus=true;
  actions.append(back,button(accept,()=>modal.close('ok'),danger?'danger':'primary'));
  modal.append(e('span','world-confirm-context','存档管理  /  '+(current?.name||'世界')),e('h2','',title),e('p','',message),actions);
  document.body.append(modal);
  return new Promise(resolve=>{
    modal.onclose=()=>{modal.remove();asking=false;resolve(modal.returnValue==='ok');};
    modal.showModal();
  });
}
const canLeave=async()=>!busy&&!asking&&(!changed()||await ask('放弃未保存的修改？','本次对世界、玩家或背包的修改将丢失。已保存的存档不会受到影响。','放弃修改','继续编辑'));

function update(){
  action.disabled=busy||!changed();reset.disabled=action.disabled;
  foot.firstElementChild!.textContent=busy?'正在处理，请稍候…':changed()?'有未保存的修改 · 保存前会完整备份世界':'请退出游戏后再编辑 · 保存前自动备份';
}
function lock(on:boolean){busy=on;side.inert=body.inert=tabs.inert=on;update();}
let approved=false;
const beforeClose=(ev:Event)=>{
  if(approved||(!busy&&!changed()&&!asking))return;
  ev.preventDefault();if(ev instanceof BeforeUnloadEvent)ev.returnValue=false;
  if(!busy&&!asking)setTimeout(()=>void canLeave().then(async ok=>{
    if(!ok)return;
    approved=true;
    try{await api('window.action','close');}finally{setTimeout(()=>{approved=false;},1000);}
  }).catch(notify),0);
};
page.addEventListener('page-close',beforeClose);
window.addEventListener('beforeunload',beforeClose);
page.addEventListener('page-leave',ev=>{
  if(!approved&&(busy||changed()||asking)){
    ev.preventDefault();
    const resume=(ev as CustomEvent<()=>void>).detail;
    void canLeave().then(ok=>{
      if(!ok||!page.isConnected)return;
      approved=true;
      try{resume();}finally{approved=false;}
    }).catch(notify);
    return;
  }
  ++epoch;
  window.removeEventListener('beforeunload',beforeClose);
});
async function save(){
  const selected=detail?.players.find(p=>p.host?!change.playerId:p.uuid===change.playerId);
  const target=selected&&(tab===1||tab===2||change.playerId||change.slots.length)?'当前玩家为 '+playerName(selected)+'。':'';
  if(!changed()||!await ask('备份并保存修改？',target+'请先退出游戏。启动器将完整备份世界，再写入修改。替换物品会移除原物品的附魔和自定义数据。','备份并保存','继续编辑',false))return;
  lock(true);
  try{
    await api('worlds.edit',change);
    change.values={};change.slots=[];delete change.name;
    notify('原存档已备份，修改已保存');
    if(tab===1||tab===2)await switchPlayer(change.playerId,tab,true);
    else await refresh(current!.world);
  }finally{lock(false);}
}
function renderList(){
  list.replaceChildren();
  const query=search.value.trim().toLowerCase();
  for(const w of worlds.filter(w=>(w.name+' '+w.world).toLowerCase().includes(query))){
    const row=button('',async()=>{if(w!==current&&await canLeave())return select(w);},'world-row');
    row.setAttribute('aria-pressed',String(current===w));
    const img=document.createElement('img');img.alt='';img.src=w.cover??w.icon??new URL('./assets/pcl-blocks/Grass.png',import.meta.url).href;
    const text=e('span');text.append(e('strong','',w.name),e('small','',w.error?'需要检查':date(w.last)),e('small','',w.version||w.world));
    row.append(img,text);row.title=w.name+' · '+w.world;list.append(row);
  }
  if(!list.childElementCount)list.append(e('p','muted',query?'没有匹配的世界':'此版本暂无存档'));
}
async function refresh(preferred?:string){
  inventory=itemBrowser(id);
  const data=await api('worlds.gallery',id);
  worlds=data.worlds;
  heading.replaceChildren(e('h1','','存档管理'),e('span','muted',data.name+' · '+worlds.length+' 个世界'));
  const w=worlds.find(x=>x.world===preferred)??worlds[0];
  if(w)await select(w);
  else {++epoch;current=undefined;detail=undefined;tabs.replaceChildren();change={id,world:'',revision:'',values:{},slots:[]};update();renderList();body.replaceChildren(e('h2','','还没有世界'),e('p','muted','在该版本里创建并保存单人世界，再点击刷新。'));}
}
async function select(w:WorldSummary){
  const token=++epoch;
  current=w;detail=undefined;tab=w.error?3:0;
  change={id,world:w.world,revision:'',values:{},slots:[]};
  update();renderList();tabs.replaceChildren();body.replaceChildren(e('p','muted','正在读取存档…'));
  if(!w.error){
    const value=await api('worlds.detail',{id,world:w.world});
    if(token!==epoch)return;
    detail=value;change.revision=value.revision;
  }
  render();
}
function playerName(entry:WorldDetail['players'][number]){
  const uuid=entry.uuid.toLowerCase().replaceAll('-','');
  const name=entry.name||state.accounts.find(a=>uuid&&a.uuid.toLowerCase().replaceAll('-','')===uuid)?.name;
  return entry.host?(name||'单人玩家')+' · 房主':(name?name+' · ':'玩家 ')+entry.uuid.slice(-8);
}
async function switchPlayer(playerId:string|undefined,nextTab:number,force=false){
  if(!force&&!await canLeave())return;
  const w=current!,token=++epoch;
  lock(true);
  try{
    const d=await api('worlds.detail',{id,world:w.world,playerId});
    if(token!==epoch)return;
    detail=d;change={id,world:w.world,revision:d.revision,playerId,values:{},slots:[]};
    tab=nextTab;render();
  }finally{lock(false);}
}
function playerPicker(d:WorldDetail){
  const label=e('label','world-player'),picker=document.createElement('select');
  picker.setAttribute('aria-label','选择玩家');
  for(const player of d.players){
    const option=new Option(playerName(player),player.host?'':player.uuid);
    option.title=player.uuid;picker.add(option);
  }
  picker.value=change.playerId??'';
  picker.title=picker.selectedOptions[0]?.title||'单人玩家';
  picker.onchange=()=>{
    const next=picker.value||undefined;
    picker.value=change.playerId??'';
    void switchPlayer(next,tab).catch(notify);
  };
  label.append(e('span','','玩家'),picker);
  return label;
}
function render(){
  body.replaceChildren();body.scrollTop=0;
  const w=current!;
  tabs.replaceChildren(...['世界设置','玩家状态','背包与末影箱','备份与恢复'].map((name,i)=>{
    const b=button(name,()=>{
      if(i===0&&change.playerId)return switchPlayer(undefined,i);
      if((i===1||i===2)&&!change.playerId&&detail?.players.length&&!detail.players[0].host)
        return switchPlayer(detail.players[0].uuid,i);
      tab=i;render();
    },'quiet');
    b.disabled=!detail&&i!==3;b.setAttribute('aria-pressed',String(i===tab));return b;
  }));
  if(tab===3){void backupPanel(w,epoch).catch(notify);return;}
  if(!detail)return;
  const d=detail;
  if(tab===2){inventory(body,d,change,update);if(d.players.length)(body.querySelector('.player-bag')??body).prepend(playerPicker(d));return;}
  const grid=e('div','world-fields');
  if(tab===0){
    const cover=e('div','world-cover');
    if(w.cover||w.icon){
      const img=document.createElement('img');img.src=w.cover||w.icon!;
      img.alt=w.cover?'退出前的游戏画面':'游戏保存的世界封面';
      if(w.cover)img.className='last-frame';
      cover.append(img);
    }
    const info=e('div');info.append(e('h2','',w.name),e('p','muted',[w.version,date(w.last),w.world].filter(Boolean).join(' · ')));
    if(d.seed)info.append(e('span','world-seed','种子  '+d.seed));
    cover.append(info);body.append(cover);
    const title=input(change.name??d.name);title.maxLength=128;
    title.oninput=()=>{if(title.value===d.name)delete change.name;else change.name=title.value;update();};
    grid.append(field('世界名称',title));
  }else{
    if(d.players.length)body.append(playerPicker(d));
    body.append(e('p','muted',d.position?'坐标  '+d.position:'该世界没有可用的玩家坐标'));
  }
  const player=['playerGameType','Health','foodLevel','XpLevel'];
  for(const key of Object.keys(d.values) as FieldKey[]){
    if(player.includes(key)!==(tab===1))continue;
    const [label,min,max]=worldFields[key],value=change.values[key]??d.values[key]!;
    const options=max===1?['关闭','开启']:max===3?(key==='Difficulty'?levels:modes):undefined;
    const control=options?document.createElement('select'):input();
    if(control instanceof HTMLSelectElement)options!.forEach((name,i)=>control.add(new Option(name,String(i))));
    else{control.type='number';control.min=String(min);control.max=String(max);}
    control.value=String(value);
    control.oninput=()=>{
      const n=control.value===''?NaN:Number(control.value);
      if(n===d.values[key])delete change.values[key];else change.values[key]=n;
      update();
    };
    grid.append(field(label,control));
  }
  body.append(grid);
  if(!grid.childElementCount)body.append(e('p','muted','未找到可编辑的单人玩家数据。'));
}
async function backupPanel(w:WorldSummary,token:number){
  const payload={id,world:w.world};
  const backups=await api('worldBackups.list',payload);
  if(epoch!==token||tab!==3)return;
  body.replaceChildren(e('h2','',w.name),e('p','muted',w.error||'恢复前会备份当前进度。请先关闭游戏。'));
  const retention=document.createElement('select');
  for(const n of new Set([0,3,5,10,20,state.settings.worldBackupRetentionCount]))retention.add(new Option(n?n+' 份':'不限',String(n)));
  retention.value=String(state.settings.worldBackupRetentionCount);
  retention.onchange=()=>void api('settings.patch',{worldBackupRetentionCount:Number(retention.value)}).catch(notify);
  body.append(field('手动备份保留数量（超出时删除最早的备份）',retention));
  if(!w.error)body.append(button('立即备份',async()=>{
    lock(true);try{await api('worldBackups.create',{...payload,retentionCount:state.settings.worldBackupRetentionCount});await backupPanel(w,token);}finally{lock(false);}
  },'quiet'));
  if(!backups.length)body.append(e('p','muted','还没有备份。'));
  for(const b of backups){
    const row=e('div','backup-entry'),args={...payload,backupId:b.id};
    row.append(e('strong','',date(b.createdAt)),e('small','muted',(b.bytes/1048576).toFixed(1)+' MB'),
      button('恢复',async()=>{
        if(!await ask('恢复这份备份？','将用 '+date(b.createdAt)+' 的备份替换当前世界。'+(changed()?'未保存的修改也会丢失。':''),'恢复备份'))return;
        lock(true);try{await api('worldBackups.restore',args);await refresh(w.world);notify('存档已恢复');}finally{lock(false);}
      },'quiet'),button('删除',async()=>{
        if(!await ask('永久删除备份？','将删除 '+date(b.createdAt)+' 的备份。删除后无法撤销，当前世界不受影响。','删除备份'))return;
        lock(true);try{await api('worldBackups.delete',args);await backupPanel(w,token);}finally{lock(false);}
      },'quiet'));
    body.append(row);
  }
}
  search.type='search';search.oninput=renderList;
  const reload=button('刷新存档',async()=>{if(await canLeave())return refresh(current?.world);},'quiet');
  toolbar.append(back,heading,reload);
  side.append(search,list);
  foot.append(e('small','muted'),reset,action);main.append(tabs,body,foot);app.append(side,main);
  page.append(toolbar,app);
  update();
  body.append(e('p','muted','正在读取存档…'));
  void refresh().catch(err=>body.replaceChildren(e('p','error',String(err))));
  return page;
}
