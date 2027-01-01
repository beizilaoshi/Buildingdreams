import { openWorlds } from '../worlds';
import { launchControls } from "../components/launch-controls";
import { bedrockPanel } from "../components/bedrock";
import {
  api,
  state,
  selected,
  e,
  button,
  heading,
  input,
  field,
  persistFavorite,
  go,
  refresh,
  notify,
} from "../ui";
import { directoryWorkspace } from '../components/instance-workspace';
import '../components/instance-workspace.css';
import { gameVersionNotice } from '../components/game-version-notice';
import { dialog } from '../components/dialog';
import copyIcon from 'lucide-static/icons/copy.svg?raw';
function copyGlyph(){const template=document.createElement('template');template.innerHTML=copyIcon.trim();const svg=template.content.firstElementChild as SVGElement;svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');return svg;}
export function library() {
  const node = e("div");
  node.append(heading("游戏库", "把每一次出发，都留在这里。"));
  node.append(gameVersionNotice());
  const tools = e("div", "toolbar");
  const search = input("", "搜索游戏或版本");
  search.setAttribute("aria-label", "搜索游戏");
  const showHidden=input();showHidden.type='checkbox';showHidden.checked=localStorage.getItem('library-show-hidden')==='true';showHidden.setAttribute('aria-label','显示隐藏版本');
  const grid = e("div", "library-grid");
  const bedrock = bedrockPanel(true);
  const render = () => {
    const bedrockCount = bedrock.applySearch(search.value);
    grid.replaceChildren();
    for (const item of state.instances
      .filter((x) =>
        (showHidden.checked || x.displayType !== 'hidden') &&
        (x.name + x.minecraft + (x.description ?? '') + (x.category ?? ''))
          .toLowerCase()
          .includes(search.value.toLowerCase()),
      )
      .sort(
        (a, b) =>
          Number(state.favorites.has(b.id)) - Number(state.favorites.has(a.id)),
      )) {
      const card = e("article", "glass game-card");
      const art = e("div", "game-art");
      art.append(
        e("span", "version-watermark", item.minecraft),
        e("span", "badge", item.loader?.kind ?? "VANILLA"),
      );
      if(item.icon) void api('instances.icon',item.id).then(url=>{if(url){const image=document.createElement('img');image.className='instance-library-icon';image.src=url;image.alt=item.name+' 的游戏图标';art.append(image);}}).catch(()=>{});
      if(item.cover) void api('instances.cover',item.id).then(url=>{if(url&&art.isConnected){art.classList.add('has-cover');const image=document.createElement('img');image.className='instance-cover-image';image.src=url;image.alt=item.name+' 的自定义封面';art.prepend(image);}}).catch(()=>{});
      card.append(
        art,
        e("h2", "", item.name),
        e(
          "p",
          "muted",
          `${item.minecraft} · ${item.status === "ready" ? "就绪" : "需要修复"}`,
        ),
        e("p", "muted game-data-path", `游戏数据目录：${item.gameDir}`),
      );
      if(item.description)card.append(e('p','muted instance-description',item.description));
      if(item.category)card.append(e('span','badge',item.category));
      const displayLabel:Record<string,string>={normal:'常规',mod:'Mod',uncommon:'不常用',fool:'愚人节',hidden:'隐藏'};
      if(item.displayType && item.displayType!=='auto')card.append(e('span','badge',displayLabel[item.displayType]));
      const actions = e("div", "game-card-actions");
      const updateSelection = () => {
        for (const select of Array.from(grid.querySelectorAll<HTMLButtonElement>('[data-select-instance]'))) {
          const active = select.dataset.selectInstance === selected()?.id;
          select.textContent = active ? '首页当前游戏' : '设为首页游戏';
          select.setAttribute('aria-pressed', String(active));
          select.classList.toggle('current-game-label', active);
          select.classList.toggle('quiet', !active);
        }
      };
      actions.append(launchControls(item.id, 'primary game-card-launch', updateSelection));
      const secondary = e("div", "game-card-secondary");
      const isCurrent = selected()?.id === item.id;
      const select = button(
        isCurrent ? "⌂ 首页当前游戏" : "设为首页游戏",
        () => {
          state.instanceId = item.id;
          localStorage.setItem("instance", item.id);
          render();
        },
        isCurrent ? "current-game-label" : "quiet",
      );
      select.dataset.selectInstance = item.id;
      select.setAttribute('aria-pressed', String(isCurrent));
      secondary.append(select);
      const duplicate=button('',()=>{
        const name=input(`${item.name} 副本`,'新实例名称');name.maxLength=100;
        const modal=dialog('复制游戏实例',e('div','form-stack', '请先关闭该实例正在运行的 Minecraft。完整游戏数据会复制到独立目录，游戏版本文件继续共用，存档、Mod 与配置会分开。'));
        modal.append(field('副本名称',name));
        modal.append(button('开始复制',async()=>{
          const value=name.value.trim();if(!value){notify('请输入副本名称');name.focus();return;}
          modal.close();
          try{
            const taskId=await api('instances.duplicate',{id:item.id,name:value});notify('已开始复制；可在顶部任务栏查看进度。');
            while(true){await new Promise(resolve=>setTimeout(resolve,500));const tasks=await api('tasks.list',undefined),task=tasks.find(entry=>entry.id===taskId);if(!task)break;if(task.status==='completed'){await refresh();notify(`“${value}”已复制完成。`);break;}if(task.status==='failed'||task.status==='cancelled'){notify(task.error??'复制未完成');break;}}
          }catch(error){notify(error instanceof Error?error.message:String(error));}
        },'primary'));
        name.focus();
      },'quiet icon-button instance-duplicate');duplicate.append(copyGlyph());duplicate.title='复制实例';duplicate.setAttribute('aria-label','复制实例');secondary.append(duplicate);
      const favorite = button(
          state.favorites.has(item.id) ? "★" : "☆",
          async () => {
            await persistFavorite(item.id);
            render();
          },
          "icon-button",
        );
      favorite.title = state.favorites.has(item.id) ? "取消收藏" : "加入收藏";
      favorite.setAttribute("aria-label", favorite.title);
      secondary.append(favorite);
      secondary.append(button("目录", () => api('instances.openFolder',{id:item.id,folder:'root'}).catch(error=>notify(`打开目录失败：${String(error)}`)), "quiet"));
      const management=e('div','game-card-management');
      management.append(button('存档管理',()=>openWorlds(item.id,'library'),'quiet world-entry'),button('版本设置', () => {
        state.instanceId=item.id;localStorage.setItem('instance',item.id);go('instanceManage');
      }, 'quiet version-settings-entry'),button('切换加载器',()=>{
        state.instanceId=item.id;localStorage.setItem('instance',item.id);
        sessionStorage.setItem(`manage-tab:${item.id}`,'4');go('instanceManage');
      },'quiet loader-settings-entry'));
      actions.append(secondary);
      actions.append(management);
      card.append(actions);
      grid.append(card);
    }
    if (state.instances.length && !grid.childElementCount && !bedrockCount) {
      const empty = e('section', 'glass empty');
      empty.append(e('h2', '', '没有匹配的游戏'), e('p', 'muted', `没有找到“${search.value}”。试试其他名称或版本。`), button('清空搜索', () => { search.value = ''; render(); search.focus(); }, 'quiet'));
      grid.append(empty);
    }
    if (!state.instances.length && !bedrockCount) {
      const empty = e("section", "glass empty");
      empty.append(
        e("div", "empty-mark", "◇"),
        e("h2", "", "世界还未启程"),
        e("p", "muted", "从一个全新的 Minecraft 版本开始。"),
        button("安装游戏", () => go("download"), "primary"),
      );
      grid.append(empty);
    }
  };
  search.oninput = render;
  showHidden.onchange=()=>{localStorage.setItem('library-show-hidden',String(showHidden.checked));render();};
  tools.append(
    search,
    field('显示隐藏版本',showHidden),
    button('管理目录',()=>directoryWorkspace(render),'quiet'),
    button(
      "导入游戏目录",
      async () => {
        const path = await api("dialog.choose", "game");
        if (path) {
          await api("instances.import", path);
          await refresh();
          render();
          notify("游戏目录已导入");
        }
      },
      "quiet",
    ),
  );
  node.append(tools, bedrock.root, grid);
  bedrock.root.addEventListener('bedrock-change',()=>{ if (!grid.querySelector('.game-card')) render(); });
  void bedrock.scan();
  render();
  return node;
}
