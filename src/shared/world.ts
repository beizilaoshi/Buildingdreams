export const worldFields = {
  GameType:['默认模式',0,3], Difficulty:['难度',0,3], allowCommands:['允许作弊',0,1],
  hardcore:['极限模式',0,1], DifficultyLocked:['锁定难度',0,1],
  DayTime:['世界时间（刻）',0,Number.MAX_SAFE_INTEGER],
  raining:['下雨',0,1], thundering:['雷暴',0,1],
  playerGameType:['玩家模式',0,3], Health:['生命值',1,20], foodLevel:['饥饿值',0,20], XpLevel:['经验等级',0,21863],
  keepInventory:['死亡不掉落',0,1], doMobSpawning:['生成生物',0,1], mobGriefing:['生物破坏',0,1],
  doDaylightCycle:['昼夜更替',0,1], doWeatherCycle:['天气变化',0,1], doFireTick:['火焰蔓延',0,1],
} as const;
export type FieldKey=keyof typeof worldFields;
export type WorldValues=Partial<Record<FieldKey,number>>;
export type CatalogItem={id:string;name:string;english?:string;source:string};
export type WorldSlot={box:'Inventory'|'EnderItems';slot:number;id:string;count:number;origin?:number;fresh?:boolean};
export interface WorldSummary {world:string;name:string;icon?:string;cover?:string;last:number;version?:string;error?:string}
export type WorldPlayer={uuid:string;name?:string;host:boolean};
export interface WorldDetail {
  players:WorldPlayer[];
  revision:string;name:string;values:WorldValues;seed?:string;position?:string;
  slots:WorldSlot[];boxes:WorldSlot['box'][];modern:boolean;
}
export interface WorldChange {
  playerId?:string;
  id:string;world:string;revision:string;name?:string;values:WorldValues;slots:WorldSlot[];
}
