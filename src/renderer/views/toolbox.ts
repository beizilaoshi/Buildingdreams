import pin from 'lucide-static/icons/pin.svg?raw';
import globe from 'lucide-static/icons/globe.svg?raw';
import {api,e,button,heading,panel,notify,input} from '../ui';
import {choice} from '../components/choice';
import {dialog} from '../components/dialog';
import {minecraftSites,type DailyLotState} from '../../shared/toolbox';
function chooseSite(site:typeof minecraftSites[number]){
  const body=e('div','site-open-options');
  const modal=dialog('打开方式',body);
  modal.classList.add('site-open-dialog');
  const intro=e('div','site-open-intro');
  const logo=document.createElement('img');logo.src='./assets/sites/'+site.logo;logo.alt='';
  const info=e('div');info.append(e('strong','',site.name),e('span','muted',new URL(site.url).hostname));
  intro.append(logo,info);body.append(intro);
  for(const [mode,title,description,icon] of [
    ['floating','置顶悬浮窗','拖动标题栏移动，拖动窗口边缘调整大小',pin],
    ['browser','浏览器打开','使用系统默认浏览器访问网站',globe]
  ] as const){
    const option=button('',async()=>{
      option.disabled=true;
      try{await api('toolbox.openSite',{id:site.id,mode});modal.close();}
      finally{option.disabled=false;}
    },'site-open-option');
    const mark=e('span','site-open-mark');mark.innerHTML=icon;
    const copy=e('div');copy.append(e('strong','',title),e('span','muted',description));
    option.append(mark,copy);body.append(option);
  }
}
export function toolbox(){
  const page=e('div','toolbox-page');page.append(heading('综合','查资料、找灵感，也给今天留一点小惊喜。'));
  const daily=panel('每日一签','每天一次，签文会留在这里。');daily.classList.add('daily-lot-card');
  const artwork=e('div','daily-lot-art');artwork.setAttribute('aria-hidden','true');artwork.append(e('span','','梦'),e('span','','签'));
  const copy=e('div','daily-lot-copy'),status=e('p','muted','正在读取今日签…');status.setAttribute('role','status');
  const action=button('读取中',()=>{},'primary');action.disabled=true;
  copy.append(e('span','toolbox-kicker','A LITTLE MOMENT FOR TODAY'),status,action,e('p','daily-lot-note','仅供娱乐 · 按本机日期每日一次 · 重启后保留'));
  daily.append(artwork,copy);
  let busy=false;
  const showLot=(result:DailyLotState)=>{if(!result.lot)return;const content=e('div','daily-lot-result');content.append(e('span','toolbox-kicker',result.date),e('span','daily-lot-seal','今日签'),e('h3','',result.lot.title),e('p','daily-lot-verse',result.lot.verse),e('p','muted',result.lot.suggestion),e('p','daily-lot-note','今日签已收藏，今天无法再次抽取。明天再来相见。'));dialog('我的今日签',content).classList.add('daily-lot-dialog');};
  const paint=(result:DailyLotState)=>{
    status.textContent=result.lot?`${result.date} · 今日已抽取「${result.lot.title}」`:`${result.date} · 今日还未抽签`;
    action.textContent=result.lot?'查看本日签':'抽取今日签';action.disabled=false;
    action.onclick=()=>{if(busy)return;busy=true;action.disabled=true;
      void (async()=>{const fresh=await api('toolbox.dailyLot',undefined);if(!page.isConnected)return;if(fresh.date!==result.date){paint(fresh);return;}if(fresh.lot){paint(fresh);showLot(fresh);return;}action.textContent='正在抽取…';daily.classList.add('is-drawing');const [saved]=await Promise.all([api('toolbox.drawLot',undefined),new Promise(resolve=>setTimeout(resolve,1400))]);if(!page.isConnected)return;paint(saved);showLot(saved);})().catch(error=>{notify(error);if(page.isConnected)paint(result);}).finally(()=>{busy=false;daily.classList.remove('is-drawing');});
    };
  };
  void api('toolbox.dailyLot',undefined).then(paint).catch(error=>{status.textContent=String(error).replace(/^Error:\s*/,'');action.textContent='重试';action.disabled=false;action.onclick=()=>{action.disabled=true;void api('toolbox.dailyLot',undefined).then(paint).catch(notify).finally(()=>{action.disabled=false;});};});
  const sites=panel('Minecraft 网站导航','点击网站，选择置顶悬浮窗或系统浏览器。');
  const tools=e('div','toolbox-site-tools'),search=input('','搜索网站、用途或名称');search.type='search';search.setAttribute('aria-label','搜索 Minecraft 网站');
  const categories=choice([['all','全部网站'],...Array.from(new Set(minecraftSites.map(site=>site.category))).map(category=>[category,category] as [string,string])],'all');categories.setAttribute('aria-label','网站分类');
  const grid=e('div','toolbox-sites'),count=e('p','muted toolbox-site-count');count.setAttribute('role','status');
  const renderSites=()=>{
    const query=search.value.trim().toLowerCase();
    const visible=minecraftSites.filter(site=>(categories.value==='all'||site.category===categories.value)&&`${site.name} ${site.description} ${site.url} ${site.category}`.toLowerCase().includes(query));
    grid.replaceChildren();count.textContent=`${visible.length} 个网站 · 共 ${minecraftSites.length} 个`;
    for(const site of visible){
      const card=button('',()=>chooseSite(site),'toolbox-site');card.setAttribute('aria-label',`打开 ${site.name}`);
      const text=e('div','toolbox-site-copy');text.append(e('strong','',site.name),e('p','muted',site.description),e('span','toolbox-site-url',new URL(site.url).hostname));
      const mark=e('span','toolbox-site-mark'),image=document.createElement('img');image.src=`./assets/sites/${site.logo}`;image.alt=`${site.name} Logo`;image.width=40;image.height=40;mark.append(image);
      card.append(mark,text,e('span','toolbox-site-arrow','↗'));grid.append(card);
    }
    if(!visible.length)grid.append(e('p','toolbox-site-empty','没有匹配的网站，试试其他名称或分类。'));
  };
  search.oninput=renderSites;categories.onchange=renderSites;
  tools.append(search,categories,count);sites.append(tools,grid);renderSites();page.append(daily,sites);return page;
}
