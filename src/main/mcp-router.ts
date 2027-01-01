import {app,clipboard,safeStorage,type BrowserWindow} from 'electron';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {readFile,writeFile,rename,rm} from 'node:fs/promises';
import {noPayload,type CommandRouter} from './ipc';
import {McpServer} from './services/mcp-server';
import {guide,pages,type McpStatus} from '../shared/mcp';
import type {CommandMap} from '../shared/types';
import type {DiagnosticReport} from '../shared/diagnostics';

export function registerMcp(router:CommandRouter,owner:BrowserWindow,diagnose:(id:string)=>Promise<DiagnosticReport>){
  const file=join(app.getPath('userData'),'mcp.local');
  const invoke=<K extends keyof CommandMap>(name:K,arg:CommandMap[K]['payload'])=>router.invoke(name,arg) as Promise<CommandMap[K]['result']>;
  let token='',status:McpStatus={},lastRequest=0;
  const server=new McpServer(app.getVersion(),async(name,args)=>{
    switch(name){
      case 'launcher_guide':return {guide,pages};
      case 'list_instances':return (await invoke('instances.list',undefined)).map(i=>({
        id:i.id,name:i.name,minecraft:i.minecraft,loader:i.loader?.kind,loaderVersion:i.loader?.version,status:i.status
      }));
      case 'list_tasks':return (await invoke('tasks.list',undefined)).map(t=>({
        status:t.status,progress:t.progress,bytesPerSecond:t.bytesPerSecond,phase:t.transfer?.phase
      }));
      case 'open_page':
        if(owner.isDestroyed()||Date.now()-lastRequest<3000)throw Error('busy');
        lastRequest=Date.now();
        owner.webContents.send('launcher:mcp-page',args.page);
        return {requested:args.page,message:'已发送请求，需用户在启动器中确认。'};
      case 'game_status':
      case 'diagnose':{
        if(!(await invoke('instances.list',undefined)).some(i=>i.id===args.instanceId))throw Error('instance');
        if(name==='game_status'){
          const {phase,gameReady,code}=await invoke('launch.status',args.instanceId);
          return {phase,gameReady,code};
        }
        const report=await diagnose(args.instanceId);
        return {generatedAt:report.generatedAt,fileCount:report.files.length,omitted:report.omitted.length,
          findings:report.findings.map(({id,title,suggestion})=>({id,title,suggestion}))};
      }
      default:throw Error('tool');
    }
  });
  async function start(secret:string,port:number){
    if(owner.isDestroyed())throw Error('closed');
    const url=await server.start(secret,port);
    if(owner.isDestroyed()){await server.stop();throw Error('closed');}
    token=secret;status={url};
  }
  async function restore(){
    try{
      const data=JSON.parse(safeStorage.decryptString(await readFile(file)));
      if(!/^[0-9a-f]{64}$/.test(data.token)||!Number.isInteger(data.port)||data.port<1024||data.port>65535)throw Error('config');
      await start(data.token,data.port);
    }catch(e){
      if((e as NodeJS.ErrnoException).code!=='ENOENT')status={error:'MCP 无法恢复连接，端口可能被占用。请重新开启并复制新配置。'};
    }
  }
  let pending=restore();
  owner.once('closed',()=>{void pending.then(()=>server.stop());});
  router.register('mcp.status',noPayload,async()=>{await pending;return status;});
  router.register('mcp.enable',v=>{
    if(typeof v!=='boolean')throw Error('无效 MCP 设置');
    return v;
  },async enable=>{
    const job=pending.then(async()=>{
      if(enable&&status.url)return status;
      await server.stop();token='';status={};
      try{
        if(!enable){await rm(file,{force:true});return status;}
        if(!safeStorage.isEncryptionAvailable())throw Error('storage');
        await start(randomBytes(32).toString('hex'),0);
        const config={token,port:Number(new URL(status.url!).port)};
        await writeFile(file+'.tmp',safeStorage.encryptString(JSON.stringify(config)),{mode:0o600});
        await rename(file+'.tmp',file);
      }catch{
        await server.stop();token='';
        status={error:enable?'无法开启 MCP，请检查系统加密服务及本地目录权限。':'本次服务已停止，但未能删除连接配置，请重试。'};
      }
      return status;
    });
    pending=job.then(()=>{},()=>{});
    return job;
  });
  router.register('mcp.copy',v=>{
    if(v!=='json'&&v!=='token'&&v!=='url'&&v!=='toml')throw Error('无效格式');
    return v;
  },async mode=>{
    await pending;
    const url=status.url;
    if(!url||!token)throw Error('请先开启 MCP');
    const headers={Authorization:'Bearer '+token};
    clipboard.writeText(mode==='url'?url:mode==='token'?token:mode==='toml'?
      '[mcp_servers.zhumeng]\nurl = "'+url+'"\nhttp_headers = { Authorization = "'+headers.Authorization+'" }':
      JSON.stringify({mcpServers:{zhumeng:{type:'http',url,headers}}},null,2));
  });
}
