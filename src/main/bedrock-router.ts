import { app, dialog, shell, type BrowserWindow } from 'electron';
import { noPayload, type CommandRouter } from './ipc';
import { BedrockService, channel, openStore } from './services/bedrock';
import { LeviComponent, FixedVersions, buildId } from './services/bedrock-versions';
import { BedrockContent, bedrockInstall, bedrockSearch, contentId } from './services/bedrock-content';
import type { TaskService } from './services/tasks';

export function registerBedrock(router:CommandRouter,tasks:TaskService,getWindow:()=>BrowserWindow|null,installRoot:()=>string) {
  const bedrock = new BedrockService();
  const component = new LeviComponent(app.getPath('userData'),installRoot);
  const versions = new FixedVersions(component.run,tasks);
  const content = new BedrockContent(component.run,versions,tasks);
  router.register('bedrock.available',noPayload,()=>component.available());
  router.register('bedrock.search',bedrockSearch,q=>content.search(q));
  router.register('bedrock.details',contentId,id=>content.details(id));
  router.register('bedrock.icon',contentId,id=>content.icon(id));
  router.register('bedrock.project',contentId,async id=>shell.openExternal(await content.projectUrl(id)));
  router.register('bedrock.addon',bedrockInstall,q=>content.install(q));
  router.register('bedrock.packs',buildId,b=>content.packs(b));
  router.register('bedrock.importPack',buildId,async b=>{
    const window=getWindow();
    if(!window || window.isDestroyed())return null;
    const dialogResult=await dialog.showOpenDialog(window,{title:'选择本地基岩版附加包',properties:['openFile'],
      filters:[{name:'基岩版附加包与资源包',extensions:['mcpack','mcaddon']}]});
    if(dialogResult.canceled || !dialogResult.filePaths[0])return null;
    return content.importFile(b,dialogResult.filePaths[0]);
  });
  let preparing:Promise<void>|undefined;
  router.register('bedrock.installed',noPayload,()=>bedrock.installed());
  router.register('bedrock.launch',channel,kind=>bedrock.launch(kind));
  router.register('bedrock.store',channel,kind=>openStore(kind,url=>shell.openExternal(url)));
  router.register('bedrock.prepare',noPayload,async()=>{
    if (!preparing) {
      const id=tasks.start('下载基岩版多版本组件',ctx=>component.prepare(ctx));
      preparing=tasks.wait<void>(id).finally(()=>{preparing=undefined;});
    }
    return preparing;
  });
  router.register('bedrock.fixed',noPayload,async()=>await component.available()?versions.installed():null);
  router.register('bedrock.login',noPayload,()=>versions.login());
  router.register('bedrock.signedIn',noPayload,()=>versions.signedIn());
  router.register('bedrock.cached',noPayload,()=>versions.cached());
  router.register('bedrock.download',buildId,async build=>versions.download(build));
  router.register('bedrock.catalog',noPayload,()=>versions.list());
  router.register('bedrock.install',buildId,async build=>versions.install(build));
  router.register('bedrock.play',buildId,build=>versions.play(build,async instance=>{
    const window=getWindow();
    if (!window || window.isDestroyed()) return false;
    const result=await dialog.showMessageBox(window,{
      type:'warning',title:'启动固定版本',message:'启动基岩版 '+instance.version+'？',
      detail:'LeviLauncher 可能会取消商店版或其他实例的 Windows 注册，再注册所选版本。恢复商店版时可能需要重新安装。请先关闭游戏并备份存档。'
        +(instance.isolated?'此实例使用独立游戏数据。':'此版本共用游戏数据，请勿用旧版打开新版世界。'),
      buttons:['取消','确认切换并启动'],defaultId:0,cancelId:0,
    });
    return result.response===1;
  }));
}
