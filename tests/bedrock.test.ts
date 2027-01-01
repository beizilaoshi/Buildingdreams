import { it, expect, vi } from 'vitest';
import { BedrockService, channel, openStore, windowsScript } from '../src/main/services/bedrock';
import { buildId, FixedVersions, readInstances, instanceName } from '../src/main/services/bedrock-versions';
import { TaskService } from '../src/main/services/tasks';
import { mkdtempSync, openSync, writeSync, closeSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const item={channel:'release',version:'1.26.71.01',type:'gdk'} as const;
it('tracks an open partial file during resume even when the installer index is stale',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'zm-bedrock-'));
  const path=join(dir,'game.msixvc.partial.tmp');
  const fd=openSync(path,'w');
  writeSync(fd,Buffer.alloc(500));
  let finish!:()=>void;
  const download=new Promise<void>(resolve=>{finish=resolve;});
  let complete=false;
  const tasks=new TaskService();
  const versions=new FixedVersions(async args=>{
    if(args[1]==='search')return [{...item,urls:['https://assets1.xboxlive.cn/download.msixvc']}];
    if(args[1]==='download'){await download;complete=true;return {};}
    return [{...item,path,size:500,state:complete?'complete':'downloading'}];
  },tasks);
  vi.useFakeTimers();
  vi.stubGlobal('fetch',async()=>new Response(null,{headers:{'content-length':'1000'}}));
  try {
    await versions.list();
    const id=versions.download(item);
    await vi.advanceTimersByTimeAsync(10);
    await vi.waitFor(()=>expect(tasks.list()[0].transfer?.bytes).toBe(500));
    expect(tasks.list()[0].bytesPerSecond).toBe(0);
    writeSync(fd,Buffer.alloc(200));
    await vi.advanceTimersByTimeAsync(460);
    await vi.waitFor(()=>expect(tasks.list()[0].progress).toBe(.7));
    expect(tasks.list()[0].bytesPerSecond).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(11000);
    await vi.waitFor(()=>expect(tasks.list()[0].transfer?.phase).toBe('waiting'));
    finish();
    await tasks.wait(id);
    expect(tasks.list()[0].progress).toBe(1);
  } finally {
    finish();vi.useRealTimers();vi.unstubAllGlobals();
    closeSync(fd);unlinkSync(path);rmdirSync(dir);
  }
});
const entry={name:instanceName(item),gameVersion:item.version,type:'gdk',channel:'release',isolated:true};
it('allows download before sign-in, checks complete cache entries and avoids duplicate work',async()=>{
  const tasks=new TaskService();
  let complete=false;
  const run=vi.fn(async(args:string[])=>{
    if(args[0]==='account')return {signedIn:false};
    if(args[1]==='search')return [item];
    if(args[1]==='list')return [{...item,path:'private',state:complete?'complete':'partial'},{...item,version:'invalid',state:'complete'}];
    return {};
  });
  const versions=new FixedVersions(run,tasks);
  expect(await versions.signedIn()).toBe(false);
  expect(await versions.login()).toBe(false);
  expect(()=>versions.download(item)).toThrow('列表');
  await versions.list();
  const first=versions.download(item);
  expect(()=>versions.download(item)).toThrow('正在下载');
  expect(()=>versions.install(item)).toThrow();
  await expect(tasks.wait(first)).rejects.toThrow('未下载完整');
  complete=true;
  await tasks.wait(versions.download(item));
  expect(await versions.cached()).toEqual([item]);
  expect(run).toHaveBeenCalledWith(['installer','download',item.version,'--channel','release','--type','gdk'],expect.anything());
  expect(run.mock.calls.some(([args])=>args[0]==='install')).toBe(false);
});
it('keeps launch, store and file arguments within the fixed Bedrock channels',async()=>{
  for(const value of ['release; calc.exe',null,'Java',{},'constructor','__proto__']) expect(()=>channel(value)).toThrow();
  expect(()=>windowsScript('bad' as any)).toThrow();
  expect(windowsScript('preview')).toContain("$target='Microsoft.MinecraftWindowsBeta'");
  expect(windowsScript('release')).toContain("$target='Microsoft.MinecraftUWP'");
  for (const version of ['latest','1.21','../demo','1.21.1.0 --force']) expect(()=>buildId({...item,version})).toThrow();
  expect(()=>buildId({...item,url:'https://invalid.example'})).toThrow();
  expect(()=>buildId({...item,channel:'beta'})).toThrow();
  const open=vi.fn().mockResolvedValue(undefined);
  expect(await openStore('release',open)).toBe('store');
  expect(open).toHaveBeenCalledWith('ms-windows-store://pdp/?ProductId=9NBLGGH2JHXJ&mode=mini');
  open.mockRejectedValueOnce(Error('no store'));
  expect(await openStore('preview',open)).toBe('web');
  expect(open).toHaveBeenLastCalledWith('https://apps.microsoft.com/detail/9P5X4QVLC2XR');
});

it('coalesces scans, rechecks the requested channel and rejects unavailable launch targets',async()=>{
  const query=vi.fn().mockResolvedValue([{channel:'release',version:'1.26.7101.0',ready:true}]);
  const service=new BedrockService(query);
  await Promise.all([service.installed(),service.installed()]);
  expect(query).toHaveBeenCalledTimes(1);
  const first=service.launch('release');
  await expect(service.launch('release')).rejects.toThrow('正在启动');
  await first;
  await expect(service.launch('preview')).rejects.toThrow('未找到');
  query.mockResolvedValueOnce([{channel:'release',version:'1.26.7101.0',ready:false}]);
  await expect(service.launch('release')).rejects.toThrow('未找到');
});

it('pins full versions and rejects altered local metadata',()=>{
  expect(readInstances([entry,{...entry,name:'other'},{...entry,gameVersion:'1.26.71.02'}])).toEqual([{...item,isolated:true,running:false}]);
  expect(readInstances([{...entry,gameVersion:'1.26.71.1'}])).toHaveLength(1);
});
it('installs exactly the catalog build and never starts a different one',async()=>{
  const tasks=new TaskService();
  let installed=false;
  const run=vi.fn(async(args:string[])=>{
    if(args[0]==='installer') return [item,{...item,version:'latest'}];
    if(args[0]==='instance') return installed?[entry]:[];
    if(args[0]==='install') installed=true;
    return {};
  });
  const fixed=new FixedVersions(run,tasks);
  expect(await fixed.list()).toEqual([item]);
  expect(()=>fixed.install({...item,version:'1.21.50.01'})).toThrow();
  const id=fixed.install(item);
  expect(()=>fixed.install(item)).toThrow('正在安装');
  await tasks.wait(id);
  expect(run).toHaveBeenCalledWith(['install','1.26.71.01','--channel','release','--type','gdk','--name',entry.name],expect.anything());
  await expect(tasks.wait(fixed.install(item))).rejects.toThrow('已安装');
  expect(await fixed.play(item,async()=>false)).toBe(false);
  expect(run.mock.calls.filter(([args])=>args[0]==='play')).toHaveLength(0);
  expect(await fixed.play(item,async()=>true)).toBe(true);
  expect(run).toHaveBeenCalledWith(['play',entry.name]);
  await expect(fixed.play(item,async()=>{installed=false;return true;})).rejects.toThrow('实例状态');
  await expect(fixed.play(item,async()=>true)).rejects.toThrow('不匹配');
  expect(run.mock.calls.filter(([args])=>args[0]==='play')).toHaveLength(1);
});
