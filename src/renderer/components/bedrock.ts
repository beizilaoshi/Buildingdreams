import { api, button, e, input, notify, state, go } from '../ui';
import type { BedrockBuild, BedrockInstance, BedrockChannel, BedrockPackage } from '../../shared/types';
import { choice } from './choice';
import './bedrock.css';

const channels: BedrockChannel[] = ['release','preview'];
const labels = { release:'正式版', preview:'预览版', beta:'Beta' };
const titles = { release:'Minecraft for Windows', preview:'Minecraft Preview' };
const blocks = {
  release:new URL('../assets/pcl-blocks/Grass.png',import.meta.url).href,
  preview:new URL('../assets/pcl-blocks/CommandBlock.png',import.meta.url).href,
};

function identity(x:BedrockBuild):BedrockBuild {
  return {version:x.version,type:x.type,channel:x.channel};
}
const sameBuild=(a:BedrockBuild,b:BedrockBuild)=>a.channel===b.channel && a.type===b.type && a.version===b.version;
const jobs=new Map<string, BedrockBuild>();
function launchFixed(item:BedrockInstance) {
  const play=button(item.running?'运行中':'启动游戏',async()=>{
    play.disabled=true;
    play.textContent='等待启动…';
    try {
      if (await api('bedrock.play',identity(item))) notify('基岩版 '+item.version+' 已启动');
    } finally {play.disabled=false;play.textContent='启动游戏';}
  },'primary');
  play.disabled=item.running;
  return play;
}
export function homeBedrock(launch:HTMLElement) {
  const column=e('div','home-player-column');
  const aside=e('aside','glass home-aside bedrock-home');
  const list=e('div','bedrock-targets');
  const title=e('h2','','Minecraft for Windows');
  const info=e('p','muted','正在检测本机基岩版…');
  const actions=e('div','row');
  const download=()=>go('download');
  launch.append(title,info,actions);
  column.append(aside);
  const refresh=button('重新检测',()=>scan(),'text-button');
  aside.append(e('p','eyebrow','基岩版 · 启动版本'),list,refresh);
  type Target={key:string;name:string;detail:string;play:()=>HTMLButtonElement};
  const show=(targets:Target[],failed:boolean)=>{
    const saved=localStorage.getItem('bedrock-target');
    const selected=targets.find(x=>x.key===saved)??(!saved?targets[0]:undefined);
    list.replaceChildren();
    for(const target of targets){
      const tile=button('',()=>{
        localStorage.setItem('bedrock-target',target.key);
        show(targets,failed);
      },'quiet');
      tile.setAttribute('aria-pressed',String(target===selected));
      tile.append(e('strong','',target.name),e('span','muted',target.detail));
      list.append(tile);
    }
    if(!targets.length)list.append(e('p','muted',failed?'检测未完成，请重试':'尚未安装可启动的基岩版'));
    if(failed && targets.length)list.append(e('small','muted','部分版本未能检测，请重试'));
    title.textContent=selected?.name??'Minecraft for Windows';
    info.textContent=selected?.detail??(saved?'上次选择的版本不可用，请重新选择或下载。':'可选择固定版本，或通过 Microsoft Store 安装。');
    actions.replaceChildren();
    if(selected){
      const play=selected.play();play.classList.add('launch-button');actions.append(play);
    }
    actions.append(button('下载基岩版',download,selected?'quiet':'primary launch-button'),button('管理游戏库',()=>go('library'),'quiet'));
  };
  async function scan(){
    if(refresh.disabled)return;
    refresh.disabled=true;
    const [fixed,system]=await Promise.allSettled([api('bedrock.fixed',undefined),api('bedrock.installed',undefined)]);
    if(!column.isConnected)return;
    const targets:Target[]=[];
    if(fixed.status==='fulfilled')for(const x of fixed.value??[])targets.push({
      key:[x.type,x.channel,x.version].join('/'),name:'基岩版 '+x.version,
      detail:labels[x.channel]+' · '+x.type.toUpperCase()+' · 固定版本',play:()=>launchFixed(x)
    });
    if(system.status==='fulfilled')for(const x of system.value)if(x.ready)targets.push({
      key:'store/'+x.channel,name:titles[x.channel],detail:labels[x.channel]+' · 商店版 '+x.version,
      play:()=>{
        const play=button('启动游戏',async()=>{
          play.disabled=true;play.textContent='正在启动…';
          try{await api('bedrock.launch',x.channel);notify('已向 Windows 发送启动请求');}
          finally{play.disabled=false;play.textContent='启动游戏';}
        },'primary');
        return play;
      }
    });
    show(targets,system.status==='rejected'||fixed.status==='rejected');
    refresh.disabled=false;
  }
  void scan();
  return column;
}

function fixedRow(item:BedrockInstance) {
  const row=e('div','bedrock-game bedrock-fixed');
  const img=document.createElement('img');
  img.alt=''; img.src=blocks[item.channel==='release'?'release':'preview'];
  const copy=e('div','bedrock-copy');
  copy.append(e('strong','','基岩版 '+item.version),e('span','muted',
    '固定版本 · '+labels[item.channel]+' · '+item.type.toUpperCase()+(item.isolated?' · 独立存档':' · 共享存档')));
  const actions=e('div','bedrock-actions');
  actions.append(launchFixed(item));
  row.append(img,copy,actions);
  return row;
}
function versionPicker() {
  const panel=e('section','glass bedrock-card bedrock-picker');
  const head=e('div','bedrock-heading');
  const tip=e('p','muted bedrock-note','固定版本不会自动升级。GDK 可先下载，安装时需在 Windows 选择拥有基岩版的微软账号。');
  let signedIn=false;
  let cached:BedrockBuild[]=[];
  let signingIn:Promise<boolean>|undefined;
  const signIn=()=> signingIn ??= (async()=>{
    login.disabled=true;
    login.textContent='等待选择账号…';
    try {
      signedIn=await api('bedrock.login',undefined);
      draw();
      return signedIn;
    } finally {
      signingIn=undefined;
      login.disabled=false;
      login.textContent=signedIn?'切换基岩版账号':'登录基岩版';
    }
  })();
  const login=button('登录基岩版',async()=>{
    const ok=await signIn();
    notify(ok?'已通过 Windows 选择基岩版账号':'未完成登录');
  },'quiet');
  const count=e('span','muted');
  head.append(e('h2','','选择基岩版版本'),count,login);
  const body=e('div','bedrock-picker-body');
  panel.append(head,tip,body);
  const filter=choice([['release','正式版'],['preview','预览版'],['beta','Beta']]);
  filter.setAttribute('aria-label','基岩版渠道');
  const search=input('','搜索版本号，例如 1.21.50');
  search.type='search';
  search.setAttribute('aria-label','搜索基岩版版本号');
  const tools=e('div','bedrock-tools');
  const rows=e('div','bedrock-history');
  const showProgress=(action:HTMLButtonElement)=>{
    const task=state.tasks.find(t=>t.id===action.dataset.bedrockJob);
    if(task?.status!=='running'||!task.transfer)return;
    const {phase,total,bytes}=task.transfer;
    action.textContent=phase==='installing'?'安装中':phase==='verifying'?'校验中':
      phase==='waiting'?'等待数据':phase==='connecting'?'连接中':
      total?(task.progress*100).toFixed(1)+'%':(bytes/1048576).toFixed(1)+' MB';
  };
  rows.addEventListener('bedrock-progress',()=>rows.querySelectorAll<HTMLButtonElement>('[data-bedrock-job]').forEach(showProgress));
  tools.append(filter,search);
  let builds:BedrockBuild[]=[];
  let installed:BedrockInstance[]=[];
  let loading=false;
  let expanded=18;
  const pruneJobs=()=>{
    for(const [id] of jobs) if (state.tasks.some(t=>t.id===id && !['queued','running'].includes(t.status))) jobs.delete(id);
  };
  const createRow=(b:BedrockBuild)=>{
    const line=e('div','bedrock-file');
    const img=document.createElement('img');
    img.src=blocks[b.channel==='release'?'release':'preview']; img.alt='';
    const copy=e('div','bedrock-copy');
    copy.append(e('strong','',b.version),e('span','muted',labels[b.channel]+' · '+b.type.toUpperCase()));
    const game=installed.find(x=>sameBuild(x,b));
    const downloaded=cached.some(x=>sameBuild(x,b));
    const downloadOnly=b.type==='gdk' && !signedIn && !downloaded;
    const label=downloadOnly?'下载游戏':downloaded?(b.type==='gdk'&&!signedIn?'登录并安装':'安装游戏'):'下载安装';
    if (downloaded && !game) copy.lastElementChild!.textContent+=' · 已下载';
    const action=button(label,async()=>{
      action.disabled=true;
      try {
        if(!downloadOnly && b.type==='gdk' && !signedIn){
          if(signingIn){action.disabled=false;notify('请先完成 Windows 账号选择');return;}
          if(!await signIn()){action.disabled=false;notify('未完成授权，已保留安装包');return;}
        }
        const id=await api(downloadOnly?'bedrock.download':'bedrock.install',identity(b));
        jobs.set(id,b);
        draw();
        notify(downloadOnly?'已加入下载任务，完成后在此处登录并安装':'已加入任务，完成后可在首页启动');
        if (state.tasks.some(t=>t.id===id && !['queued','running'].includes(t.status))) void refreshFixed().catch(notify);
      } catch (error) {action.disabled=false;throw error;}
    },'quiet');
    const job=Array.from(jobs).find(([,x])=>sameBuild(x,b));
    if (job) {
      const task=state.tasks.find(t=>t.id===job[0]);
      action.disabled=true; action.textContent=(task ? task.label.startsWith('下载') : downloadOnly)?'下载中':'安装中';
      action.dataset.bedrockJob=job[0];
      showProgress(action);
    }
    line.append(img,copy,game?launchFixed(game):action);
    return line;
  };
  const draw=()=>{
    pruneJobs();
    const matches=builds.filter(x=>x.channel===filter.value && x.version.includes(search.value.trim()));
    count.textContent=matches.length+' 个版本';
    rows.replaceChildren(...matches.slice(0,expanded).map(createRow));
    if (!matches.length) rows.append(e('p','muted','没有匹配的版本'));
    if (matches.length>expanded) rows.append(button('显示更多版本',()=>{expanded+=36;draw();},'quiet'));
  };
  filter.onchange=search.oninput=()=>{expanded=18;rows.scrollTop=0;draw();};
  const refreshFixed=async()=>{
    pruneJobs();
    if (!builds.length) return;
    try {
      const [games,files]=await Promise.all([api('bedrock.fixed',undefined),api('bedrock.cached',undefined)]);
      installed=games??[];cached=files;
    }
    finally { draw(); }
  };
  const setup=button('启用多版本组件',async()=>{
    setup.disabled=true;
    setup.textContent='正在下载并校验…';
    try {await api('bedrock.prepare',undefined);await load();}
    finally {setup.disabled=false;setup.textContent='启用多版本组件';}
  },'primary');
  const load=async()=>{
    if (loading || builds.length) return;
    loading=true;login.hidden=true;
    body.replaceChildren(e('p','muted','正在获取可安装的版本…'));
    try {
      const local=await api('bedrock.fixed',undefined);
      if (!local) {
        body.replaceChildren(e('p','muted','首次使用需下载 LeviLauncher 1.1.0（约 37 MB），用于安装和启动指定版本。'),setup);
        return;
      }
      login.hidden=false;
      installed=local;
      [builds,cached,signedIn]=await Promise.all([api('bedrock.catalog',undefined),api('bedrock.cached',undefined).catch(()=>[]),api('bedrock.signedIn',undefined).catch(()=>false)]);
      login.textContent=signedIn?'切换基岩版账号':'登录基岩版';
      body.replaceChildren(tools,rows);
      draw();
    } catch (error) {
      body.replaceChildren(e('p','muted','未能加载版本目录 · '+String(error).replace(/^Error: /,'')),button('重新获取',load,'quiet'));
    } finally {loading=false;}
  };
  return {panel,load,refreshFixed};
}

let watchUntil = 0;
export function bedrockPanel(library=false) {
  const root = e('section','bedrock-panel');
  const group = e('div','bedrock-games');
  const picker = library ? undefined : versionPicker();
  let fixed:BedrockInstance[]=[];
  const status = e('span','muted');
  status.setAttribute('role','status');
  const refresh = button('重新检测',async()=>{
    await Promise.all([scan(),picker?.refreshFixed()]);
  },'quiet');
  const header = e('div','bedrock-heading');
  header.append(e('h2','',library?'Windows 基岩版':'Windows 系统版本'),status,refresh);
  const card = e('div','glass bedrock-card');
  card.append(header,group);
  root.append(card);
  if (!library) {
    card.append(e('p','muted bedrock-note','商店版可能由 Windows 自动更新。如需固定版本，请使用上方列表安装。'));
    root.prepend(picker!.panel);
  }
  let found: BedrockPackage[] | undefined;
  let filter = '';
  let pending = false;
  let dirty = true;
  let timer: number | undefined;
  const schedule = () => {
    window.clearTimeout(timer);
    if (root.isConnected && Date.now() < watchUntil)
      timer = window.setTimeout(()=>{ if (root.isConnected && !document.hidden) void scan(true); },12000);
  };
  const createRow = (kind:BedrockChannel, game?:BedrockPackage) => {
    const row = e('div','bedrock-game');
    row.dataset.bedrock = kind;
    const block = document.createElement('img');
    block.src=blocks[kind]; block.alt='';
    const text = e('div','bedrock-copy');
    const name = e('div','bedrock-name');
    name.append(e('strong','',titles[kind]),e('span','bedrock-label',labels[kind]));
    const version = game ? (game.ready?'已安装':'需要修复')+' · 包版本 '+game.version : found ? '尚未安装' : '等待系统检测';
    text.append(name,e('span','muted',version));
    const actions = e('div','bedrock-actions');
    const store = button(game ? '在商店查看' : '下载安装',async()=>{
      store.disabled=true;
      try {
        const method=await api('bedrock.store',kind);
        status.textContent=method==='store'?'请在商店确认操作':'已打开官方网页';
        watchUntil=Date.now()+30*60*1000;
        schedule();
      } finally {store.disabled=false;}
    },game?.ready?'quiet':'primary');
    if (!library || !game?.ready) actions.append(store);
    if (game?.ready) {
      const play = button('启动游戏',async()=>{
        play.disabled=true;
        play.textContent='正在启动…';
        try {
          await api('bedrock.launch',kind);
          notify('已向 Windows 发送'+labels[kind]+'启动请求');
        } catch (error) {
          void scan();
          throw error;
        } finally { play.disabled=false; play.textContent='启动游戏'; }
      },'primary');
      actions.append(play);
    }
    row.append(block,text,actions);
    return row;
  };
  const applySearch = (search:string) => {
    filter=search.toLowerCase().trim();
    let count=0;
    for(const row of Array.from(group.children) as HTMLElement[]){
      row.hidden=!('基岩版 bedrock '+row.textContent).toLowerCase().includes(filter);
      if(!row.hidden) count++;
    }
    if (library) root.hidden=!count;
    return count;
  };
  const draw = () => {
    const rows = channels.flatMap(kind=>{
      const game=found?.find(item=>item.channel===kind);
      return library && !game ? [] : [createRow(kind,game)];
    });
    group.replaceChildren(...fixed.map(fixedRow),...rows);
    applySearch(filter);
    root.dispatchEvent(new Event('bedrock-change'));
  };
  const scan = async (quiet=false) => {
    if (pending || root.hidden && !library) return;
    pending=true;
    if (picker) void picker.load();
    if (library) void api('bedrock.fixed',undefined).then(list=>{
      if (root.isConnected && JSON.stringify(list??[])!==JSON.stringify(fixed)) {
        fixed=list??[];draw();
      }
    }).catch(()=>notify('暂时无法读取固定版本，请稍后重新检测'));
    refresh.disabled=true;
    if (!quiet) status.textContent='正在检测…';
    try {
      const next=await api('bedrock.installed',undefined);
      if (!root.isConnected) return;
      const changed=JSON.stringify(next)!==JSON.stringify(found);
      found=next;
      status.textContent='';
      if (dirty || changed) {dirty=false;draw();}
    } catch {
      status.textContent='检测失败，请重试';
      if (!found) {
        for(const detail of Array.from(group.querySelectorAll('.bedrock-copy .muted'))) detail.textContent='未能读取安装状态';
      }
    } finally {pending=false;refresh.disabled=false;schedule();}
  };
  root.addEventListener('bedrock-finished',()=>{
    if(picker) void picker.refreshFixed().catch(notify);
    else void scan(true);
  });
  root.addEventListener('bedrock-focus',()=>void scan(true));
  draw();
  return {root,scan,applySearch};
}
