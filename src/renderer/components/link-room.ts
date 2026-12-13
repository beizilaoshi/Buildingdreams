import {api,e,button,panel,notify,go,heading,field} from '../ui';
import type {LinkState} from '../../shared/link';
export function showLink(){go('link');}
export function linkRoom(){
 const body=e('div','link-page');
 const header=e('header','link-header');header.append(button('← 关于',()=>go('about'),'quiet'),heading('联机大厅','与朋友一起，进入同一个世界。'));body.append(header);

 const setup=panel('组件与发现节点','从官方 EasyTier/EasyTier GitHub Releases 下载并解压 Windows 压缩包，保留 wintun.dll 等文件。选择你信任的可执行组件（已验证 2.6.4）。不自动下载或运行服务。');
 const core=document.createElement('input');core.setAttribute('aria-label','EasyTier core 路径');core.placeholder='easytier-core.exe 绝对路径';
 const cli=document.createElement('input');cli.setAttribute('aria-label','EasyTier CLI 路径');cli.placeholder='easytier-cli.exe 绝对路径';
 const peers=document.createElement('textarea');peers.setAttribute('aria-label','发现节点');peers.placeholder='每行一个可信节点，如 tcp://你的服务器:11010';
 const row1=e('div','link-path-row');row1.append(core,button('选择 core',async()=>{const p=await api('link.pickCore',undefined);if(p)core.value=p;}));
 const row2=e('div','link-path-row');row2.append(cli,button('选择 CLI',async()=>{const p=await api('link.pickCli',undefined);if(p)cli.value=p;}));
 const status=e('p','link-status-text');status.setAttribute('role','status');const details=e('pre','link-diagnostics');
 const invite=document.createElement('textarea');invite.setAttribute('aria-label','私密邀请码');invite.placeholder='粘贴朋友发来的 zm-link:1:… 邀请码';invite.autocomplete='off';
 const result=document.createElement('textarea');result.readOnly=true;result.setAttribute('aria-label','本房间私密邀请码');result.hidden=true;
 let closed=false;let busy=false;let revision=0;let readSequence=0;let timer:ReturnType<typeof setInterval>|undefined;let latest:LinkState={status:'idle',config:{corePath:'',cliPath:'',peers:[]}};const controls:HTMLButtonElement[]=[];
 function render(s:LinkState){if(closed)return;latest=s;status.textContent=({idle:'未联机',starting:'正在启动，可点击离开取消',connected:'本机联机组件已启动（同伴连接以列表为准）',error:'联机失败'})[s.status]+(s.virtualIp?` · 虚拟 IP ${s.virtualIp}`:'')+(s.error?` · ${s.error}`:'');details.textContent=[s.node?'本机 / NAT 状态\n'+s.node:'',s.peers?'同伴 / 延迟 / NAT\n'+s.peers:''].filter(Boolean).join('\n\n');result.value=s.invite??'';result.hidden=!s.invite;roomStatus.dataset.status=s.status;ipLabel.textContent=s.virtualIp??'等待连接';copyIp.disabled=!s.virtualIp;copyInvite.disabled=!s.invite;leave.disabled=busy||s.status==='idle';for(const b of controls)b.disabled=busy||s.status==='starting'||s.status==='connected';}
 async function action(fn:()=>Promise<LinkState>){const request=++revision;readSequence++;busy=true;render(latest);try{const state=await fn();if(request===revision)render(state);}catch(err){if(!closed&&request===revision)notify(err instanceof Error?err.message:String(err),{kind:'error'});}finally{if(request===revision){busy=false;render(latest);}}}
 const save=button('保存并验证组件',()=>action(()=>api('link.configure',{corePath:core.value.trim(),cliPath:cli.value.trim(),peers:peers.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)}))) as HTMLButtonElement;
 const create=button('创建私密房间',()=>action(()=>api('link.create',undefined)),'primary') as HTMLButtonElement;
 const join=button('加入邀请码房间',()=>action(()=>api('link.join',{invite:invite.value.trim()})),'primary') as HTMLButtonElement;
 controls.push(save,create,join);
 const configuration=document.createElement('details');configuration.className='link-configuration';
 configuration.append(e('summary','','组件与节点配置'));
 setup.append(field('EasyTier Core',row1),field('EasyTier CLI',row2),field('发现节点',peers),save);configuration.append(setup);
 const roomStatus=e('section','glass link-room-status'),ipLabel=e('strong','link-ip','等待连接');
 const statusHead=e('div','link-status-heading');statusHead.append(e('span','link-status-dot'),e('h2','','连接状态'));roomStatus.append(statusHead,status);
 const ipBlock=e('div','link-ip-block');ipBlock.append(e('span','muted','虚拟 IP'),ipLabel);
 const copyIp=button('复制 IP',async()=>{await api('link.copy',{kind:'ip'});notify('虚拟 IP 已复制',{kind:'success'});},'quiet');
 const copyInvite=button('复制邀请码',async()=>{await api('link.copy',{kind:'invite'});notify('邀请码含密钥，请仅分享给可信朋友',{kind:'success'});},'quiet');
 const leave=button('离开房间',()=>action(()=>api('link.leave',undefined)),'quiet');
 const roomActions=e('div','link-room-actions');roomActions.append(copyIp,copyInvite,leave);roomStatus.append(ipBlock,roomActions);
 const createCard=panel('创建房间','作为房主，邀请朋友一起联机。');createCard.classList.add('link-create');
 createCard.append(e('span','link-step','01 / HOST'),e('p','link-instruction','进入 Minecraft 世界并对局域网开放，再将邀请码和游戏端口分享给朋友。'),create);
 const joinCard=panel('加入房间','粘贴朋友分享的私密邀请码。');joinCard.classList.add('link-join');
 joinCard.append(field('邀请码',invite),join);
 const roomGrid=e('div','link-room-grid');roomGrid.append(createCard,joinCard);
 const help=e('section','link-help');help.append(e('strong','','连接后怎么进入游戏？'),e('p','muted','房主在 Minecraft 中选择“对局域网开放”，朋友在多人游戏中使用房主的虚拟 IP:游戏端口直连。'),e('p','muted','邀请码含网络密钥，仅分享给可信朋友。切换页面保持连接，退出启动器会断开。'));
 const diagnostics=document.createElement('details');diagnostics.className='link-configuration';diagnostics.append(e('summary','','节点与连接诊断'),details);
 body.append(roomStatus,roomGrid,help,configuration,diagnostics);
 render(latest);
 void (async()=>{
 const initialRevision=revision;
 try{const state=await api('link.state',undefined);if(closed)return;if(initialRevision===revision){configuration.open=!state.config.corePath||!state.config.cliPath;core.value=state.config.corePath;cli.value=state.config.cliPath;peers.value=state.config.peers.join('\n');render(state);}}
 catch{if(!closed&&initialRevision===revision)render({...latest,error:'暂时无法读取联机状态，将自动重试'});}
 if(closed)return;
 timer=setInterval(async()=>{if(!body.isConnected){closed=true;clearInterval(timer);return;}if(closed||busy)return;const request=revision;const sequence=++readSequence;try{const state=await api('link.state',undefined);if(!closed&&!busy&&request===revision&&sequence===readSequence)render(state);}catch{if(!closed&&!busy&&request===revision&&sequence===readSequence)render({...latest,error:'暂时无法读取联机状态，将自动重试'});}},2500);
 })();
 return body;
}

