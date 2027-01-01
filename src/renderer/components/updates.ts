import { showAnnouncement } from './announcement';
import { api, state, e, button, panel, field, notify } from '../ui';
import { choice } from './choice';
import type { UpdateStatus,DifferentialUpdateStatus } from '../../shared/types';
export function updateCard() {
    const card = panel('启动器更新', '解压即用版支持差量更新：复用已有内容，只下载变化的数据，校验后重启完成。');
    card.dataset.updateCard = 'true';
    const status = e('p', 'muted', '正在读取版本…');
    status.setAttribute('role', 'status');
    const automatic = document.createElement('input');
    automatic.type = 'checkbox';
    automatic.checked = state.settings.checkUpdatesOnStartup;
    automatic.onchange = () => { void api('settings.patch', { checkUpdatesOnStartup: automatic.checked }).then(s => { state.settings = s; }).catch(notify); };
    const channel = choice([['preview', '预览版与稳定版'], ['stable', '仅稳定版']], state.settings.updateChannel);
    channel.setAttribute('aria-label', '更新渠道');
    channel.onchange = () => { void api('settings.patch', { updateChannel: channel.value as 'preview' | 'stable' }).then(s => { state.settings = s; status.textContent = '更新渠道已保存，请检查更新。'; release.hidden = true; download.hidden = true; }).catch(notify); };
    let offer:UpdateStatus|undefined,diff:DifferentialUpdateStatus|undefined;
    const deltaStatus=e('p','muted');deltaStatus.setAttribute('role','status');
    const size=(bytes:number)=>(bytes/1048576).toFixed(1)+' MB';
    const drawDiff=()=>{
      const busy=diff?.state==='planning'||diff?.state==='downloading';
      prepare.hidden=!offer?.latest?.deltaUrl||!diff?.supported;prepare.disabled=busy||diff?.state==='ready';
      apply.hidden=diff?.state!=='ready';cancel.hidden=!busy;
      deltaStatus.textContent=!diff?.supported?'当前运行方式需下载完整包；解压即用版可使用差量更新。':diff.state==='planning'?'正在比较本地文件…':diff.state==='downloading'?`已下载 ${size(diff.downloadedBytes)} · 已复用 ${size(diff.reusedBytes)} · 总计 ${size(diff.totalBytes)}`:diff.state==='ready'?`更新已校验：仅下载 ${size(diff.downloadedBytes)}，复用 ${size(diff.reusedBytes)}。点击重启完成更新。`:diff.state==='error'?`差量更新未完成：${diff.error}。也可以下载完整版本。`:offer?.latest&&!offer.latest.deltaUrl?'此发布尚未提供差量更新包，请下载完整版本。':'';
    };
    const draw = (s: UpdateStatus) => { offer=s;status.textContent = `当前版本 ${s.currentVersion} · ${s.channel === 'preview' ? '预览渠道' : '稳定渠道'} · ${s.state === 'available' ? `发现新版本 ${s.latest?.version}` : s.state === 'current' ? '已是此渠道最新版本' : s.state === 'error' ? s.error : s.state === 'checking' ? '正在检查…' : '尚未检查'}`; release.hidden = !s.latest; download.hidden = !s.latest?.downloadUrl;drawDiff(); };
    const check = button('检查更新', async () => { check.disabled = true; status.textContent = '正在检查更新…'; try {
        draw(await api('updates.check', undefined));
    }
    finally {
        check.disabled = false;
    } });
    const release = button('查看发布说明 ↗', () => api('updates.open', 'release'), 'text-button');
    release.hidden = true;
    const download = button('下载新版本 ↗', () => api('updates.open', 'download'), 'primary');
    download.hidden = true;
    const prepare=button('下载差量更新',async()=>{prepare.disabled=true;try{diff=await api('updates.prepare',undefined);drawDiff();}finally{prepare.disabled=false;}},'primary');prepare.hidden=true;
    const apply=button('重启并完成更新',async()=>{apply.disabled=true;try{await api('updates.apply',undefined);}catch(error){apply.disabled=false;notify(error);}},'primary');apply.hidden=true;
    const cancel=button('取消更新',()=>api('updates.cancel',undefined),'quiet');cancel.hidden=true;
    const actions=e('div','update-actions');
    const news = button('查看 GitHub 公告', async () => {
      news.disabled = true;
      try {
        const result = await api('updates.check', undefined);
        draw(result);
        if (result.state === 'error') return notify(result.error || '公告同步失败');
        if (result.announcement) showAnnouncement(result.announcement, true);
        else if (result.latest?.notes) showAnnouncement({ title: 'v' + result.latest.version + ' 更新公告', body: result.latest.notes }, true);
        else notify('当前暂无公告');
      } finally { news.disabled = false; }
    }, 'quiet');
    actions.append(check,news,release,prepare,apply,cancel,download);
    card.append(field('启动时检查更新和 GitHub 公告', automatic), field('更新渠道', channel), status,deltaStatus,actions);
    void api('updates.differentialStatus',undefined).then(s=>{diff=s;drawDiff();}).catch(()=>{});
    void api('updates.status', undefined).then(draw).catch(() => { status.textContent = '暂时无法读取更新状态'; });
    const timer = setInterval(() => { if (!card.isConnected) {
        clearInterval(timer);
        return;
    } void api('updates.status', undefined).then(draw).catch(() => { });void api('updates.differentialStatus',undefined).then(s=>{diff=s;drawDiff();}).catch(()=>{}); }, 1000);
    return card;
}
