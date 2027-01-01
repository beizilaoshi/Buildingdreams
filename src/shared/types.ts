import type { LaunchSettings } from "./launch-settings";
import type { BedrockContentCommands } from './bedrock-content';
import type { MusicCommandMap } from './music';
import type { InstallComponentCommandMap } from './install-components';
import type { LinkCommandMap } from './link';
import type { ExternalAuthCommandMap } from './external-auth';
import type { WallpaperCommandMap } from './wallpaper';
import type { MinecraftCatalog } from "./minecraft-versions";
import type {
  ContentFilter,
  SearchPage,
  ContentVersion,
  LocalMod,
  ModUpdate,
  ModBatchAction, ModBatchItem, ModBatchResult, ModUpdateCheck,
} from "./content";
export type UpdateChannel = 'preview' | 'stable';
export interface UpdateStatus { announcement?: { title:string; body:string }; currentVersion:string; channel:UpdateChannel; state:'idle'|'checking'|'current'|'available'|'error'; latest?:{version:string;releaseUrl:string;downloadUrl?:string;deltaUrl?:string;notes?:string}; checkedAt?:number; error?:string; }
export interface DifferentialUpdateStatus { supported:boolean;state:'idle'|'planning'|'downloading'|'ready'|'error';version?:string;downloadedBytes:number;reusedBytes:number;totalBytes:number;error?:string }
export interface Settings {
  navigationHidden: import('./navigation').NavigationPage[];
  titleText: string;
  titleImage: string;
  titleImageHeight: number;
  downloadSource: 'auto' | 'official' | 'bmclapi';
  downloadConcurrency: number;
  downloadSpeedLimitKib: number;
  checkUpdatesOnStartup: boolean;
  updateChannel: UpdateChannel;
  backgroundAnimation: "off" | "ambient" | "interactive";
  backgroundMotionIntensity: number;
  backgroundMotionSpeed: number;
  backgroundEffect: "auto" | "petals" | "stars" | "none";
  backgroundQuality: "low" | "balanced" | "high";
  backgroundStyle: "image" | "gradient" | "solid";
  backgroundColor: string;
  gradientColor: string;
  gradientAnimation: boolean;
  gradientSpeed: number;
  rainbowText: boolean;
  backgroundOverlay: number;
  backgroundVignette: number;
  wallpaperSaturation: number;
  wallpaperPositionX: number;
  wallpaperPositionY: number;
  wallpaperScale: number;
  glassStyle: "frosted" | "clear" | "solid";
  glassBorderOpacity: number;
  glassShadow: number;
  fontFamily: "system" | "yahei" | "segoe";
  fontScale: number;
  navWidth: number;
  contentWidth: number;
  cardSpacing: number;
  homeTitle: string;
  homeSubtitle: string;
  homeTitleSize: number;
  homeIdleMinutes: number;
  homeTextAlign: "left" | "center";
  showHomeIntro: boolean;
  pageTransition: "slide" | "fade" | "none";
  notificationPosition: "top-right" | "bottom-right";
  startupPage: "home" | "library" | "download";
  startMaximized: boolean;
  closeToTray: boolean;
  notifyTaskCompletion: boolean;
  notifyTaskFailure: boolean;
  appearanceProfiles: AppearanceProfile[];
  launch: LaunchSettings;
  theme: "light" | "dark" | "system";
  wallpaper: string;
  wallpaperFit: "cover" | "contain" | "stretch";
  wallpaperBrightness: number;
  wallpaperBlur: number;
  glassOpacity: number;
  glassBlur: number;
  glassRefraction: number;
  accentColor: string;
  cornerRadius: number;
  density: "compact" | "comfortable";
  navigationLabels: boolean;
  showServerRecommendations: boolean;
  libraryView: "cards" | "list";
  openingTheme: "dream" | "aurora" | "minimal";
  openingSpeed: number;
  openingEnabled: boolean;
  particles: boolean;
  parallax: boolean;
  animationSpeed: number;
  reducedMotion: boolean;
  javaPath: string;
  autoDownloadJava: boolean;
  memoryMb: number;
  javaArgs: string[];
  gameDirectory: string;
  microsoftClientId: string;
  worldBackupRetentionCount: number;
}
export interface AppearanceProfile { id: string; name: string; settings: Partial<Settings>; }
export type LoaderKind = "fabric" | "quilt" | "forge" | "neoforge";
export interface LoaderVersion {
  version: string;
  stable: boolean;
}
export interface JavaRuntime {
  path: string;
  version: string;
  major: number;
  arch: string;
    /** Inferred from a sibling javac executable; unknown distributions stay unspecified. */
    image?: "jre" | "jdk";
}
export type JavaContext =
  | { instanceId: string }
  | { minecraft: string; loader?: { kind: LoaderKind; version: string } }
  | { family: 8 | 16 | 17 | 21 | 25 };
export interface JavaPlan {
  requirement: import("./java-requirements").JavaRequirement;
  detected: JavaRuntime[];
  selected?: JavaRuntime;
  mode: "auto" | "manual";
  autoDownload: boolean;
  reason: string;
  error?: string;
}
export interface LaunchEvent {
  instanceId: string;
  type: "log" | "exit" | "error";
  time: number;
  source?: "stdout" | "stderr";
  text?: string;
  code?: number | null;
  signal?: string | null;
}
export interface LaunchState {
  instanceId: string; phase: "idle" | "preparing" | "running" | "stopping" | "exited" | "failed" | "cancelled";
  gameReady?: boolean; readinessSource?: 'window' | 'graphics-log';
  windowReady?: boolean;
  pid?: number; code?: number | null; signal?: string | null; error?: string; time: number;
}
export interface Instance {
  authentication?: import('./external-auth').ExternalAuthPolicy;
  description?: string;
  category?: string;
  displayType?: 'auto' | 'normal' | 'mod' | 'uncommon' | 'fool' | 'hidden';
  favorite?: boolean;
  /** Managed PNG basename, never an arbitrary URI. */
  icon?: string;
  /** Managed per-instance PNG cover basename, never an arbitrary URI. */
  cover?: string;
  launch?: Partial<LaunchSettings>;
  versionId: string;
  resourceDir: string;
  status: "ready" | "invalid";
  error?: string;
  id: string;
  name: string;
  gameDir: string;
  /** Explicit user data-directory mode; keeps isolation semantics when resource roots change. */
  gameDirMode?: "shared" | "isolated" | "custom";
  minecraft: string;
  loader?: { kind: LoaderKind; version: string };
  memoryMb: number;
  javaArgs: string[];
  javaPath?: string;
  /** Optional per-instance Java major range override (PCL-style compatibility range). */
  javaMinMajor?: number;
  javaMaxMajor?: number;
  /** PCL-style mode that restricts Java discovery to this Minecraft version folder. */
  javaMode?: "auto" | "instance";
}
export interface GameDirectory { id: string; path: string; name: string }
export interface InstanceDeletePlan { token: string; instanceId: string; paths: string[]; expires: number }
export interface InstanceComponents { minecraft: string; components: string[] }
export type InstanceFolder = "root" | "version" | "mods" | "saves" | "resourcepacks" | "screenshots";
export interface InstanceFileEntry { name: string; kind: "file" | "directory"; size: number; modifiedAt: number }
export interface InstanceFolderListing { folder: InstanceFolder; relativePath: string; entries: InstanceFileEntry[]; truncated: boolean; nextOffset?: number }
export interface WorldBackup { id:string; world:string; createdAt:number; bytes:number; files:number; sha256:string }
export interface AccountSummary {
  id: string;
  name: string;
  kind: "local" | "microsoft" | "external";
  providerName?: string;
  status: "ready" | "expired" | "unlicensed";
  uuid: string;
}
export type AccountAppearance =
  | {accountId:string;source:'external';png:string;model:'classic'|'slim'}
  | {accountId:string;source:'custom';png:string;model:'classic'|'slim'}
  | { accountId: string; source: "official"; png: string; capePng?:string; model?: 'slim'|'classic' }
  | {
      accountId: string;
      source: "default";
      reason: "local" | "missing" | "unavailable";
    };
export interface DeviceLogin {
  loginId: string;
  userCode: string;
  verificationUri: string;
  expiresAt: number;
  interval: number;
}
export type LoginFailureCode =
  | "xbox_profile" | "xbox_family" | "xbox_region" | "xbox_terms" | "xbox_age"
  | "access_restricted" | "missing_profile" | "network_error" | "invalid_client"
  | "session_error" | "app_registration" | "unexpected_page" | "rate_limited";
export type MicrosoftClientMatch = "same" | "different" | "unavailable";
export type DevicePoll =
  | { status: "pending"; interval: number }
  | { status: "failed"; code: LoginFailureCode; diagnostic?: string; clientMatch?: MicrosoftClientMatch }
  | { status: "completed"; account: AccountSummary }
  | { status: "expired" | "cancelled" | "declined" | "unlicensed" };
export interface TaskSnapshot {
  id: string;
  label: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  progress: number;
  bytesPerSecond: number;
  transfer?: { bytes: number; total?: number; phase: 'connecting'|'downloading'|'waiting'|'verifying'|'installing' };
  error?: string;
}
export type BedrockChannel = 'release' | 'preview';
export interface BedrockPackage {
  channel: BedrockChannel;
  version: string;
  ready: boolean;
}
export interface BedrockBuild { channel: BedrockChannel | 'beta'; version: string; type: 'gdk' | 'uwp' }
export interface BedrockInstance extends BedrockBuild { isolated: boolean; running: boolean }
/** Extend this map and register a runtime validator when adding a capability. */
  export interface CommandMap extends MusicCommandMap, InstallComponentCommandMap, LinkCommandMap, ExternalAuthCommandMap, WallpaperCommandMap, BedrockContentCommands {
    "bedrock.installed": {payload:undefined;result:BedrockPackage[]};
    "bedrock.store": {payload:BedrockChannel;result:'store'|'web'};
    "bedrock.launch": {payload:BedrockChannel;result:void};
    "bedrock.prepare": {payload:undefined;result:void};
    "bedrock.fixed": {payload:undefined;result:BedrockInstance[]|null};
    "bedrock.catalog": {payload:undefined;result:BedrockBuild[]};
    "bedrock.login": {payload:undefined;result:boolean};
    "bedrock.signedIn": {payload:undefined;result:boolean};
    "bedrock.cached": {payload:undefined;result:BedrockBuild[]};
    "bedrock.download": {payload:BedrockBuild;result:string};
    "bedrock.install": {payload:BedrockBuild;result:string};
    "bedrock.play": {payload:BedrockBuild;result:boolean};
    "instances.authentication":{payload:{id:string;authentication:import('./external-auth').ExternalAuthPolicy};result:Instance};
    "mods.identify":{payload:{id:string;items:{fileName:string;sha1:string}[]};result:{scope:string;results:import('./mod-identification').ModIdentificationResult[]}};
    "homeContent.read":{payload:undefined;result:import('./home-content').HomeContentState};
    "homeContent.preset":{payload:undefined;result:import('./home-content').HomeContentState};
    "homeContent.refresh":{payload:undefined;result:import('./home-content').HomeContentState};
    "homeContent.clear":{payload:undefined;result:import('./home-content').HomeContentState};
    "homeContent.enable":{payload:boolean;result:import('./home-content').HomeContentState};
    "homeContent.remote":{payload:string;result:import('./home-content').HomeContentState};
    "homeContent.import":{payload:undefined;result:import('./home-content').HomeContentState|null};
    "homeContent.openExternal":{payload:string;result:void};
    "accounts.skinRefresh":{payload:string;result:AccountAppearance};
    "accounts.skinPick":{payload:undefined;result:import('./skin').SkinSelection|null};
    "accounts.skinSave":{payload:string;result:boolean};
    "accounts.skinLocal":{payload:{id:string;png:string;model:'classic'|'slim'};result:AccountAppearance};
    "accounts.skinReset":{payload:string;result:void};
    "accounts.skinProfile":{payload:string;result:import('./skin').SkinProfile};
    "accounts.skinUpload":{payload:{id:string;png:string;model:'classic'|'slim'};result:import('./skin').SkinProfile};
    "accounts.skinCape":{payload:{id:string;capeId:string|null};result:import('./skin').SkinProfile};
    "app.copySupportInfo": {payload:undefined;result:void};
    "app.supportEnvironment": {payload:undefined;result:string};
    "app.copySupportReport": {payload:string;result:string};
    "app.openFeedback": {payload:undefined;result:void};
    "diagnostics.collect": {payload:string;result:{id:string;report:import('./diagnostics').DiagnosticReport}};
    "diagnostics.copy": {payload:string;result:boolean};
    "diagnostics.import": {payload:undefined;result:{id:string;report:import('./diagnostics').DiagnosticReport}|null};
    "diagnostics.export": {payload:string;result:string|null};
    "settings.export": {payload:undefined;result:string|null};
    "settings.importPreview": {payload:undefined;result:import('./settings-transfer').SettingsTransferPreview|null};
    "settings.importApply": {payload:string;result:Settings};
  "appearance.export": { payload: undefined; result: string | null };
  "appearance.import": { payload: undefined; result: Partial<Settings> | null };
  "window.tray": { payload: undefined; result: void };
  "window.action": { payload: "minimize" | "maximize" | "close"; result: void };
    "window.ready": { payload: boolean; result: void };
  "dialog.choose": {
    payload:
      "wallpaper" | "java" | "game" | "mod" | "pack" | "supplied" | "export";
    result: string | null;
  };
  "app.openVerification": { payload: string; result: void };
  "updates.status": { payload: undefined; result: UpdateStatus };
  "updates.check": { payload: undefined; result: UpdateStatus };
  "updates.differentialStatus": {payload:undefined;result:DifferentialUpdateStatus};
  "updates.prepare": {payload:undefined;result:DifferentialUpdateStatus};
  "updates.cancel": {payload:undefined;result:void};
  "updates.apply": {payload:undefined;result:void};
  "updates.open": { payload: "release" | "download"; result: void };
  "app.licenses": { payload: undefined; result: string };
  "app.openProject": { payload: string; result: void };
  "app.openSponsor": {payload:undefined;result:void};
  "mcp.status": {payload:undefined;result:import('./mcp').McpStatus};
  "mcp.enable": {payload:boolean;result:import('./mcp').McpStatus};
  "mcp.copy": {payload:'json'|'toml'|'url'|'token';result:void};
  "toolbox.openSite": {payload:{id:string;mode:"floating"|"browser"};result:void};
  "toolbox.dailyLot": {payload:undefined;result:import('./toolbox').DailyLotState};
  "toolbox.drawLot": {payload:undefined;result:import('./toolbox').DailyLotState};
  "accounts.list": { payload: undefined; result: AccountSummary[] };
  "accounts.appearance": { payload: string; result: AccountAppearance };
  "accounts.addLocal": { payload: string; result: AccountSummary };
  "accounts.recoverUnreadableVault": { payload: undefined; result: { backupName: string } };
  "accounts.renameLocal": { payload: { id: string; name: string }; result: AccountSummary };
  "accounts.copyUserCode": { payload: string; result: void };
  "accounts.beginMicrosoftLogin": { payload: undefined; result: DeviceLogin };
  "accounts.copyRegistrationReport": { payload: string; result: void };
  "accounts.pollMicrosoftLogin": { payload: string; result: DevicePoll };
  "accounts.cancelMicrosoftLogin": { payload: string; result: void };
  "accounts.remove": { payload: string; result: void };
  "packs.hashSupplied": { payload: string; result: string };
  "packs.inspect": { payload: string; result: import("./packs").PackPreview };
  "packs.install": {
    payload: {
      file: string;
      name: string;
      options?: import("./packs").PackInstallOptions;
    };
    result: string;
  };
  "packs.installModrinth": {
    payload: {
      versionId: string;
      name: string;
      options?: import("./packs").PackInstallOptions;
    };
    result: string;
  };
  "packs.export": {
    payload: {
      instanceId: string;
      destination: string;
      options?: import("./packs").PackExportOptions;
    };
    result: string;
  };
  "packs.previewExport": {
    payload: string;
    result: import("./packs").PackExportPreview;
  };
  "content.providerStatus": {
    payload: undefined;
    result: {
      configured: boolean;
      session: boolean;
      persisted: boolean;
      encryption: boolean;
    };
  };
  "content.setProviderKey": {
    payload: { provider: "curseforge"; key: string; remember: boolean };
    result: {
      configured: boolean;
      session: boolean;
      persisted: boolean;
      encryption: boolean;
    };
  };
  "content.clearProviderKey": {
    payload: { provider: "curseforge" };
    result: {
      configured: boolean;
      session: boolean;
      persisted: boolean;
      encryption: boolean;
    };
  };
  "packs.installOnline": {
    payload: {
      projectId: string;
      versionId: string;
      filename: string;
      name: string;
    };
    result: string;
  };
  "content.worlds": {
    payload: { instanceId: string };
    result: import("./content").ContentWorld[];
  };
  "content.installResource": {
    payload: import("./content").ResourceInstall;
    result: string;
  };
  "content.search": {
    payload: { query: string; filter: ContentFilter };
    result: SearchPage;
  };
  "content.translate": { payload: string; result: string };
  "content.project": {
    payload: { projectId: string };
    result: import("./content").ContentProject;
  };
  "content.version": { payload: { versionId: string }; result: ContentVersion };
  "content.saveVersion": {
    payload: { projectId: string; versionId: string; filename: string };
    result: string | null;
  };
  "content.openProject": {
    payload: {
      projectId: string;
      link: "website" | "source_url" | "issues_url" | "wiki_url" | "edge";
    };
    result: void;
  };
  "content.openFilePage": {
    payload: { versionId: string; filename: string };
    result: void;
  };
  "content.copyName": { payload: { projectId: string }; result: void };
  "content.versions": {
    payload: { projectId: string; filter: ContentFilter };
    result: ContentVersion[];
  };
  "mods.install": {
    payload: { instanceId: string; versionId: string };
    result: string;
  };
  "mods.update": {
    payload: { instanceId: string; versionId: string };
    result: string;
  };
  "dialog.chooseMods": {payload: undefined; result: {selectionId:string; names:string[]} | null};
  "mods.importMany": {payload:{instanceId:string;selectionId:string};result:ModBatchResult[]};
  "mods.batch": {payload:{instanceId:string;action:Exclude<ModBatchAction,"update">;items:ModBatchItem[]};result:ModBatchResult[]};
  "mods.batchUpdate": {payload:{instanceId:string;items:ModBatchItem[]};result:string};
  "mods.batchResult": {payload:string;result:ModBatchResult[] | null};
  "mods.checkUpdatesDetailed": {payload:string;result:ModUpdateCheck};
  "mods.list": { payload: string; result: LocalMod[] };
  "mods.preview": { payload: string; result: LocalMod[] };
  "mods.display": { payload: string; result: LocalMod[] };
  "mods.checkUpdates": { payload: string; result: ModUpdate[] };
  "mods.import": {
    payload: { instanceId: string; path: string };
    result: void;
  };
  "mods.remove": {
    payload: { instanceId: string; fileName: string };
    result: void;
  };
  "mods.toggle": {
    payload: { instanceId: string; fileName: string; enabled: boolean };
    result: void;
  };
  "mods.updateLock": {payload:{instanceId:string;fileName:string;sha1:string;locked:boolean};result:void};
  "mods.updateLocks": {payload:{instanceId:string;items:ModBatchItem[];locked:boolean};result:void};
  "tasks.list": { payload: undefined; result: TaskSnapshot[] };
  "tasks.cancel": { payload: string; result: void };
  "tasks.retry": { payload: string; result: string };
  "install.catalog": { payload: undefined; result: MinecraftCatalog };
  "install.versions": {
    payload: undefined;
    result: { id: string; url: string; type?: string }[];
  };
  "install.preview": { payload: { name: string; root?: string }; result: { installRoot: string; resourceDir: string; gameDir: string; activeTaskId?: string; existingDirectory?: string; recoverableDirectory?: string } };
  "install.vanilla": {
    payload: {
      name: string;
      version: string;
      root?: string;
      loader?: { kind: LoaderKind; version: string };
    };
    result: string;
  };
  "loaders.versions": {
    payload: { kind: LoaderKind; minecraft: string };
    result: LoaderVersion[];
  };
  "loaders.install": {
    payload: { instanceId: string; kind: LoaderKind; version: string };
    result: string;
  };
    "instances.useVanilla": { payload: string; result: Instance };
  "instances.list": { payload: undefined; result: Instance[] };
  "instances.metadata": {payload:{id:string;metadata:Partial<Pick<Instance,'name'|'description'|'category'|'displayType'|'favorite'>>};result:Instance};
  "instances.mergeFavorites": {payload:string[];result:void};
  "instances.components": {payload:string;result:InstanceComponents};
  "instances.unregister": {payload:string;result:void};
  "instances.duplicate": {payload:{id:string;name:string};result:string};
  "instances.deletePlan": {payload:string;result:InstanceDeletePlan};
  "instances.delete": {payload:{token:string;externalGamesClosed:boolean};result:void};
  "instances.repair": {payload:string;result:string};
  "directories.list": {payload:undefined;result:GameDirectory[]};
  "directories.rename": {payload:{id:string;name:string};result:void};
  "directories.remove": {payload:string;result:void};
  "directories.scan": {payload:string;result:Instance[]};
  "instances.chooseIcon": {payload:string;result:Instance|null};
  "instances.icon": {payload:string;result:string|null};
  "instances.clearIcon": {payload:string;result:Instance};
  "instances.chooseCover": {payload:string;result:Instance|null};
  "instances.cover": {payload:string;result:string|null};
  "instances.clearCover": {payload:string;result:Instance};
  "instances.browseFolder": {payload:{id:string;folder:InstanceFolder;relativePath?:string;offset?:number};result:InstanceFolderListing};
  "instances.openFolder": {payload:{id:string;folder:InstanceFolder};result:void};
  "worlds.list": {payload:string;result:string[]};
  "worlds.items": {payload:string;result:import('./world').CatalogItem[]};
  "worlds.icons": {payload:{id:string;ids:string[]};result:Record<string,string>};
  "worlds.gallery": {payload:string;result:{name:string;version:string;worlds:import('./world').WorldSummary[]}};
  "worlds.detail": {payload:{id:string;world:string;playerId?:string};result:import('./world').WorldDetail};
  "worlds.edit": {payload:import('./world').WorldChange;result:void};
  "worldBackups.list": {payload:{id:string;world:string};result:WorldBackup[]};
  "worldBackups.usage": {payload:string;result:{backups:number;bytes:number}};
  "worldBackups.create": {payload:{id:string;world:string;retentionCount?:number};result:WorldBackup};
  "worldBackups.restore": {payload:{id:string;world:string;backupId:string;retentionCount?:number};result:WorldBackup|null};
  "worldBackups.delete": {payload:{id:string;world:string;backupId:string};result:void};
  "instances.isolation": {payload:{id:string;isolated:boolean};result:Instance};
  "instances.import": { payload: string; result: Instance[] };
  "instances.mapGameDirectory": {
    payload: { id: string; gameDir: string };
    result: Instance;
  };
  "instances.patch": {
    payload: {
      id: string;
      memoryMb: number;
      javaArgs: string[];
      javaPath?: string;
      javaMinMajor?: number;
      javaMaxMajor?: number;
      javaMode?: "auto" | "instance";
    };
    result: Instance;
  };
  "java.plan": { payload: JavaContext; result: JavaPlan };
  "java.ensure": { payload: JavaContext; result: string };
  "java.managed": { payload: undefined; result: JavaRuntime[] };
  "java.detect": { payload: undefined; result: JavaRuntime[] };
  "java.inspect": { payload: string; result: JavaRuntime };
  "launch.start": {
    payload: { instanceId: string; accountId: string };
    result: { pid: number };
  };
  "launch.status": { payload: string; result: LaunchState };
  "launch.stop": { payload: string; result: LaunchState };
  "launch.cancel": { payload: string; result: LaunchState };
  "launch.export": { payload: {instanceId: string; environment: boolean}; result: string | null };
  "instances.launchSettings": { payload: {id: string; launch: Partial<LaunchSettings>}; result: Instance };
  "launch.logs": { payload: string; result: LaunchEvent[] };
  "settings.read": { payload: undefined; result: Settings };
  "settings.patch": { payload: Partial<Settings>; result: Settings };
  "settings.reset": { payload: undefined; result: Settings };
  "app.openDeveloper": { payload: undefined; result: void };
  "app.openCommunity": { payload: undefined; result: void };
  "app.openMinecraftStore": { payload: undefined; result: void };
  "app.copyCommunityGroup": { payload: undefined; result: void };
}
export interface LauncherNotice {
  title: string;
  message: string;
  community: string;
  group: string;
}
export interface LauncherBridge {
  pathForFile: (file: File) => string;
  invoke<K extends keyof CommandMap>(
    command: K,
    payload: CommandMap[K]["payload"],
  ): Promise<CommandMap[K]["result"]>;
  onLaunch(callback: (state: LaunchState) => void): () => void;
  onTask(callback: (task: TaskSnapshot) => void): () => void;
  onMcpPage?(callback:(page:import('./mcp').McpPage)=>void):()=>void;
  onNotice(callback: (notice: LauncherNotice) => void): () => void;
}
declare global {
  interface Window {
    launcher: LauncherBridge;
  }
}
