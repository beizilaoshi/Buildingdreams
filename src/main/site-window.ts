import {BrowserWindow,WebContentsView,screen,session} from 'electron';
import {join} from 'node:path';
import type {minecraftSites} from '../shared/toolbox';

type Site=typeof minecraftSites[number];
function safeUrl(raw:string){
  try{
    const url=new URL(raw);
    return url.protocol==='https:'&&!url.username&&!url.password?url:null;
  }catch{return null;}
}
export class SiteWindows{
  private windows=new Map<string,BrowserWindow>();
  private size={width:860,height:620};
  open(site:Site,owner:BrowserWindow){
    const active=this.windows.get(site.id);
    if(active&&!active.isDestroyed()){
      if(active.isMinimized())active.restore();
      active.show();active.focus();return;
    }
    const area=screen.getDisplayMatching(owner.getBounds()).workArea;
    const width=Math.min(this.size.width,area.width),height=Math.min(this.size.height,area.height);
    const isolated=session.fromPartition('toolbox-'+site.id);
    isolated.setPermissionRequestHandler((_contents,_permission,respond)=>respond(false));
    isolated.setPermissionCheckHandler(()=>false);
    const win=new BrowserWindow({
      x:Math.round(area.x+(area.width-width)/2),y:Math.round(area.y+(area.height-height)/2),
      width,height,minWidth:360,minHeight:280,resizable:true,thickFrame:true,alwaysOnTop:true,
      frame:false,show:false,roundedCorners:true,title:site.name,icon:join(__dirname,'../renderer/assets/logos/zhumeng-taskbar.png'),
      webPreferences:{preload:join(__dirname,'site-frame-preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}
    });
    win.removeMenu();
    this.windows.set(site.id,win);
    const dispose=()=>{if(!win.isDestroyed())win.destroy();};
    owner.once('closed',dispose);
    win.once('closed',()=>{owner.off('closed',dispose);this.windows.delete(site.id);});
    win.on('resized',()=>{
      if(!win.isMaximized()&&!win.isFullScreen()){
        const [width,height]=win.getSize();this.size={width,height};
      }
    });
    // Only the local frame has a preload. Network content lives in its own sandbox.
    const view=new WebContentsView({webPreferences:{
      session:isolated,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,webviewTag:false
    }});
    const contents=view.webContents,frame=win.webContents;
    win.contentView.addChildView(view);
    view.setVisible(false);
    view.setBorderRadius(10);
    const layout=()=>{
      const [w,h]=win.getContentSize();
      view.setBounds({x:6,y:55,width:Math.max(1,w-12),height:Math.max(1,h-61)});
    };
    layout();win.on('resize',layout);
    win.once('closed',()=>{if(!contents.isDestroyed())contents.close();});
    let theme={},ready=false,failed=false;
    function sync(){
      if(!ready||win.isDestroyed()||contents.isDestroyed())return;
      const host=safeUrl(contents.getURL())?.host||new URL(site.url).host;
      frame.send('site-state',{site,theme,host,failed,back:contents.navigationHistory.canGoBack(),
        pinned:win.isAlwaysOnTop(),maximized:win.isMaximized()});
    }
    frame.setWindowOpenHandler(()=>({action:'deny'}));
    frame.on('will-navigate',event=>event.preventDefault());
    frame.ipc.on('site-control',(event,action)=>{
      if(event.senderFrame!==frame.mainFrame||contents.isDestroyed())return;
      switch(action){
        case 'back':if(contents.navigationHistory.canGoBack())contents.navigationHistory.goBack();break;
        case 'reload':if(failed)load(site.url);else contents.reload();break;
        case 'pin':win.setAlwaysOnTop(!win.isAlwaysOnTop());sync();break;
        case 'min':win.minimize();break;
        case 'max':if(win.isMaximized())win.unmaximize();else win.maximize();break;
        case 'close':win.close();break;
      }
    });
    win.on('maximize',sync);win.on('unmaximize',sync);
    contents.on('did-navigate',sync);
    contents.on('did-finish-load',()=>{
      if(win.isDestroyed()||!safeUrl(contents.getURL()))return;
      failed=false;view.setVisible(true);sync();
    });
    contents.on('did-fail-load',(_,code,_message,_url,main)=>{
      if(main&&code!==-3&&!win.isDestroyed()){failed=true;view.setVisible(false);sync();}
    });
    contents.on('will-navigate',(event,url)=>{if(!safeUrl(url))event.preventDefault();});
    contents.on('will-redirect',(event,url)=>{if(!safeUrl(url))event.preventDefault();});
    const load=(url:string)=>{
      failed=false;sync();
      void contents.loadURL(url).catch(error=>{
        if(win.isDestroyed()||error.code==='ERR_ABORTED')return;
        failed=true;view.setVisible(false);sync();
      });
    };
    contents.setWindowOpenHandler(({url})=>{
      if(safeUrl(url))setImmediate(()=>{if(!win.isDestroyed())load(url);});
      return {action:'deny'};
    });
    contents.on('before-input-event',(event,input)=>{
      if(input.type!=='keyDown')return;
      if(input.alt&&input.key==='ArrowLeft'&&contents.navigationHistory.canGoBack()){
        event.preventDefault();contents.navigationHistory.goBack();
      }
      if(input.key==='F5'){event.preventDefault();if(failed)load(site.url);else contents.reload();}
    });
    void owner.webContents.executeJavaScript(
      "Object.fromEntries(['surface','accent','line','ink'].map(k=>[k,getComputedStyle(document.documentElement).getPropertyValue('--'+k)]))"
    ).then(value=>{theme=value;sync();}).catch(()=>{});
    frame.on('did-finish-load',()=>{ready=true;sync();win.show();});
    void win.loadFile(join(__dirname,'../renderer/site-frame.html')).catch(dispose);
    load(site.url);
  }
}
