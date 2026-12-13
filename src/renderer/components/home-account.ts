import { externalLogin } from "./external-account";
import { account, state, e, button, go, openAccounts, selectAccount, selectAccountKind } from '../ui';
import { choice } from './choice';
import { avatar } from './avatar';
import { dialog } from './dialog';
import { skinWorkbench } from './skin-workbench';
import { localAccountDialog, microsoftLogin } from './account-manager';
import './home-account.css';

export function addHomeAccount() {
  if (state.accountKind === 'microsoft') microsoftLogin(() => go('home'));
  else if (state.accountKind === 'external') externalLogin(() => go('home'));
  else localAccountDialog(undefined, () => go('home'));
}
export function homeAccount() {
  const column=e('div','home-player-column');
  const skinCard=e('section','glass home-skin-card');
  const node = e('aside', 'glass home-aside home-account');
  account();
  const modes = choice([['local', '离线游戏'], ['microsoft', '微软正版'], ['external', '外置认证']], state.accountKind);
  modes.setAttribute('aria-label', '登录方式');
  const content = e('div', 'home-account-content');
  let previewHidden=localStorage.getItem('home-skin-preview-hidden')==='true';
  const paint = () => {
    const identity = account();
    const microsoft = state.accountKind === 'microsoft';
    const external = state.accountKind === 'external';
    const player = e('div', 'player-summary');
    const info = e('div', 'player-info');
    info.append(e('h3', '', identity?.name ?? (external ? '尚未登录外置账户' : microsoft ? '尚未登录正版账号' : '尚未添加本地身份')), e('p', 'muted', identity ? external ? (identity.providerName ?? '外置认证') + (identity.status === 'ready' ? ' · 已登录' : ' · 需重新登录') : microsoft ? identity.status === 'ready' ? 'Microsoft · 正版账号' : 'Microsoft · 需要重新登录' : '本地身份 · 离线游戏' : external ? '使用 Yggdrasil / LittleSkin 服务器账户登录' : microsoft ? '登录拥有 Minecraft Java 版的 Microsoft 账号' : '添加玩家名，准备离线游戏'));
    player.append(avatar(identity,'head'), info);
    const canPreview=Boolean(identity&&identity.status==='ready');
    skinCard.hidden=!canPreview||previewHidden;
    skinCard.replaceChildren();
    const setPreview=(hidden:boolean)=>{previewHidden=hidden;localStorage.setItem('home-skin-preview-hidden',String(hidden));paint();};
    if(!skinCard.hidden){
      const skinHeading=e('div','home-skin-heading');
      skinHeading.append(e('span','','角色预览'),button('隐藏',()=>setPreview(true),'quiet skin-preview-hide'));
      skinCard.append(skinHeading,avatar(identity,'model'));
    }
    if (identity && (identity.kind === 'local' || identity.kind === 'microsoft')) {
      const manageSkin = button('皮肤管理', () => skinWorkbench(identity), 'text-button');
      manageSkin.classList.add('skin-manage-inline');
      info.append(manageSkin);
    }
    const actions = e('div', 'row account-actions');
    const identities = state.accounts.filter(x => x.kind === state.accountKind);
    if (identities.length > 1) actions.append(button('切换账号', () => {
      const picker = choice(identities.map(x => [x.id, x.name]), account()?.id);
      picker.setAttribute('aria-label', '当前账号');
      const modal = dialog('选择账号', picker);
      picker.onchange = () => {
        const selected = identities.find(x => x.id === picker.value);
        if (selected) selectAccount(selected);
        modal.close(); paint();
      };
    }, 'quiet'));
    if (identity?.kind === 'local') actions.append(button('修改名字', () => localAccountDialog(identity, paint), 'text-button'));
    actions.append(button(external ? '外置登录' : microsoft ? identity ? identity.status === 'ready' ? '登录其他账号' : '重新登录' : '登录 Microsoft' : '添加本地账号', addHomeAccount, 'text-button'));
    // Retain the full multiaccount manager as a separate explicit destination.
    actions.append(button(identity ? '账号设置 →' : '登录 / 添加账号 →', openAccounts, 'text-button'));
    if(canPreview)actions.append(button(previewHidden?'显示皮肤预览':'隐藏皮肤预览',()=>setPreview(!previewHidden),'text-button skin-preview-toggle'));
    content.replaceChildren(player, actions);
  };
  modes.onchange = () => { selectAccountKind(modes.value as 'local' | 'microsoft' | 'external'); paint(); };
  node.append(e('p', 'eyebrow', '旅途信息'), modes, content);
  paint();
  const appearanceChanged=(event:Event)=>{if(node.isConnected&&(event as CustomEvent<string>).detail===account()?.id)paint();};
  window.addEventListener('account-appearance-changed',appearanceChanged);
  const lifecycle=new MutationObserver(()=>{if(!node.isConnected){window.removeEventListener('account-appearance-changed',appearanceChanged);lifecycle.disconnect();}});
  lifecycle.observe(document.body,{childList:true,subtree:true});
  column.append(skinCard,node);
  return column;
}
