import { localMods } from '../components/local-mods';
import { worldBackupsView } from '../components/world-backups';
import { api, button, e, heading, instancePicker, selected, state, go } from '../ui';
import { instanceWorkspace } from '../components/instance-workspace';
import { showDiagnostics } from '../components/diagnostics';
import { dialog } from '../components/dialog';

function managerPage(title: string, subtitle: string, content: HTMLElement) {
  const node = e('div', 'instance-manager-page');
  const back = button('← 返回游戏库', () => go('library'), 'quiet manager-back');
  back.setAttribute('aria-label', '返回游戏库');
  node.append(back, heading(title, subtitle));
  if (!state.instances.length) {
    const empty = e('section', 'glass empty');
    empty.append(e('h2', '', '还没有游戏实例'), e('p', 'muted', '先安装或导入游戏，再管理它的本地内容。'), button('前往下载', () => go('download'), 'primary'));
    node.append(empty);
    return node;
  }
  const target = e('section', 'glass manager-target');
  target.append(e('span', 'field-label', '管理此游戏'), instancePicker());
  node.append(target, content);
  return node;
}

export function instanceMods() {
  const item = selected();
  const content = e('section', 'glass manager-content');
  content.append(e('h2', '', '本地 Mod'), e('p', 'muted', '启用、禁用、批量更新或移除当前游戏中的 Mod。禁用时会保留文件并改用 .zhumeng 后缀。'));
  if (item) content.append(localMods());
  return managerPage('Mod 管理', '只管理当前实例内已安装的模组。', content);
}

export function instanceSaves() {
  const item = selected();
  const content = e('section', 'glass manager-content');
  content.append(e('h2', '', '存档与备份'), e('p', 'muted', '浏览这个游戏目录中的世界，创建备份并在需要时恢复。恢复前会自动保护当前进度。'));
  if (item) content.append(worldBackupsView(item.id));
  return managerPage('存档管理', '世界列表、备份和恢复都在这个独立页面中完成。', content);
}

export function instanceManage() {
  const item = selected();
  if (!item) return managerPage('管理游戏', '选择一个游戏实例开始管理。', e('div'));
  const workspace = instanceWorkspace(item, () => window.dispatchEvent(new CustomEvent('navigate', { detail: 'instanceManage' })));
  const sections = Array.from(workspace.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
  const groups = [
    {title:'外观',items:[['个性化',0],['封面',1]]},
    {title:'游戏',items:[['游戏文件',2],['设置',3],['加载器',4],['Mod 管理',5],['导出',6]]},
    {title:'维护',items:[['实例认证',7],['检查与修复',8],['移除与删除',9]]},
  ] as const;
  const content = e('div', 'instance-settings-layout');
  const side = e('nav', 'instance-settings-nav');
  side.setAttribute('aria-label', '游戏管理分类');
  const panel = e('div', 'instance-settings-panel');
  const selection=e('div','instance-settings-selection');selection.setAttribute('aria-hidden','true');side.append(selection);
  let lastIndex=-1;
  const positionSelection=()=>{
    const active=side.querySelector<HTMLElement>('.instance-settings-tab.active');
    if(!active||!side.isConnected)return;
    const parent=side.getBoundingClientRect(),target=active.getBoundingClientRect();
    selection.style.width=`${target.width}px`;selection.style.height=`${target.height}px`;
    selection.style.transform=`translate(${target.left-parent.left-side.clientLeft+side.scrollLeft}px,${target.top-parent.top-side.clientTop+side.scrollTop}px)`;
    selection.classList.add('positioned');
  };
  const show = (index: number) => {
    sessionStorage.setItem(`manage-tab:${item.id}`,String(index));
    for (const [i, section] of sections.entries()) section.hidden = i !== index;
    for (const tab of Array.from(side.querySelectorAll<HTMLButtonElement>('[data-settings-index]'))) {
      const active=Number(tab.dataset.settingsIndex)===index;
      tab.classList.toggle('active',active);
      tab.setAttribute('aria-current',active?'page':'false');
    }
    panel.replaceChildren(sections[index]);
    panel.scrollTop=0;
    panel.scrollLeft=0;
    positionSelection();
    if(lastIndex!==-1&&lastIndex!==index&&document.documentElement.dataset.motion!=='reduced'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      for(const animation of panel.getAnimations())animation.cancel();
      panel.animate([{opacity:.45,transform:`translateY(${index>lastIndex?5:-5}px)`},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
    }
    lastIndex=index;
  };
  for(const group of groups){
    const section=e('section','instance-settings-group');
    section.append(e('h2','instance-settings-group-title',group.title));
    for(const [label,index] of group.items){
      const tab = button(label, () => show(index), 'instance-settings-tab');
      tab.dataset.settingsIndex=String(index);
      section.append(tab);
    }
    side.append(section);
  }
  sections[8]?.append(button('崩溃诊断', () => showDiagnostics(item.id), 'quiet'));
  sections[8]?.append(button('查看启动日志', async () => {
    const logs = await api('launch.logs', item.id);
    const text = logs.map(x => `${new Date(x.time).toLocaleTimeString()} ${x.type === 'exit' ? `退出码 ${x.code ?? '无'} · 信号 ${x.signal ?? '无'}` : x.text ?? x.type}`).join('\n') || '尚无启动日志。';
    dialog(`${item.name} · 启动日志`, e('pre', 'logs', text));
  }, 'quiet'));
  content.append(side, panel);
  const saved=Number(sessionStorage.getItem(`manage-tab:${item.id}`)??0);
  show(Number.isInteger(saved)&&saved>=0&&saved<sections.length?saved:0);
  const node = e('div', 'instance-manage-page');
  const top=e('div','instance-manage-top');
  top.append(button('← 游戏库', () => go('library'), 'quiet manager-back'),heading(item.name,`版本设置 · Minecraft ${item.minecraft}${item.loader?` · ${item.loader.kind} ${item.loader.version}`:''}`));
  node.append(top,content);
  requestAnimationFrame(positionSelection);
  const resize=new ResizeObserver(()=>{if(!side.isConnected){resize.disconnect();return;}positionSelection();});resize.observe(side);
  side.addEventListener('keydown',event=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    const tabs=Array.from(side.querySelectorAll<HTMLButtonElement>('[data-settings-index]'));
    const current=tabs.indexOf(document.activeElement as HTMLButtonElement);if(current<0)return;
    event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:Math.max(0,Math.min(tabs.length-1,current+(event.key==='ArrowDown'?1:-1)));
    tabs[next].focus();tabs[next].click();
  });
  return node;
}

