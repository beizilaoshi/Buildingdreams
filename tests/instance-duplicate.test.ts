import {afterEach,expect,it} from 'vitest';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {InstanceService} from '../src/main/services/instances';
import {CommandRouter} from '../src/main/ipc';
import {registerGameCommands} from '../src/main/game-router';

const roots:string[]=[];
afterEach(async()=>{for(const root of roots.splice(0))await rm(root,{recursive:true,force:true});});

it('duplicates instance data to an isolated directory and keeps the shared game version',async()=>{
 const root=await mkdtemp(join(tmpdir(),'zhumeng-duplicate-'));roots.push(root);
 const resourceDir=join(root,'minecraft'),gameDir=join(root,'original-game'),registry=join(root,'instances.json');
 await mkdir(join(gameDir,'saves','World'),{recursive:true});await mkdir(join(gameDir,'mods'),{recursive:true});
 await writeFile(join(gameDir,'saves','World','level.dat'),'world data');await writeFile(join(gameDir,'mods','test.jar'),'mod data');
 const saved=new InstanceService(registry);
 await saved.register({id:'source',name:'Source',resourceDir,gameDir,gameDirMode:'custom',minecraft:'1.21',versionId:'1.21',memoryMb:2048,javaArgs:[],status:'ready'});
 const router=new CommandRouter(),services=registerGameCommands(router,registry,undefined,undefined,join(root,'resume.json'));
 const task=await router.invoke('instances.duplicate',{id:'source',name:'Source Copy'}) as string;
 await services.tasks.wait(task);
 const copies=await services.instances.list(),copy=copies.find(item=>item.id!=='source')!;
 expect(copy.name).toBe('Source Copy');expect(copy.versionId).toBe('1.21');expect(copy.resourceDir).toBe(resourceDir);expect(copy.gameDir).not.toBe(gameDir);
 expect(await readFile(join(copy.gameDir,'saves','World','level.dat'),'utf8')).toBe('world data');
 expect(await readFile(join(copy.gameDir,'mods','test.jar'),'utf8')).toBe('mod data');
 expect(await readFile(join(gameDir,'saves','World','level.dat'),'utf8')).toBe('world data');
});
