import { MicrosoftAuthError, authFailure, compareMicrosoftClient, deviceVerificationUri } from "./microsoft-auth";
import { createHash, randomUUID } from "node:crypto";
import { readFile, writeFile, rename, mkdir } from "node:fs/promises";
import { dirname, basename, join } from "node:path";
import { AppearanceService, activeTexture, textureUrl } from "./appearance";
import type {
  AccountSummary,
  DeviceLogin,
  DevicePoll,
} from "../../shared/types";
export interface TokenProtector {
  isEncryptionAvailable(): boolean;
  encryptString(value: string): Buffer;
  decryptString(value: Buffer): string;
}
import { skinData, skinUri } from './skin';
import type { SkinSelection, SkinProfile } from '../../shared/skin';
interface StoredAccount {
  customSkin?: SkinSelection;
  summary: AccountSummary;
  provider?: "pcl";
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  clientId?: string;
  texture?: string | null;
  cape?: string | null;
  model?: 'slim'|'classic';
}
function outfit(profile: any) {
  const skin = profile.skins?.find?.((s:any)=>s?.state==='ACTIVE');
  const cape = profile.capes?.find?.((c:any)=>c?.state==='ACTIVE');
  return {texture:activeTexture(profile),cape:textureUrl(cape?.url),model:skin?.variant==='SLIM'?'slim' as const:'classic' as const};
}
interface Pending {
  controller: AbortController;
  public: DeviceLogin;
  code: string;
  clientId: string;
  nextPoll: number;
  state?: DevicePoll;
  busy?: boolean;
  committing?: boolean;
  terminalAt?: number;
}
const authority = "https://login.microsoftonline.com/consumers/oauth2/v2.0/";
const scope = "XboxLive.signin offline_access";
export const clientIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function required(value: unknown): string {
  if (typeof value !== "string" || !value) throw new Error("身份响应无效");
  return value;
}
function duration(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
    throw new Error("身份响应无效");
  return value * 1000;
}
export class AccountService {
  private accounts: StoredAccount[] = [];
  private loaded = false;
  private pending = new Map<string, Pending>();
  private queue: Promise<unknown> = Promise.resolve();
  private refreshes = new Map<StoredAccount, Promise<StoredAccount>>();
  private closing = new AbortController();
  constructor(
    private file: string,
    private protector: TokenProtector,
    private clientId: () => Promise<string>,
    private fetcher: typeof fetch = fetch,
    private now = Date.now,
    private reportFailure?: (failure: MicrosoftAuthError) => void,
  ) {}
  private serialized<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work);
    this.queue = next.catch(() => {});
    return next;
  }
  private encryption(): void {
    if (!this.protector.isEncryptionAvailable())
      throw new Error("系统凭据加密不可用");
  }
  private async load(): Promise<void> {
    if (this.loaded) return;
    this.encryption();
    let encrypted: Buffer;
    try {
      encrypted = await readFile(this.file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        this.accounts = [];
        this.loaded = true;
        return;
      }
      throw new Error("账户保险库文件无法读取");
    }
    try {
      const parsed = JSON.parse(this.protector.decryptString(encrypted));
      if (!Array.isArray(parsed)) throw new Error();
      this.accounts = parsed;
    } catch {
      throw new Error("账户保险库无法读取：系统加密数据无法解密或数据格式损坏");
    }
    this.loaded = true;
  }
  recoverUnreadableVault(): Promise<{ backupName: string }> {
    return this.serialized(async () => {
      if (this.loaded) throw new Error("账户保险库当前可读取，无需重建");
      this.encryption();
      let encrypted: Buffer;
      try {
        encrypted = await readFile(this.file);
      } catch {
        throw new Error("找不到需要备份的旧账户保险库，请重试保存");
      }
      try {
        const parsed = JSON.parse(this.protector.decryptString(encrypted));
        if (!Array.isArray(parsed)) throw new Error();
        this.accounts = parsed;
        this.loaded = true;
        return { backupName: "" };
      } catch {}
      const backupName = `${basename(this.file)}.unreadable-${this.now()}-${randomUUID()}.bak`;
      const backup = join(dirname(this.file), backupName);
      await writeFile(backup, encrypted, { flag: "wx", mode: 0o600 });
      try {
        await this.save([]);
        this.loaded = true;
      } catch (error) {
        this.accounts = [];
        throw error;
      }
      return { backupName };
    });
  }
  private async save(accounts = this.accounts): Promise<void> {
    this.encryption();
    await mkdir(dirname(this.file), { recursive: true });
    const temporary = this.file + "." + randomUUID() + ".tmp";
    await writeFile(
      temporary,
      this.protector.encryptString(JSON.stringify(accounts)),
      { mode: 0o600 },
    );
    await rename(temporary, this.file);
    this.accounts = accounts;
  }
  private summary(account: StoredAccount): AccountSummary {
    const s = account.summary;
    return {
      ...s,
      status:
        s.kind === "microsoft" &&
        s.status === "ready" &&
        (account.provider === "pcl" || (account.expiresAt ?? 0) <= this.now())
          ? "expired"
          : s.status,
    };
  }
  list(): Promise<AccountSummary[]> {
    return this.serialized(async () => {
      await this.load();
      return this.accounts.map((a) => this.summary(a));
    });
  }
  private textures?: AppearanceService;
  private get images() { return this.textures ??= new AppearanceService(this.fetcher); }
  async appearance(id: string) {
    // Snapshot under the vault queue; a slow CDN must not block switching/removing accounts.
    const a = await this.serialized(async () => {
      await this.load();
      const value = this.accounts.find((item) => item.summary.id === id);
      if (!value) throw new Error("账户不存在");
      return {
        id,
        uuid: value.summary.uuid,
        kind: value.summary.kind,
        texture: value.texture,
        cape: value.cape, model: value.model,
        customSkin: value.customSkin,
      };
    });
    if(a.kind==='local' && a.customSkin) return {accountId:id,source:'custom' as const,...a.customSkin};
      if(a.kind==='external')throw Error('请使用外置认证账户服务');
    return this.images.get(
      a.id,
      a.uuid,
      a.kind,
      a.texture ?? undefined, a.cape, a.model,
    );
  }
  setLocalSkin(value: SkinSelection & {id:string}) {
    const png=skinUri(skinData(value.png));
    if(!['classic','slim'].includes(value.model))throw Error('无效皮肤模型');
    return this.serialized(async()=>{
      await this.load(); const a=this.accounts.find(a=>a.summary.id===value.id);
      if(!a||a.summary.kind!=='local')throw Error('仅本地账号可设置启动器头像');
      await this.save(this.accounts.map(item=>item===a?{...a,customSkin:{png,model:value.model}}:item));
      return {accountId:value.id,source:'custom' as const,png,model:value.model};
    });
  }
  resetLocalSkin(id:string):Promise<void> {return this.serialized(async()=>{
    await this.load();const a=this.accounts.find(a=>a.summary.id===id);
    if(!a||a.summary.kind!=='local')throw Error('仅本地账号可重置启动器头像');
    await this.save(this.accounts.map(item=>{if(item!==a)return item;const next={...a};delete next.customSkin;return next;}));
  });}
  private async skinIdentity(id:string) {
    const a=await this.serialized(async()=>{await this.load();return this.accounts.find(a=>a.summary.id===id);});
    if(!a||a.summary.kind!=='microsoft')throw Error('需要正版 Microsoft 账号');
    const identity=await this.getIdentity(id);
    const snapshot=await this.serialized(async()=>this.accounts.find(a=>a.summary.id===id));
    if(!snapshot||snapshot.accessToken!==identity.accessToken)throw Error('账户已更改');
    return {identity,snapshot};
  }
  private async skinRequest(token:string,path:string,method='GET',body?:BodyInit):Promise<any> {
    try {
      const response=await this.fetcher('https://api.minecraftservices.com/minecraft/profile'+path,{
        method,body,redirect:'error',signal:AbortSignal.timeout(30000),
        headers:{Authorization:'Bearer '+token,...(typeof body==='string'?{'Content-Type':'application/json'}:{})}
      });
      if(!response.ok||response.redirected)throw Error();
      if(method==='DELETE'||response.status===204)return undefined;
      if(!response.body)throw Error();
      const reader=response.body.getReader(),chunks:Buffer[]=[];let size=0;
      try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536)throw Error();chunks.push(Buffer.from(value));}}
      finally{await reader.cancel().catch(()=>{});}
      const text=Buffer.concat(chunks).toString('utf8');return text?JSON.parse(text):undefined;
    }catch{throw Error('正版皮肤服务请求失败，请重试或重新登录');}
  }
  private async skinCommit(id:string,snapshot:StoredAccount,profile:any):Promise<SkinProfile>{
    if(profile?.id?.toLowerCase()!==snapshot.summary.uuid.toLowerCase()||!Array.isArray(profile.skins)||!Array.isArray(profile.capes)||profile.capes.length>256)throw Error('正版皮肤资料无效');
    const result:SkinProfile={accountId:id,model:profile.skins.find((x:any)=>x.state==='ACTIVE')?.variant==='SLIM'?'slim':'classic',capes:profile.capes.map((c:any)=>{
      if(typeof c.id!=='string'||! /^[a-f0-9-]{32,36}$/i.test(c.id)||typeof c.alias!=='string'||c.alias.length>100)throw Error('披风资料无效');
      return {id:c.id,name:c.alias,active:c.state==='ACTIVE'};
    })};
    await this.serialized(async()=>{
      if(!this.accounts.includes(snapshot))throw Error('账户已更改');
      const look=outfit(profile);
      if(snapshot.texture!==look.texture || snapshot.cape!==look.cape || snapshot.model!==look.model)
        await this.save(this.accounts.map(a=>a===snapshot?{...a,...look}:a));
    });return result;
  }
  async skinProfile(id:string):Promise<SkinProfile>{
    const {identity,snapshot}=await this.skinIdentity(id);
    const profile=await this.skinRequest(identity.accessToken,'');
    const result=await this.skinCommit(id,snapshot,profile);
    for(let i=0;i<result.capes.length;i+=5) {
      await Promise.all(result.capes.slice(i,i+5).map(async (cape,j)=>{
        cape.png=await this.images.texture(profile.capes[i+j].url);
      }));
    }
    return result;
  }
  async refreshSkin(id:string){await this.skinProfile(id);return this.appearance(id);}
  async uploadSkin(value:SkinSelection & {id:string}):Promise<SkinProfile>{
    const png=skinData(value.png);if(!['classic','slim'].includes(value.model))throw Error('无效皮肤模型');
    const {identity,snapshot}=await this.skinIdentity(value.id);
    const form=new FormData();form.set('variant',value.model);form.set('file',new Blob([new Uint8Array(png)],{type:'image/png'}),'skin.png');
    const profile=await this.skinRequest(identity.accessToken,'/skins','POST',form);
    return this.skinCommit(value.id,snapshot,profile);
  }
  async changeCape(value:{id:string;capeId:string|null}):Promise<SkinProfile>{
    const {identity,snapshot}=await this.skinIdentity(value.id);
    const profile=await this.skinRequest(identity.accessToken,'');
    if(typeof profile?.id!=='string'||profile.id.toLowerCase()!==snapshot.summary.uuid.toLowerCase())throw Error('正版皮肤资料无效');
    if(value.capeId!==null&&!profile?.capes?.some((c:any)=>c.id===value.capeId))throw Error('此账号没有该披风');
    await this.serialized(async()=>{if(!this.accounts.includes(snapshot))throw Error('账户已更改');});
    await this.skinRequest(identity.accessToken,'/capes/active',value.capeId===null?'DELETE':'PUT',value.capeId===null?undefined:JSON.stringify({capeId:value.capeId}));
    return this.skinCommit(value.id,snapshot,await this.skinRequest(identity.accessToken,''));
  }
  addLocal(name: string): Promise<AccountSummary> {
    return this.serialized(async () => {
      if (!/^[A-Za-z0-9_]{3,16}$/.test(name))
        throw new Error("本地名称须为 3–16 位字母、数字或下划线");
      await this.load();
      const existing = this.accounts.find(
        (a) => a.summary.kind === "local" && a.summary.name === name,
      );
      if (existing) return this.summary(existing);
      const bytes = createHash("md5")
        .update("OfflinePlayer:" + name, "utf8")
        .digest();
      bytes[6] = (bytes[6] & 15) | 48;
      bytes[8] = (bytes[8] & 63) | 128;
      const summary: AccountSummary = {
        id: randomUUID(),
        name,
        uuid: bytes.toString("hex"),
        kind: "local",
        status: "ready",
      };
      await this.save([...this.accounts, { summary }]);
      return { ...summary };
    });
  }
  remove(id: string): Promise<void> {
    return this.serialized(async () => {
      await this.load();
      await this.save(this.accounts.filter((a) => a.summary.id !== id));
    });
  }
  renameLocal(value: { id: string; name: string }): Promise<AccountSummary> {
    return this.serialized(async () => {
      if (!/^[A-Za-z0-9_]{3,16}$/.test(value.name))
        throw new Error("本地名称须为 3–16 位字母、数字或下划线");
      await this.load();
      const account = this.accounts.find((a) => a.summary.id === value.id);
      if (!account) throw new Error("账户不存在");
      if (account.summary.kind !== "local")
        throw new Error("Microsoft 玩家名须在官方个人资料中修改");
      if (
        this.accounts.some(
          (a) =>
            a !== account &&
            a.summary.kind === "local" &&
            a.summary.name === value.name,
        )
      )
        throw new Error("已有同名本地账号，请选择该账号");
      const bytes = createHash("md5")
        .update("OfflinePlayer:" + value.name, "utf8")
        .digest();
      bytes[6] = (bytes[6] & 15) | 48;
      bytes[8] = (bytes[8] & 63) | 128;
      const summary = {
        ...account.summary,
        name: value.name,
        uuid: bytes.toString("hex"),
      };
      await this.save(
        this.accounts.map((a) => (a === account ? { ...a, summary } : a)),
      );
      return { ...summary };
    });
  }
  private async request(
    url: string,
    body?: unknown,
    bearer?: string,
    signal?: AbortSignal,
  ): Promise<any> {
    try {
      const form = body instanceof URLSearchParams;
      const xbox = url === "https://user.auth.xboxlive.com/user/authenticate" ||
        url === "https://xsts.auth.xboxlive.com/xsts/authorize";
      const timeout = AbortSignal.timeout(30000);
      const response = await this.fetcher(url, {
        method: body ? "POST" : "GET",
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: {
          Accept: "application/json",
          ...(xbox ? { "x-xbl-contract-version": "1" } : {}),
          ...(body ? { "Content-Type": form ? "application/x-www-form-urlencoded" : "application/json" } : {}),
          ...(bearer ? { Authorization: "Bearer " + bearer } : {}),
        },
        body: body ? form ? body.toString() : JSON.stringify(body) : undefined,
      });
      const html = response.headers.get("content-type")?.toLowerCase().includes("text/html") ?? false;
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        if (url === authority + "token" && [400, 401].includes(response.status) &&
            ["authorization_pending", "slow_down", "expired_token", "authorization_declined", "access_denied"].includes(data?.error))
          return data;
        throw authFailure(url, response.status, data, html && !data);
      }
      if (!data || typeof data !== "object" || response.redirected)
        throw authFailure(url, response.status, null, html);
      return data;
    } catch (err) {
      const failure = err instanceof MicrosoftAuthError ? err : authFailure(url, 0, null);
      if (!signal?.aborted) this.reportFailure?.(failure);
      throw failure;
    }
  }
  private pruneSessions(): void {
    for (const [id, p] of this.pending) {
      const end = p.terminalAt ?? p.public.expiresAt;
      if (!p.busy && this.now() - end > 300000) this.pending.delete(id);
    }
  }
  private finish(p: Pending, state: DevicePoll): DevicePoll {
    p.code = "";
    p.controller.abort();
    p.state = state;
    p.terminalAt = this.now();
    return state;
  }
  async beginMicrosoftLogin(): Promise<DeviceLogin> {
    this.pruneSessions();
    if (this.pending.size >= 128) throw new Error("登录会话过多，请稍后重试");
    this.encryption();
    const id = await this.clientId();
    if (!clientIdPattern.test(id)) throw new Error("请配置有效微软客户端 ID");
    const data = await this.request(
      authority + "devicecode",
      new URLSearchParams({ client_id: id, scope }),
      undefined,
      this.closing.signal,
    );
    if (this.closing.signal.aborted) throw new Error("登录已取消");
    if (!/^[A-Z0-9-]{4,32}$/.test(required(data.user_code))) throw new Error("身份响应无效");
    const login: DeviceLogin = {
      loginId: randomUUID(),
      userCode: required(data.user_code),
      verificationUri: deviceVerificationUri(data.verification_uri ?? "https://www.microsoft.com/link"),
      expiresAt: this.now() + duration(data.expires_in),
      interval: Number.isSafeInteger(data.interval) ? Math.max(5, data.interval) : 5,
    };
    if (this.pending.size >= 128) throw new Error("登录会话过多，请稍后重试");
    this.pending.set(login.loginId, {
      controller: new AbortController(),
      public: login,
      code: required(data.device_code),
      clientId: id,
      nextPoll: this.now() + login.interval * 1000,
    });
    return { ...login };
  }
  async cancelMicrosoftLogin(id: string): Promise<void> {
    this.pruneSessions();
    const p = this.pending.get(id);
    if (!p) throw new Error("登录不存在");
    if (p.committing) throw new Error("登录正在保存，无法取消");
    if (!p.state) this.finish(p, { status: "cancelled" });
  }
  registrationReport(id: string): string {
    this.pruneSessions();
    const attempt = this.pending.get(id);
    const result = attempt?.state;
    if (result?.status !== "failed" || result.code !== "app_registration" || attempt?.terminalAt === undefined)
      throw new Error("没有可复制的应用注册错误，请使用本次登录的错误提示");
    // Build from the actual failed attempt. Never copy third-party response text or the client ID.
    return [
      "筑梦启动器 · Microsoft 登录",
      new Date(attempt.terminalAt).toISOString(),
      "OAuth device flow · Client ID compared with bundled app: " + (result.clientMatch ?? "unavailable"),
      "Microsoft OAuth → Xbox Live → XSTS OK",
      "POST https://api.minecraftservices.com/authentication/login_with_xbox",
      result.diagnostic ?? "Invalid app registration",
      "Entitlements and profile not requested. Please verify the Minecraft API allowlist entry for this application.",
    ].join("\n");
  }
  async pollMicrosoftLogin(id: string): Promise<DevicePoll> {
    this.pruneSessions();
    const p = this.pending.get(id);
    if (!p) throw new Error("登录不存在");
    if (p.state) return p.state;
    if (p.busy) return { status: "pending", interval: p.public.interval };
    if (this.now() >= p.public.expiresAt) {
      p.code = "";
      return this.finish(p, { status: "expired" });
    }
    if (this.now() < p.nextPoll)
      return { status: "pending", interval: p.public.interval };
    p.busy = true;
    p.nextPoll = this.now() + p.public.interval * 1000;
    try {
      const token = await this.request(
        authority + "token",
        new URLSearchParams({
          client_id: p.clientId,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          device_code: p.code,
          scope,
        }),
        undefined,
        p.controller.signal,
      );
      if (p.state) return p.state;
      if (token.error === "authorization_pending")
        return { status: "pending", interval: p.public.interval };
      if (token.error === "slow_down") {
        p.public.interval += 5;
        p.nextPoll = this.now() + p.public.interval * 1000;
        return { status: "pending", interval: p.public.interval };
      }
      if (token.error) {
        p.code = "";
        return this.finish(p, {
          status: token.error === "expired_token" ? "expired" : "declined",
        });
      }
      const account = await this.authenticate(token, p.clientId, p.controller.signal);
      if (p.state) return p.state;
      if (!account) {
        p.code = "";
        return this.finish(p, { status: "unlicensed" });
      }
      return await this.serialized(async () => {
        if (p.state) return p.state;
        await this.load();
        if (p.state) return p.state;
        // Cancellation is allowed before this synchronous boundary, never mid-commit.
        p.committing = true;
        try {
          await this.save([
            ...this.accounts.filter((a) => a.summary.id !== account.summary.id),
            account,
          ]);
          return this.finish(p, {
            status: "completed",
            account: this.summary(account),
          });
        } finally {
          p.committing = false;
        }
      });
    } catch (error) {
      if (p.state) return p.state;
      if (error instanceof MicrosoftAuthError)
        return this.finish(p, {
          status: "failed", code: error.code, diagnostic: error.diagnostic,
          ...(error.code === "app_registration" ? { clientMatch: compareMicrosoftClient(p.clientId) } : {}),
        });
      throw error;
    } finally {
      p.busy = false;
    }
  }
  dispose(): void {
    this.closing.abort();
    for (const p of this.pending.values()) {
      if (!p.state && !p.committing) this.finish(p, { status: "cancelled" });
    }
  }

  private async authenticate(
    token: any,
    clientId: string,
    signal: AbortSignal | undefined,
  ): Promise<StoredAccount | undefined> {
    const ms = required(token.access_token),
      refresh = required(token.refresh_token);
    const xbox = await this.request(
      "https://user.auth.xboxlive.com/user/authenticate",
      {
        Properties: {
          AuthMethod: "RPS",
          SiteName: "user.auth.xboxlive.com",
          RpsTicket: ms.startsWith("d=") ? ms : "d=" + ms,
        },
        RelyingParty: "http://auth.xboxlive.com",
        TokenType: "JWT",
      },
      undefined,
      signal,
    );
    const xsts = await this.request(
      "https://xsts.auth.xboxlive.com/xsts/authorize",
      {
        Properties: { SandboxId: "RETAIL", UserTokens: [required(xbox.Token)] },
        RelyingParty: "rp://api.minecraftservices.com/",
        TokenType: "JWT",
      },
      undefined,
      signal,
    );
    const hash = required(xsts.DisplayClaims?.xui?.[0]?.uhs ?? xbox.DisplayClaims?.xui?.[0]?.uhs);
    const mc = await this.request(
      "https://api.minecraftservices.com/authentication/login_with_xbox",
      { identityToken: "XBL3.0 x=" + hash + ";" + required(xsts.Token) },
      undefined,
      signal,
    );
    const accessToken = required(mc.access_token),
      expiresAt = this.now() + duration(mc.expires_in);
    const ownership = await this.request(
      "https://api.minecraftservices.com/entitlements/mcstore",
      undefined,
      accessToken,
      signal,
    );
    if (
      !Array.isArray(ownership.items) ||
      !ownership.items.some((x: any) => x?.name === "game_minecraft" || x?.name === "product_minecraft")
    )
      return undefined;
    const profile = await this.request(
      "https://api.minecraftservices.com/minecraft/profile",
      undefined,
      accessToken,
      signal,
    );
    if (
      !/^[a-f0-9]{32}$/i.test(profile.id) ||
      !/^[A-Za-z0-9_]{3,16}$/.test(profile.name)
    )
      throw new Error("Minecraft 资料无效");
    return {
      summary: {
        id: "microsoft:" + profile.id,
        name: profile.name,
        uuid: profile.id,
        kind: "microsoft",
        status: "ready",
      },
      accessToken,
      refreshToken: refresh,
      expiresAt,
      clientId,
      ...outfit(profile),
    };
  }
  getLaunchIdentity(
    id: string,
    signal?: AbortSignal,
  ): Promise<{ name: string; uuid: string; accessToken: string }> {
    return this.getIdentity(id, signal);
  }
  private async getIdentity(id: string, signal?: AbortSignal): Promise<{ name: string; uuid: string; accessToken: string }> {
    const checkCancelled = () => {
      if (signal?.aborted) throw new Error("启动已取消");
    };
    checkCancelled();
    const account = await this.serialized(async () => {
      await this.load();
      return this.accounts.find(a => a.summary.id === id);
    });
    checkCancelled();
    if (!account) throw new Error("账户不存在");
    const { name, uuid, kind } = account.summary;
    if (kind === "local") return { name, uuid, accessToken: "local-test-identity" };
    // Refresh tokens are bound to the issuing application. Never reuse a
    // legacy bridge credential with this launcher's Microsoft application.
    if (account.provider === "pcl") throw new Error("正版登录方式已升级，请用原 Microsoft 账号重新登录一次");
    if (account.summary.status === "ready" && (account.expiresAt ?? 0) > this.now() + 60000)
      return { name, uuid, accessToken: required(account.accessToken) };
    if (!account.clientId || !account.refreshToken) throw new Error("账户已过期，请重新登录");

    // Queue refreshes per account, leaving the vault available to other accounts.
    const pending = this.refreshes.get(account);
    if (pending) {
      await pending.catch(() => {});
      checkCancelled();
      return this.getIdentity(id, signal);
    }
    const update = this.refreshAccount(account, signal);
    this.refreshes.set(account, update);
    try {
      const refreshed = await update;
      checkCancelled();
      return { name: refreshed.summary.name, uuid: refreshed.summary.uuid, accessToken: required(refreshed.accessToken) };
    } finally {
      this.refreshes.delete(account);
    }
  }

  private async refreshAccount(account: StoredAccount, signal?: AbortSignal): Promise<StoredAccount> {
    const clientId = required(account.clientId);
    let refreshed: StoredAccount | undefined;
    try {
      const token = await this.request(
        authority + "token",
        new URLSearchParams({
          client_id: clientId,
          grant_type: "refresh_token",
          refresh_token: required(account.refreshToken),
          scope,
        }),
        undefined,
        signal,
      );
      token.refresh_token ??= account.refreshToken;
      refreshed = await this.authenticate(token, clientId, signal);
      if (!refreshed || refreshed.summary.id !== account.summary.id)
        throw new MicrosoftAuthError("session_error", "Minecraft 账号匹配");
    } catch (err) {
      if (signal?.aborted) throw new Error("启动已取消");
      // Transient service/network errors must not invalidate a usable refresh token.
      if (!(err instanceof MicrosoftAuthError) || err.code !== "session_error") throw err;
      await this.serialized(async () => {
        if (!this.accounts.includes(account)) throw new Error("账户已更改");
        const expired: StoredAccount = { summary: { ...account.summary, status: "expired" }, texture: account.texture };
        await this.save(this.accounts.map(a => a === account ? expired : a));
      });
      throw err;
    }
    const current = refreshed;
    return this.serialized(async () => {
      if (signal?.aborted) throw new Error("启动已取消");
      if (!this.accounts.includes(account)) throw new Error("账户已更改");
      await this.save(this.accounts.map(a => a === account ? current : a));
      return current;
    });
  }
}
