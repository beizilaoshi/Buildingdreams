import { access } from 'node:fs/promises';
import { join } from 'node:path';
export function edgeReadingUrl(value:string):string {
 const url=new URL(value);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('只允许打开 HTTPS 项目页面');
 return 'microsoft-edge:'+url.href;
}
export async function openEdgeReading(url:string){
 if(process.platform!=='win32')throw Error('Edge 阅读入口目前仅支持 Windows');
 const target=edgeReadingUrl(url);
 const roots=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter((s):s is string=>!!s);
 let found=false;for(const root of roots)try{await access(join(root,'Microsoft','Edge','Application','msedge.exe'));found=true;break}catch{}
 if(!found)throw Error('未检测到 Microsoft Edge，请安装 Edge 或使用项目原页入口');
 const {shell}=await import('electron');await shell.openExternal(target);
}
