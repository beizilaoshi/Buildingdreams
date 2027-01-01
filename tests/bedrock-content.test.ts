import { describe, it, expect, vi } from 'vitest';
import { BedrockContent, bedrockInstall, bedrockSearch } from '../src/main/services/bedrock-content';
import { matchesBedrock } from '../src/shared/bedrock-content';
import { TaskService } from '../src/main/services/tasks';
import { instanceName } from '../src/main/services/bedrock-versions';

const target={version:'1.21.50.7',channel:'release',type:'uwp'} as const;
const query={kind:'addons',page:1,sort:'downloads',query:'连锁挖矿',game:'1.21.50'} as const;
const project={id:12,name:'Example',classId:4984,class:'Addons',authors:['A'],url:'https://www.curseforge.com/minecraft-bedrock/addons/example'};
const install={target,projectId:12,fileId:25};
function setup() {
  const tasks=new TaskService();
  const instances=[{...target,running:false,isolated:true}];
  const run=vi.fn(async (args:string[])=>{
    switch(args[1]) {
      case 'search':return {items:[project,{...project,id:21,classId:6}],totalCount:2};
      case 'show':return {...project,website:project.url,files:[
        {id:25,gameVersions:['1.21.50'],fileName:'Example.mcaddon',downloadable:true},
        {id:26,gameVersions:['1.21.51'],fileName:'Example.mcpack',downloadable:false},
        {id:27,gameVersions:['1.21.51'],fileName:'Example.exe',downloadable:true},
      ]};
      case 'install':return {...install,instance:instanceName(target),status:'installed'};
      case 'list':return [{name:'Example',kind:'behavior',version:'2.0',path:'private path'}];
    }
    throw Error('Unexpected command');
  });
  return {svc:new BedrockContent(run,{installed:async()=>instances},tasks),tasks,run,instances};
}

describe('Bedrock content',()=>{
  it('normalizes builds without matching a different minor or patch',()=>{
    expect(matchesBedrock(['1.21.50'],target.version)).toBe(true);
    expect(matchesBedrock(['1.21.5','1.21.50.8'],target.version)).toBe(false);
    expect(matchesBedrock(['26.70'],'1.26.70.03')).toBe(true);
    expect(matchesBedrock(['26.0.02'],'1.26.0.2')).toBe(true);
    expect(matchesBedrock([],'1.26.0.2')).toBe(false);
  });
  it('rejects injected flags, unsupported categories, arbitrary IDs and non-Bedrock targets',()=>{
    for(const v of [{query:' --file'},{query:'a\nb'},{sort:'--json'},{game:'-i'},{kind:'mod'},{page:0}]) {
      expect(()=>bedrockSearch({...query,...v})).toThrow();
    }
    for(const v of [{fileId:'25'},{projectId:-2},{target:'java'},{target:{...target,version:'latest'}}]) {
      expect(()=>bedrockInstall({...install,...v})).toThrow();
    }
  });
  it('uses only Bedrock classes and caches a successful page',async()=>{
    const {svc,run}=setup();
    const first=await svc.search(query);
    expect(first.items.map(x=>x.id)).toEqual([12]);
    expect(await svc.search(query)).toEqual(first);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toContain('vein miner');
    expect(run.mock.calls[0][0]).toContain('4984');
    expect(await svc.projectUrl(12)).toBe(project.url);
    expect(()=>svc.icon(-1)).toThrow();
  });
  it('pins the selected file and instance and does not silently overwrite packs',async()=>{
    const {svc,run,tasks}=setup();
    await expect(svc.install({...install,target:{...target,version:'1.21.51.1'}})).rejects.toThrow('适配');
    for (const fileId of [26,27,99])await expect(svc.install({...install,fileId})).rejects.toThrow();
    const id=await svc.install(install);await tasks.wait(id);
    expect(run.mock.calls.find(([args])=>args[1]==='install')?.[0]).toEqual(['curseforge','install','12','--file','25','-i',instanceName(target)]);
    expect(await svc.packs(target)).toEqual([{name:'Example',version:'2.0',kind:'behavior',description:''}]);
  });
  it('rechecks isolation, running state and existence inside the task',async()=>{
    const {svc,run,tasks,instances}=setup();
    instances[0].isolated=false;
    await expect(tasks.wait(await svc.install(install))).rejects.toThrow('隔离');
    instances[0].running=true;
    await expect(tasks.wait(await svc.install(install))).rejects.toThrow('关闭');
    instances.pop();
    await expect(tasks.wait(await svc.install(install))).rejects.toThrow('未找到');
    expect(run.mock.calls.filter(([args])=>args[1]==='install')).toHaveLength(0);
    expect(()=>svc.importFile(target,'example.jar')).toThrow();
  });
});
