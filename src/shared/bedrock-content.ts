import type { BedrockBuild } from './types';

export const bedrockKinds = { addons:'附加包', textures:'材质包', scripts:'脚本' } as const;
export type BedrockKind=keyof typeof bedrockKinds;
export interface BedrockSearch {
  kind:BedrockKind; query:string; game:string; page:number;
  sort:'downloads'|'updated'|'popularity';
}
export interface BedrockProject {
  id:number; name:string; author:string; summary:string; kind:BedrockKind;
  downloads:number; latest:string;
}
export interface BedrockFile {
  id:number; name:string; fileName:string; versions:string[]; size:number; downloadable:boolean;
}
export interface BedrockDetails extends BedrockProject {
  files:BedrockFile[]; categories:string[]; description:string;
}
export interface BedrockInstall {
  target:BedrockBuild; projectId:number; fileId:number;
}
export interface BedrockPack {name:string;version:string;kind:string;description:string}
export interface BedrockContentCommands {
  'bedrock.available':{payload:undefined;result:boolean};
  'bedrock.search':{payload:BedrockSearch;result:{items:BedrockProject[];total:number}};
  'bedrock.details':{payload:number;result:BedrockDetails};
  'bedrock.icon':{payload:number;result:string|null};
  'bedrock.project':{payload:number;result:void};
  'bedrock.addon':{payload:BedrockInstall;result:string};
  'bedrock.importPack':{payload:BedrockBuild;result:string|null};
  'bedrock.packs':{payload:BedrockBuild;result:BedrockPack[]};
}
export const bedrockPageSize=12;

// CurseForge uses 1.21.50 for the 1.21.50.x builds, and 26.70 for 1.26.70.x.
export function matchesBedrock(versions:string[],version:string) {
  const parts=version.split('.').map(Number);
  return versions.some(raw=>{
    if (!/^\d+(\.\d+){1,3}$/.test(raw)) return false;
    const v=raw.split('.').map(Number);
    const target=parts[0]===1 && parts[1]>=26 && v[0]>=26 ? parts.slice(1) : parts;
    return v.every((n,i)=>target[i]===n);
  });
}
