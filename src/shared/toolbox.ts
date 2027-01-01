export const sponsorUrl='https://afdian.com/a/beilaishi?utm_source=copylink&utm_medium=link';
export const minecraftSites=[
  {id:'chumeng',name:'初梦论坛',description:'筑梦世界玩家交流与分享',url:'https://bbs.gongzhushe.cn/',logo:'chumeng.png',category:'玩家社区'},
  {id:'minebbs',name:'MineBBS',description:'我的世界玩家论坛、插件资源与开服教程',url:'https://www.minebbs.com/',logo:'minebbs.png',category:'玩家社区'},
  {id:'mcmod',name:'MC 百科',description:'中文模组资料、物品合成与教程',url:'https://www.mcmod.cn/',logo:'mcmod.ico',category:'资料百科'},
  {id:'wiki',name:'Minecraft Wiki',description:'原版机制、方块与生物资料',url:'https://zh.minecraft.wiki/',logo:'wiki.png',category:'资料百科'},
  {id:'modrinth',name:'Modrinth',description:'模组、整合包、资源包与光影',url:'https://modrinth.com/',logo:'modrinth.png',category:'模组资源'},
  {id:'curseforge',name:'CurseForge',description:'浏览模组、整合包和社区资源',url:'https://www.curseforge.com/minecraft',logo:'curseforge.ico',category:'模组资源'},
  {id:'namemc',name:'NameMC',description:'搜索玩家、皮肤和披风',url:'https://namemc.com/',logo:'namemc.ico',category:'角色皮肤'},
  {id:'littleskin',name:'LittleSkin',description:'皮肤分享、角色管理与外置认证',url:'https://littleskin.cn/',logo:'littleskin.png',category:'角色皮肤'},
  {id:'planetminecraft',name:'Planet Minecraft',description:'建筑地图、材质、皮肤和创作社区',url:'https://www.planetminecraft.com/',logo:'planetminecraft.png',category:'建筑地图'},
  {id:'mcg',name:'文字渐变色',description:'生成 Minecraft 渐变文本与颜色代码',url:'https://mcg.tuanzi.ink/',logo:'mcg.png',category:'实用工具'},
  {id:'chunkbase',name:'Chunk Base',description:'种子地图、生物群系与结构查询',url:'https://www.chunkbase.com/',logo:'chunkbase.png',category:'实用工具'},
  {id:'misode',name:'Misode',description:'数据包、配方和世界生成配置工具',url:'https://misode.github.io/',logo:'misode.png',category:'实用工具'},
  {id:'minecraft',name:'Minecraft 官网',description:'官方新闻、游戏介绍与购买入口',url:'https://www.minecraft.net/',logo:'minecraft.png',category:'官方资讯'},
] as const;
export const dailyLots=[
  {title:'星河入梦',verse:'星光不问赶路人，方块自成万里城。',suggestion:'今天试着完成一处惦记很久的小建筑。'},
  {title:'山海可期',verse:'越过眼前一座山，便有新的风景。',suggestion:'带上火把和食物，探索一个没去过的方向。'},
  {title:'灯火为伴',verse:'一盏灯，一间屋，也能成为远行的归处。',suggestion:'为基地添一点照明，让每次归来都更安心。'},
  {title:'慢筑成诗',verse:'不必一日筑高楼，今日一砖也算数。',suggestion:'把大目标拆小，先完成最轻松的那一步。'},
  {title:'好景相逢',verse:'沿途总有花开，同行便是好景。',suggestion:'邀请一位朋友，一起看看彼此的世界。'},
  {title:'灵感来信',verse:'留一扇窗给风，也留一块地给想象。',suggestion:'尝试一组没用过的建筑配色。'},
  {title:'满载而归',verse:'珍贵的不只有钻石，还有出发的勇气。',suggestion:'整理背包，把今天的小收获好好收藏。'},
  {title:'云开见月',verse:'偶尔停一停，月亮也会赶上你的脚步。',suggestion:'放慢节奏，在游戏里找一个安静的角落。'},
  {title:'新芽破土',verse:'小小种子埋进土，来日便是一片春。',suggestion:'种一片花田，或修一座小农场。'},
  {title:'巧手成章',verse:'心有所想，手有所造，平凡亦能闪光。',suggestion:'试着学一个新技巧，不必追求一次完美。'},
  {title:'旧梦焕新',verse:'旧路也有新风景，回望亦是再出发。',suggestion:'打开一个旧存档，看看当年的自己留下了什么。'},
  {title:'平安小憩',verse:'风吹过草方块，今天也值得温柔以待。',suggestion:'先备份存档，再安心享受自己的世界。'},
] as const;
export interface DailyLotState {date:string;lot:null|{index:number;title:string;verse:string;suggestion:string}}
