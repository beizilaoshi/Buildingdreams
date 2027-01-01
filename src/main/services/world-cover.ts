import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstat,mkdir,readFile,readdir,writeFile,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {safeDestination} from './network';
import {canonicalRoot} from './instance-maintenance';
import type {LaunchService} from './launch';
import type {LaunchEvent} from '../../shared/types';
import type {InstanceService} from './instances';

// Capture only the owned Java client area. Never fall back to a desktop capture.
// Keep just the last nonblank sample in memory until the world closes.
export const previewScript=String.raw`$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class WorldPreview {
 [StructLayout(LayoutKind.Sequential)] public struct Rect { public int L,T,R,B; }
 [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h,out Rect r);
 [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
}
'@
$p=Get-Process -Id ([int][Console]::ReadLine())
if ($p.ProcessName -notin @('java','javaw')) {exit}
$handle=$p.Handle
while ([Console]::ReadLine() -eq 'frame') {
 $p.Refresh()
 if($p.HasExited){break}
 $h=$p.MainWindowHandle
 [uint32]$owner=0
 $r=New-Object WorldPreview+Rect
 [void][WorldPreview]::GetWindowThreadProcessId($h,[ref]$owner)
 if($owner -ne $p.Id -or [WorldPreview]::IsIconic($h) -or ![WorldPreview]::GetClientRect($h,[ref]$r) -or $r.R -lt 200 -or $r.B -lt 120 -or $r.R*$r.B -gt 16777216){[Console]::WriteLine('-');continue}
 $image=New-Object Drawing.Bitmap($r.R,$r.B)
 $g=[Drawing.Graphics]::FromImage($image)
 $dc=$g.GetHdc()
 $ok=[WorldPreview]::PrintWindow($h,$dc,3)
 $g.ReleaseHdc($dc)
 $g.Dispose()
 $small=New-Object Drawing.Bitmap($image,640,([Math]::Min(960,[int](640*$r.B/$r.R))))
 $image.Dispose()
 $colors=@{}
 for($x=20;$x -lt 640;$x+=56){for($y=10;$y -lt $small.Height;$y+=43){$colors[$small.GetPixel($x,$y).ToArgb()]=1}}
 if($ok -and $colors.Count -ge 10){
  $ms=New-Object IO.MemoryStream
  $small.Save($ms,[Drawing.Imaging.ImageFormat]::Jpeg)
  [Console]::WriteLine([Convert]::ToBase64String($ms.ToArray()))
  $ms.Dispose()
 }else{[Console]::WriteLine('-')}
 $small.Dispose()
}`;
function key(path:string){return createHash('sha256').update(path.toLowerCase()).digest('hex')+'.jpg';}
export async function previewFor(root:string,path:string,last:number){
  try{
    const file=await safeDestination(root,key(path)),s=await lstat(file);
    if(!s.isFile()||s.size>512*1024||s.mtimeMs+120000<last)return;
    return 'data:image/jpeg;base64,'+(await readFile(file)).toString('base64');
  }catch{return;}
}
async function recentSession(game:string,time:number){
  const root=await safeDestination(await canonicalRoot(game),'saves');
  const matches:string[]=[];
  for(const name of await readdir(root,{withFileTypes:true})){
    if(!name.isDirectory()||name.isSymbolicLink())continue;
    const path=await safeDestination(root,name.name);
    const info=await lstat(await safeDestination(path,'session.lock')).catch(()=>undefined);
    if(info?.isFile()&&Math.abs(info.mtimeMs-time)<30000)matches.push(path);
  }
  return matches.length===1?matches[0]:undefined;
}
export function watchWorlds(launch:LaunchService,instances:InstanceService,root:string){
  const sessions=new Map<string,()=>void>();
  function onEvent(event:LaunchEvent){
    const {instanceId:id,text=''}=event;
    if(event.type==='exit'||/\[Server thread\/INFO\].*Stopping server|\[Render thread\/INFO\].*Stopping!/.test(text)){
      sessions.get(id)?.();return;
    }
    if(event.type!=='log'||!event.source||!/\[Server thread\/INFO\].*Starting integrated minecraft server/i.test(text))return;
    const pid=launch.status(id).pid;
    if(!pid||process.platform!=='win32')return;
    sessions.get(id)?.();
    let stop=()=>{sessions.delete(id);};
    const close=()=>stop();
    sessions.set(id,close);
    void instances.get(id).then(item=>recentSession(item.gameDir,event.time)).then(path=>{
      if(!path||sessions.get(id)!==close||launch.status(id).pid!==pid)return;
      const worker=spawn('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(previewScript,'utf16le').toString('base64')],{windowsHide:true,stdio:['pipe','pipe','ignore']});
      let frame:Buffer|undefined,waiting=false,buffer='';
      const tick=()=>{if(!waiting&&worker.stdin.writable){waiting=true;worker.stdin.write('frame\n');}};
      const timer=setInterval(tick,12000);
      const first=setTimeout(tick,5000);
      worker.stdin.on('error',()=>{});
      worker.stdin.write(pid+'\n');
      worker.stdout.on('data',chunk=>{
        buffer+=String(chunk);
        if(buffer.length>750000){worker.kill();return;}
        if(buffer.includes('\n')){
          const data=Buffer.from(buffer.trim(),'base64');
          if(data.length>100&&data[0]===255&&data[1]===216)frame=data;
          buffer='';waiting=false;
        }
      });
      stop=()=>{
        if(sessions.get(id)!==close)return;
        sessions.delete(id);clearInterval(timer);clearTimeout(first);worker.kill();
        const jpeg=frame;
        if(jpeg)void (async()=>{
          await mkdir(root,{recursive:true});
          const target=await safeDestination(root,key(path)),tmp=target+'.'+pid+'.tmp';
          try{await writeFile(tmp,jpeg,{flag:'wx'});await rename(tmp,target);}
          finally{await rm(tmp,{force:true});}
        })().catch(()=>{});
      };
      worker.once('error',close);worker.once('close',close);
    }).catch(close);
  }
  launch.events.on('event',onEvent);
  return ()=>{launch.events.off('event',onEvent);for(const close of sessions.values())close();};
}
