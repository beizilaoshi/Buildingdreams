import { SiteWindows } from './site-window';
import type { LaunchService } from "./services/launch";
import { deviceVerificationUri } from "./services/microsoft-auth";
import { copyInstanceIcon, instanceIcon } from './services/instance-icons';
import { copyInstanceCover, instanceCover } from './services/instance-covers';
import { publishLaunchScript } from "./services/launch-export";
import { rememberModSelection } from "./services/mod-selection";
import { InstanceFiles } from "./services/instance-files";
import { WorldBackupService } from "./services/world-backups";
import { WorldItems } from './services/world-items';
import { app, BrowserWindow, dialog, shell, protocol, net } from "electron";
import { copyFile, mkdir, stat, readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { noPayload, type CommandRouter } from "./ipc";
import {sponsorUrl,minecraftSites} from '../shared/toolbox';
import {DailyLotService} from './services/daily-lot';
import type { InstanceService } from "./services/instances";
const purposes = [
  "wallpaper",
  "java",
  "game",
  "mod",
  "pack",
  "supplied",
  "export",
] as const;
export function registerUiCommands(
  router: CommandRouter,
  instances: InstanceService,
  getWindow: () => BrowserWindow | null,
  launch?: LaunchService,
) {
  const instanceId=(value:unknown)=>{if(typeof value!=='string'||!value||value.length>200)throw Error('无效实例');return value;};
  const instanceFiles=new InstanceFiles(instances);
  const worldBackups=new WorldBackupService(instances,join(app.getPath('userData'),'world-backups'));
  router.register('instances.chooseIcon',instanceId,async id=>{
    await instances.get(id);
    const selection=await dialog.showOpenDialog(getWindow()!,{title:'选择 PNG 图标（2 MB、1024 像素以内）',properties:['openFile'],filters:[{name:'PNG 图标',extensions:['png']}]});
    if(selection.canceled||!selection.filePaths[0])return null;
    const icon=await copyInstanceIcon(join(app.getPath('userData'),'instance-icons'),selection.filePaths[0]);return instances.setIcon(id,icon);
  });
  router.register('instances.icon',instanceId,async id=>{const item=await instances.get(id);return item.icon?instanceIcon(join(app.getPath('userData'),'instance-icons'),item.icon):null;});
  router.register('instances.clearIcon',instanceId,async id=>{await instances.get(id);return instances.setIcon(id,null);});
  router.register('instances.chooseCover',instanceId,async id=>{
    await instances.get(id);
    const selection=await dialog.showOpenDialog(getWindow()!,{title:'选择版本封面 PNG（8 MB、4096 像素以内）',properties:['openFile'],filters:[{name:'PNG 图片',extensions:['png']}]});
    if(selection.canceled||!selection.filePaths[0])return null;
    const cover=await copyInstanceCover(join(app.getPath('userData'),'instance-covers'),selection.filePaths[0]);return instances.setCover(id,cover);
  });
  router.register('instances.cover',instanceId,async id=>{const item=await instances.get(id);return item.cover?instanceCover(join(app.getPath('userData'),'instance-covers'),item.cover):null;});
  router.register('instances.clearCover',instanceId,async id=>{await instances.get(id);return instances.setCover(id,null);});
  router.register('instances.browseFolder',value=>{
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('无效目录');const d=value as Record<string,unknown>;
    if(Object.keys(d).some(k=>!['id','folder','relativePath','offset'].includes(k))||!['root','version','mods','saves','resourcepacks','screenshots'].includes(String(d.folder))||(d.relativePath!==undefined&&(typeof d.relativePath!=='string'||d.relativePath.length>4096))||(d.offset!==undefined&&(!Number.isSafeInteger(d.offset)||Number(d.offset)<0||Number(d.offset)>1_000_000)))throw Error('无效目录类型');
    return {id:instanceId(d.id),folder:d.folder as import('../shared/types').InstanceFolder,relativePath:d.relativePath as string|undefined,offset:d.offset as number|undefined};
  },d=>instanceFiles.browse(d.id,d.folder,d.relativePath,d.offset));
  router.register('instances.openFolder',value=>{
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('无效目录');const d=value as Record<string,unknown>;
    if(Object.keys(d).some(k=>!['id','folder'].includes(k))||!['root','version','mods','saves','resourcepacks','screenshots'].includes(String(d.folder)))throw Error('无效目录类型');
    return {id:instanceId(d.id),folder:d.folder as import('../shared/types').InstanceFolder};
  },async d=>{const path=await instanceFiles.openFolder(d.id,d.folder);const error=await shell.openPath(path);if(error)throw Error(`无法打开目录：${error}`);});
  router.register('worlds.list',instanceId,id=>worldBackups.worlds(id));
  const items=new WorldItems();
  getWindow()?.once('closed',()=>items.dispose());
  router.register('worlds.items',instanceId,async id=>items.list(await instances.get(id)));
  router.register('worlds.icons',v=>{
    const {id,ids}=v as {id:unknown;ids:unknown};
    if(!Array.isArray(ids)||ids.length>80||ids.some(x=>typeof x!=='string'||x.length>200||!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(x)))throw Error('无效物品列表');
    return {id:instanceId(id),ids};
  },async d=>items.icons(await instances.get(d.id),d.ids));
  const worldPayload=(value:unknown)=>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('无效存档参数');const d=value as Record<string,unknown>;if(Object.keys(d).some(k=>!['id','world','retentionCount'].includes(k))||typeof d.id!=='string'||!d.id||d.id.length>200||typeof d.world!=='string'||!d.world||d.world.length>200||(d.retentionCount!==undefined&&(!Number.isSafeInteger(d.retentionCount)||Number(d.retentionCount)<0||Number(d.retentionCount)>100)))throw Error('无效存档参数');return {id:d.id,world:d.world,retentionCount:d.retentionCount as number|undefined};};
  const backupPayload=(value:unknown)=>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('无效存档参数');const d=value as Record<string,unknown>;if(Object.keys(d).some(k=>!['id','world','backupId','retentionCount'].includes(k))||typeof d.id!=='string'||!d.id||d.id.length>200||typeof d.world!=='string'||!d.world||d.world.length>200||typeof d.backupId!=='string'||d.backupId.length>64||(d.retentionCount!==undefined&&(!Number.isSafeInteger(d.retentionCount)||Number(d.retentionCount)<0||Number(d.retentionCount)>100)))throw Error('无效存档参数');return {id:d.id,world:d.world,backupId:d.backupId,retentionCount:d.retentionCount as number|undefined};};
  router.register('worlds.gallery',instanceId,id=>worldBackups.gallery(id));
  router.register('worlds.detail',v=>{
    const {playerId,...rest}=(v??{}) as Record<string,unknown>;
    if(playerId!==undefined&&typeof playerId!=='string')throw Error('无效玩家');
    return {...worldPayload(rest),playerId};
  },d=>worldBackups.detail(d.id,d.world,d.playerId));
  router.register('worlds.edit',v=>{
    const d=v as import('../shared/world').WorldChange;
    worldPayload({id:d?.id,world:d?.world});
    return d;
  },d=>worldBackups.edit(d));
  router.register('worldBackups.list',worldPayload,d=>worldBackups.list(d.id,d.world));
  router.register('worldBackups.usage',instanceId,id=>worldBackups.usage(id));
  router.register('worldBackups.create',worldPayload,d=>worldBackups.create(d.id,d.world,d.retentionCount));
  router.register('worldBackups.restore',backupPayload,d=>worldBackups.restore(d.id,d.world,d.backupId,d.retentionCount));
  router.register('worldBackups.delete',backupPayload,d=>worldBackups.delete(d.id,d.world,d.backupId));
  router.register('launch.export', value=>{
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('无效导出参数');
    const data=value as Record<string,unknown>;
    if(Object.keys(data).some(k=>!['instanceId','environment'].includes(k))||typeof data.instanceId!=='string'||!data.instanceId||data.instanceId.length>4096||typeof data.environment!=='boolean')throw Error('无效导出参数');
    return {instanceId:data.instanceId,environment:data.environment};
  },async data=>{
    if(!launch)throw Error('启动服务未连接');
    const script=await launch.exportScript(data.instanceId,data.environment);
    const result=await dialog.showSaveDialog(getWindow()!,{title:'导出脱敏启动脚本',defaultPath:'启动游戏.ps1',filters:[{name:'PowerShell',extensions:['ps1']}],properties:['showOverwriteConfirmation']});
    if(result.canceled||!result.filePath)return null;
    return publishLaunchScript(result.filePath,script);
  });
  router.register(
    "window.action",
    (value) => {
      if (!["minimize", "maximize", "close"].includes(String(value)))
        throw new Error("无效窗口操作");
      return value as "minimize" | "maximize" | "close";
    },
    async (action) => {
      const win = getWindow();
      if (action === "close") win?.close();
      else if (action === "minimize") win?.minimize();
      else if (win?.isMaximized()) win.unmaximize();
      else win?.maximize();
    },
  );
  router.register("dialog.chooseMods", noPayload, async () => {
    const result = await dialog.showOpenDialog(getWindow()!, {title:"选择本地 Mod（最多 200 个）",properties:["openFile","multiSelections"],filters:[{name:"Mod",extensions:["jar"]}]});
    return result.canceled || !result.filePaths.length ? null : rememberModSelection(result.filePaths);
  });
  router.register(
    "dialog.choose",
    (value) => {
      if (!purposes.includes(value as any)) throw new Error("无效文件选择");
      return value as (typeof purposes)[number];
    },
    async (purpose) => {
      if (purpose === "export") {
        const result = await dialog.showSaveDialog(getWindow()!, {
          title: "导出整合包",
          defaultPath: "筑梦整合包.mrpack",
          filters: [{ name: "Modrinth 整合包", extensions: ["mrpack"] }],
        });
        return result.canceled ? null : (result.filePath ?? null);
      }
      const filters =
        purpose === "wallpaper"
          ? [{ name: "壁纸", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }]
          : purpose === "java"
            ? [{ name: "Java", extensions: ["exe"] }]
            : purpose === "mod"
              ? [{ name: "Mod", extensions: ["jar"] }]
              : purpose === "pack"
                ? [{ name: "整合包", extensions: ["mrpack", "zip"] }]
                : [{ name: "文件", extensions: ["jar", "zip"] }];
      const result = await dialog.showOpenDialog(getWindow()!, {
        title: "选择文件",
        properties: [purpose === "game" ? "openDirectory" : "openFile"],
        filters,
      });
      if (result.canceled || !result.filePaths[0]) return null;
      const file = result.filePaths[0];
      if (purpose !== "wallpaper") return file;
      const info = await stat(file);
      if (
        !info.isFile() ||
        info.size > 30 * 1024 * 1024 ||
        !/^\.(png|jpe?g|webp|gif)$/i.test(extname(file))
      )
        throw new Error("请选择 30 MB 以内的图片或 GIF");
      const name = randomUUID() + extname(file).toLowerCase();
      const root = join(app.getPath("userData"), "wallpapers");
      await mkdir(root, { recursive: true });
      await copyFile(file, join(root, name));
      return "zhumeng-wallpaper://local/" + name;
    },
  );
  router.register(
    "app.openVerification",
    deviceVerificationUri,
    async (url) => {
      await shell.openExternal(url);
    },
  );
  router.register("app.licenses", noPayload, async () =>
    readFile(join(__dirname, "../renderer/licenses.txt"), "utf8"),
  );
  router.register('app.openProject',value=>{
    if(value==='mengmiao-copyright')return mengmiaoArchiveUrl;
    const project=projectCredits.find(project=>project.id===value);
    if(!project)throw new Error('未知项目');
    return project.url;
  },async url=>{await shell.openExternal(url);});
  router.register('app.openSponsor',noPayload,async()=>{await shell.openExternal(sponsorUrl);});
  router.register('app.openMinecraftStore',noPayload,async()=>{await shell.openExternal('https://www.minecraft.net/en-us/store/minecraft-java-bedrock-edition-pc');});
  const siteWindows=new SiteWindows();
  router.register('toolbox.openSite',value=>{
    if(!value||typeof value!=='object'||!('id' in value)||!('mode' in value)||
      !minecraftSites.some(site=>site.id===value.id)||(value.mode!=='floating'&&value.mode!=='browser'))throw Error('无效网站或打开方式');
    return {id:String(value.id),mode:value.mode};
  },async ({id,mode})=>{
    const site=minecraftSites.find(site=>site.id===id)!;
    if(mode==='browser'){await shell.openExternal(site.url);return;}
    const owner=getWindow();
    if(owner&&!owner.isDestroyed())siteWindows.open(site,owner);
  });
  const daily=new DailyLotService(join(app.getPath('userData'),'daily-lots.json'));
  router.register('toolbox.dailyLot',noPayload,()=>daily.get());
  router.register('toolbox.drawLot',noPayload,()=>daily.draw());
}
export function installWallpaperProtocol() {
  protocol.handle("zhumeng-wallpaper", (request) => {
    const url = new URL(request.url);
    const name = url.pathname.slice(1);
    if (
      url.hostname !== "local" ||
      !/^[0-9a-f-]{36}\.(png|jpe?g|webp|gif)$/i.test(name)
    )
      return new Response("", { status: 403 });
    return net.fetch(
      pathToFileURL(join(app.getPath("userData"), "wallpapers", name)).href,
    );
  });
}
import {projectCredits,mengmiaoArchiveUrl} from '../shared/project-credits';
