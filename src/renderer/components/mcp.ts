import {api,button,e,notify,panel,go} from '../ui';
import {dialog} from './dialog';
import {pages,type McpStatus} from '../../shared/mcp';

export function bindMcp(){
  return window.launcher.onMcpPage?.(page=>{
    if(!Object.hasOwn(pages,page)||document.querySelector('dialog[open]'))return;
    const body=e('div','stack');
    const modal=dialog('AI 请求打开页面',body);
    const actions=e('div','row wrap');
    actions.append(button('取消',()=>modal.close(),'quiet'),button('打开'+pages[page],async()=>{
      modal.close();
      if((await api('mcp.status',undefined)).url)go(page);
    },'primary'));
    body.append(e('p','','本机 MCP 客户端请求切换到「'+pages[page]+'」。请先确认当前编辑已保存。'),actions);
  });
}
export function mcpCard(){
  const node=panel('MCP · AI 助手','允许受信任的本机 AI 客户端查阅操作指南、游戏实例、任务进度、运行状态和诊断建议。切换页面需要你确认。');
  const body=e('div','stack');
  node.append(body);
  function render(status:McpStatus){
    const active=!!status.url;
    const row=e('div','row wrap');
    const toggle=button(active?'关闭并撤销授权':'开启 MCP',async()=>{
      toggle.disabled=true;
      try{render(await api('mcp.enable',!active));}finally{toggle.disabled=false;}
    },active?'quiet':'primary');
    row.append(toggle,e('strong','',active?'已开启 · 仅本机':'未开启'));
    body.replaceChildren(row);
    if(status.error)body.append(e('p','error',status.error),button('清除连接配置',async()=>render(await api('mcp.enable',false)),'quiet'));
    if(!active){
      body.append(e('p','muted','开启后随启动器运行，关闭后旧令牌失效。不会开放账号、原始日志、文件写入或命令执行权限。'));
      return;
    }
    const endpoint=e('code','',status.url);endpoint.style.userSelect='text';
    const actions=e('div','row wrap');
    for(const [mode,label] of [['json','复制 JSON 配置'],['toml','复制 Codex 配置'],['url','复制地址'],['token','复制令牌']] as const){
      actions.append(button(label,async()=>{
        await api('mcp.copy',mode);
        notify(mode==='url'?'地址已复制':'已复制，内容含访问令牌，请勿分享。',{kind:'success'});
      },mode==='json'?'primary':'quiet'));
    }
    body.append(endpoint,e('p','muted','选择 Streamable HTTP，将配置粘贴到客户端的 MCP 设置中。手动添加时使用 Bearer 令牌。配置含令牌，请勿分享或提交到仓库。'),actions,
      e('p','muted','连接后可以问 AI「列出我的游戏实例，帮我分析启动失败的原因」。启动器退出后连接暂停。'));
  }
  void api('mcp.status',undefined).then(render).catch(()=>body.append(e('p','muted','暂时无法读取 MCP 状态。')));
  return node;
}
