import { beforeEach, afterEach, expect, test } from "vitest";
import { mkdtemp, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCipheriv, createDecipheriv } from "node:crypto";
import { AccountService } from "../src/main/services/accounts";
import { authFailure, compareMicrosoftClient, deviceVerificationUri, resolveMicrosoftClientId } from "../src/main/services/microsoft-auth";
import { PNG } from "pngjs";
let dir: string, now: number, replies: any[], requests: any[];
const key = Buffer.alloc(32, 7),
  iv = Buffer.alloc(12, 2);
const protector = {
  isEncryptionAvailable: () => true,
  encryptString: (s: string) => {
    const c = createCipheriv("aes-256-gcm", key, iv);
    return Buffer.concat([c.update(s), c.final(), c.getAuthTag()]);
  },
  decryptString: (b: Buffer) => {
    const d = createDecipheriv("aes-256-gcm", key, iv);
    d.setAuthTag(b.subarray(-16));
    return Buffer.concat([d.update(b.subarray(0, -16)), d.final()]).toString();
  },
};
function service(
  clientId = "12345678-1234-1234-1234-123456789abc",
  protect = protector,
) {
  return new AccountService(
    join(dir, "accounts.vault"),
    protect,
    async () => clientId,
    async (url, init) => {
      requests.push({ url, init });
      const r = replies.shift();
      if (r instanceof Error) throw r;
      if (r instanceof Response) return r;
      return new Response(JSON.stringify(r), { status: r?.error ? 400 : 200 });
    },
    () => now,
  );
}
const device = {
  device_code: "SECRET_DEVICE",
  user_code: "ABCD",
  expires_in: 900,
  interval: 5,
};
test("local account appearance is explicit default and performs no network requests", async () => {
  const s = service();
  const a = await s.addLocal("Steve");
  expect(await s.appearance(a.id)).toEqual({
    accountId: a.id,
    source: "default",
    reason: "local",
  });
  expect(requests).toHaveLength(0);
});
test("unreadable account vault is preserved before an explicit reset and local account creation", async () => {
  const file = join(dir, "accounts.vault");
  const original = Buffer.from("unreadable encrypted bytes");
  await writeFile(file, original);
  const brokenProtector = { ...protector, decryptString: () => { throw new Error("cannot decrypt"); } };
  const s = service("12345678-1234-1234-1234-123456789abc", brokenProtector);
  await expect(s.addLocal("beizi")).rejects.toThrow("系统加密数据无法解密");
  const { backupName } = await s.recoverUnreadableVault();
  expect(backupName).toMatch(/^accounts\.vault\.unreadable-/);
  expect(await readFile(join(dir, backupName))).toEqual(original);
  const account = await s.addLocal("beizi");
  expect(account.name).toBe("beizi");
  const reloaded = new AccountService(file, protector, async () => "", fetch, () => now);
  expect(await reloaded.list()).toEqual([account]);
  expect(await readdir(dir)).toContain(backupName);
});
function success(items = [{ name: "game_minecraft" }]) {
  return [
    { access_token: "SECRET_MS", refresh_token: "SECRET_REFRESH" },
    { Token: "SECRET_XBL", DisplayClaims: { xui: [{ uhs: "hash" }] } },
    { Token: "SECRET_XSTS" },
    { access_token: "SECRET_GAME", expires_in: 3600 },
    { items },
    { id: "0123456789abcdef0123456789abcdef", name: "Steve" },
  ];
}
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "accounts-"));
  now = 1000;
  replies = [];
  requests = [];
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});
test("requires configured strict client GUID before networking", async () => {
  for (const id of ["", "-".repeat(36)])
    await expect(service(id).beginMicrosoftLogin()).rejects.toThrow("客户端");
  expect(requests).toHaveLength(0);
});
test("pending, slow_down, expiry and cancellation have explicit safe outcomes", async () => {
  const s = service();
  replies = [
    device,
    { error: "authorization_pending" },
    { error: "slow_down" },
  ];
  const d = await s.beginMicrosoftLogin();
  expect(JSON.stringify(d)).not.toContain("SECRET");
  now += 5000;
  expect(await s.pollMicrosoftLogin(d.loginId)).toMatchObject({
    status: "pending",
  });
  now += 5000;
  expect(await s.pollMicrosoftLogin(d.loginId)).toMatchObject({
    status: "pending",
    interval: 10,
  });
  now += 900000;
  expect(await s.pollMicrosoftLogin(d.loginId)).toMatchObject({
    status: "expired",
  });
  replies = [device];
  const c = await s.beginMicrosoftLogin();
  await s.cancelMicrosoftLogin(c.loginId);
  expect(await s.pollMicrosoftLogin(c.loginId)).toMatchObject({
    status: "cancelled",
  });
});
test("successful ownership persists only encrypted bytes and returns redacted summaries", async () => {
  const s = service();
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  const r = await s.pollMicrosoftLogin(d.loginId);
  expect(r.status).toBe("completed");
  expect(JSON.stringify([r, await s.list()])).not.toContain("SECRET");
  expect(
    (await readFile(join(dir, "accounts.vault"))).toString(),
  ).not.toContain("SECRET");
  expect(await service().list()).toMatchObject([
    { name: "Steve", status: "ready" },
  ]);
  expect(await s.getLaunchIdentity((await s.list())[0].id)).toMatchObject({
    accessToken: "SECRET_GAME",
  });
  expect(requests.every((r) => r.init.redirect === "error")).toBe(true);
});
test("active texture metadata survives encrypted login/refresh without entering public account summaries", async () => {
  const url = "https://textures.minecraft.net/texture/" + "b".repeat(64);
  const s = service();
  const chain = success();
  (chain[5] as any).skins = [
    { state: "INACTIVE", url: "https://evil.invalid/a" },
    { state: "ACTIVE", url },
  ];
  replies = [device, ...chain];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  await s.pollMicrosoftLogin(d.loginId);
  const persisted = JSON.parse(
    protector.decryptString(await readFile(join(dir, "accounts.vault"))),
  );
  expect(persisted[0].texture).toBe(url);
  expect(JSON.stringify(await s.list())).not.toMatch(/texture|SECRET|skins/);
  replies = [
    new Response(
      new Uint8Array(PNG.sync.write(new PNG({ width: 64, height: 64 }))),
    ),
  ];
  const appearance = await service().appearance((await s.list())[0].id);
  expect(appearance.source).toBe("official");
  expect(requests.at(-1).url).toBe(url);
  expect(requests.at(-1).init.headers).toBeUndefined();
  now += 3600000;
  const next = success();
  (next[5] as any).skins = [];
  replies = next;
  await s.getLaunchIdentity((await s.list())[0].id);
  expect(
    JSON.parse(
      protector.decryptString(await readFile(join(dir, "accounts.vault"))),
    )[0].texture,
  ).toBeNull();
});
test("legacy encrypted vault without texture remains launch compatible and fetches only its public official UUID", async () => {
  const uuid = "0123456789abcdef0123456789abcdef";
  await writeFile(
    join(dir, "accounts.vault"),
    protector.encryptString(
      JSON.stringify([
        {
          summary: {
            id: "legacy",
            name: "Steve",
            uuid,
            kind: "microsoft",
            status: "ready",
          },
          accessToken: "SECRET_GAME",
          expiresAt: now + 3600000,
        },
      ]),
    ),
  );
  const s = service();
  replies = [{ id: uuid, properties: [] }];
  expect(await s.appearance("legacy")).toMatchObject({
    source: "default",
    reason: "missing",
  });
  expect(requests[0].url).toBe(
    "https://sessionserver.mojang.com/session/minecraft/profile/" + uuid,
  );
  expect(requests[0].init.headers).toBeUndefined();
  expect((await s.getLaunchIdentity("legacy")).accessToken).toBe("SECRET_GAME");
});
test("without entitlement cannot produce launch identity", async () => {
  const s = service();
  replies = [device, ...success([])];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  expect(await s.pollMicrosoftLogin(d.loginId)).toMatchObject({
    status: "unlicensed",
  });
  expect(await s.list()).toEqual([]);
});
test("temporary refresh failure preserves credentials for a later retry without leaking secrets", async () => {
  const s = service();
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  await s.pollMicrosoftLogin(d.loginId);
  const id = (await s.list())[0].id;
  now += 3600000;
  replies = [new Error("SECRET_REFRESH")];
  await expect(s.getLaunchIdentity(id)).rejects.toThrow("请检查网络");
  expect(await s.list()).toMatchObject([{ status: "expired" }]);
  replies = success();
  expect((await service().getLaunchIdentity(id)).accessToken).toBe("SECRET_GAME");
});
test("a revoked refresh token expires the account and is not submitted again", async () => {
  const s = service();
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  await s.pollMicrosoftLogin(d.loginId);
  const id = (await s.list())[0].id;
  now += 3600000;
  replies = [{error: "invalid_grant", error_description: "SECRET"}];
  await expect(s.getLaunchIdentity(id)).rejects.toThrow("过期");
  const count = requests.length;
  await expect(service().getLaunchIdentity(id)).rejects.toThrow("过期");
  expect(requests).toHaveLength(count);
});
test("legacy bridge accounts require fresh consent without submitting their tokens or duplicating profiles", async () => {
  const uuid = "0123456789abcdef0123456789abcdef";
  const id = "microsoft:" + uuid;
  const file = join(dir, "accounts.vault");
  await writeFile(file, protector.encryptString(JSON.stringify([{
    provider: "pcl", summary: { id, uuid, name: "Steve", kind: "microsoft", status: "ready" },
    accessToken: "OLD_ACCESS", refreshToken: "OLD_REFRESH", expiresAt: now + 3600000,
  }])));
  const s = service();
  const local = await s.addLocal("Alex");
  expect(await s.list()).toMatchObject([{id, status:"expired"}, local]);
  await expect(s.getLaunchIdentity(id)).rejects.toThrow("重新登录");
  expect(requests).toHaveLength(0);
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  expect(await s.pollMicrosoftLogin(d.loginId)).toMatchObject({status:"completed", account:{id}});
  expect(await service().list()).toMatchObject([local, {id, status:"ready"}]);
  expect(protector.decryptString(await readFile(file))).not.toMatch(/OLD_|"provider"/);
  expect(JSON.stringify(requests)).not.toContain("OLD_");
});
test("device flow uses the chosen public application and accepts only Microsoft device pages", async () => {
  const custom = "abcdefff-1234-1234-1234-123456789abc";
  expect(resolveMicrosoftClientId("  " + custom + "  ")).toBe(custom);
  for (const url of ["http://microsoft.com/link", "https://www.microsoft.com/redirect", "https://microsoft.com/link?url=evil", "https://microsoft.com@evil.invalid/link"])
    expect(() => deviceVerificationUri(url)).toThrow();
  const uri = "https://microsoft.com/devicelogin";
  replies = [{...device, verification_uri:uri}, ...success([{name:"product_minecraft"}])];
  const s = service(custom);
  const d = await s.beginMicrosoftLogin();
  expect(d.verificationUri).toBe(uri);
  now += 5000;
  expect(await s.pollMicrosoftLogin(d.loginId)).toMatchObject({status:"completed"});
  for (const request of requests.slice(0,2)) {
    const body = new URLSearchParams(request.init.body);
    expect(body.get("client_id")).toBe(custom);
    expect(body.get("scope")).toBe("XboxLive.signin offline_access");
    expect(body.has("client_secret")).toBe(false);
  }
  expect(requests[0].url).toBe("https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode");
  for (const {url, init} of requests) {
    expect(init.headers["x-xbl-contract-version"]).toBe(new URL(url).hostname.endsWith(".xboxlive.com") ? "1" : undefined);
  }
});
test.each(["SECRET_MS", "d=SECRET_MS"])("device flow uses exactly one Xbox ticket prefix and the XSTS user hash (%s)", async access_token => {
  const s = service();
  replies = [device, { access_token, refresh_token: "SECRET_REFRESH" },
    { Token: "SECRET_XBL", DisplayClaims: { xui: [{ uhs: "xbl-hash" }] } },
    { Token: "SECRET_XSTS", DisplayClaims: { xui: [{ uhs: "xsts-hash" }] } },
    ...success().slice(3)];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  expect(await s.pollMicrosoftLogin(d.loginId)).toMatchObject({ status: "completed" });
  expect(JSON.parse(requests[2].init.body).Properties.RpsTicket).toBe("d=SECRET_MS");
  expect(JSON.parse(requests[3].init.body)).toEqual({
    Properties: { SandboxId: "RETAIL", UserTokens: ["SECRET_XBL"] },
    RelyingParty: "rp://api.minecraftservices.com/",
    TokenType: "JWT",
  });
  expect(JSON.parse(requests[4].init.body)).toEqual({ identityToken: "XBL3.0 x=xsts-hash;SECRET_XSTS" });
});
test("network block pages, registration rejection and account errors are distinct and redacted", () => {
  const url = "https://api.minecraftservices.com/authentication/login_with_xbox";
  const cases = [
    authFailure(url,403,null,true),
    authFailure(url,403,{errorMessage:"Invalid app registration, SECRET"}),
    authFailure(url,403,{message:"SECRET"}),
    authFailure("https://login.microsoftonline.com/consumers/oauth2/v2.0/token",400,{error:"invalid_client",error_codes:[7000218],error_description:"SECRET"}),
    authFailure("https://xsts.auth.xboxlive.com/xsts/authorize",401,{XErr:2148916234,Message:"SECRET"}),
  ];
  expect(cases.map(e=>e.code)).toEqual(["unexpected_page","app_registration","access_restricted","invalid_client","xbox_terms"]);
  expect(cases[0].diagnostic).toContain("HTTP 403 · HTML");
  expect(cases[3].diagnostic).toContain("AADSTS7000218");
  expect(JSON.stringify(cases)).not.toContain("SECRET");
});
test("registration advice compares the actual app, including repeated custom IDs and unbundled builds", () => {
  const id = "abcdefff-1234-1234-1234-123456789abc";
  expect(compareMicrosoftClient(" " + id.toUpperCase() + " ", () => id)).toBe("same");
  expect(compareMicrosoftClient(id, () => id.replace("abc", "123"))).toBe("different");
  expect(compareMicrosoftClient(id, () => "")).toBe("unavailable");
  expect(compareMicrosoftClient(id, () => { throw Error("missing bundle"); })).toBe("unavailable");
});
test("registration report is tied to the failed login and never copies the client ID, device code or server body", async () => {
  const s=service();
  const router = new CommandRouter();
  let copied = "";
  registerAccountCommands(router, s, async text => { copied=text; });
  replies=[device,...success().slice(0,3),Response.json({errorMessage:"Invalid app registration, SECRET_TOKEN",message:"PRIVATE"}, {status:403})];
  const d=await s.beginMicrosoftLogin();
  await expect(router.invoke("accounts.copyRegistrationReport",d.loginId)).rejects.toThrow();
  now+=5000;
  const result = await s.pollMicrosoftLogin(d.loginId);
  expect(result).toMatchObject({status:"failed",code:"app_registration",clientMatch:"unavailable"});
  expect(JSON.stringify(result)).not.toMatch(/PRIVATE|SECRET|ABCD|12345678-1234/);
  expect(requests).toHaveLength(5);
  expect(JSON.parse(requests[3].init.body).RelyingParty).toBe("rp://api.minecraftservices.com/");
  expect(requests[4].url).toBe("https://api.minecraftservices.com/authentication/login_with_xbox");
  expect(JSON.parse(requests[4].init.body)).toEqual({identityToken:"XBL3.0 x=hash;SECRET_XSTS"});
  expect(await s.list()).toEqual([]);
  await router.invoke("accounts.copyRegistrationReport",d.loginId);
  expect(copied).toContain("HTTP 403 · Invalid app registration");
  expect(copied).toContain("login_with_xbox");
  expect(copied).toContain("Entitlements and profile not requested");
  expect(copied).not.toMatch(/PRIVATE|SECRET|ABCD|12345678-1234/);
  now+=300001;
  await expect(router.invoke("accounts.copyRegistrationReport",d.loginId)).rejects.toThrow();
});
test("pending device consent is not a Minecraft rejection", async () => {
  const s=service();
  replies=[device, Response.json({error:"authorization_pending"},{status:401}), ...success()];
  const d=await s.beginMicrosoftLogin();
  now+=5000;
  expect(await s.pollMicrosoftLogin(d.loginId)).toMatchObject({status:"pending"});
  now+=5000;
  expect(await s.pollMicrosoftLogin(d.loginId)).toMatchObject({status:"completed"});
});
test.each([[2148916233, "xbox_profile"], [2148916235, "xbox_region"], [2148916238, "xbox_family"]])(
  "Xbox service error %i reports only the safe reason", async (XErr, code) => {
    const s = service();
    replies = [device, ...success().slice(0,2), Response.json({XErr, Message:"SECRET"}, {status:401})];
    const d = await s.beginMicrosoftLogin();
    now += 5000;
    expect(await s.pollMicrosoftLogin(d.loginId)).toEqual({status:"failed",code,diagnostic:"Xbox XSTS 授权 · HTTP 401 · XErr " + XErr});
    expect(await s.list()).toEqual([]);
  },
);
test("cancelled refresh does not disable the account or resurrect a removed account", async () => {
  const s = service();
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  await s.pollMicrosoftLogin(d.loginId);
  const id = (await s.list())[0].id;
  now += 3600000;
  const controller = new AbortController();
  controller.abort();
  await expect(s.getLaunchIdentity(id,controller.signal)).rejects.toThrow("已取消");
  let release!: () => void;
  const stream = new ReadableStream({start(c) { release=()=>{c.enqueue(new TextEncoder().encode(JSON.stringify(success()[0]))); c.close();}; }});
  replies = [new Response(stream), ...success().slice(1)];
  const refresh = s.getLaunchIdentity(id);
  await vi.waitFor(()=>expect(replies).toHaveLength(5));
  await s.remove(id);
  release();
  await expect(refresh).rejects.toThrow("账户已更改");
  expect(await service().list()).toHaveLength(0);
});
test("local identity has vanilla offline UUID and no encryption fallback", async () => {
  const s = service();
  const a = await s.addLocal("Notch");
  expect(a).toMatchObject({
    kind: "local",
    uuid: "b50ad385829d3141a2167e7d7539ba7f",
  });
  expect((await s.getLaunchIdentity(a.id)).accessToken).toBeTruthy();
  const bad = service("", { ...protector, isEncryptionAvailable: () => false });
  await expect(bad.addLocal("Steve")).rejects.toThrow("加密");
});
test("offline rename retains record identity, recalculates UUID and persists other accounts", async () => {
  const s = service();
  const a = await s.addLocal("Steve"),
    other = await s.addLocal("Alex");
  const renamed = await s.renameLocal({ id: a.id, name: "Notch" });
  expect(renamed).toEqual({
    ...a,
    name: "Notch",
    uuid: "b50ad385829d3141a2167e7d7539ba7f",
  });
  expect(await service().list()).toEqual([renamed, other]);
  expect(await s.addLocal("Notch")).toEqual(renamed);
  expect(await s.list()).toHaveLength(2);
});
test("offline rename rejects invalid, absent, Microsoft and duplicate targets without changing vault", async () => {
  const s = service();
  const a = await s.addLocal("Steve");
  await s.addLocal("Alex");
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  await s.pollMicrosoftLogin(d.loginId);
  const before = await s.list();
  for (const value of [
    { id: a.id, name: "x" },
    { id: a.id, name: "中文名" },
    { id: "missing", name: "Notch" },
    { id: a.id, name: "Alex" },
    { id: before[2].id, name: "Notch" },
  ])
    await expect(s.renameLocal(value)).rejects.toThrow();
  expect(await s.list()).toEqual(before);
  expect(await service().list()).toEqual(before);
});
test("rename IPC validates exact fields and clipboard only accepts bounded device codes", async () => {
  const s = service(),
    router = new CommandRouter();
  let copied = "";
  registerAccountCommands(router, s, async (code) => {
    copied = code;
  });
  const a = await s.addLocal("Steve");
  for (const payload of [
    null,
    [],
    {},
    { id: a.id, name: "Notch", extra: true },
    { id: 42, name: "Notch" },
  ])
    await expect(
      router.invoke("accounts.renameLocal", payload),
    ).rejects.toThrow();
  await expect(
    router.invoke("accounts.renameLocal", { id: a.id, name: "Notch" }),
  ).resolves.toMatchObject({ id: a.id, name: "Notch" });
  for (const payload of ["", "a".repeat(33), "hello world", 42, "ABCD\0"])
    await expect(
      router.invoke("accounts.copyUserCode", payload),
    ).rejects.toThrow();
  expect(copied).toBe("");
  await router.invoke("accounts.copyUserCode", "ABCD-EFGH");
  expect(copied).toBe("ABCD-EFGH");
});
test("failed offline rename commit retains previous memory and encrypted identity", async () => {
  const s = service(),
    a = await s.addLocal("Steve");
  vi.mocked(rename).mockRejectedValueOnce(new Error("disk failure"));
  await expect(s.renameLocal({ id: a.id, name: "Notch" })).rejects.toThrow(
    "disk failure",
  );
  expect(await s.list()).toEqual([a]);
  expect(await service().list()).toEqual([a]);
});
import { registerAccountCommands } from "../src/main/account-router";
import { CommandRouter } from "../src/main/ipc";
import { validateSettingsPatch } from "../src/shared/settings";
test("runtime IPC rejects malformed payloads and strict client IDs", async () => {
  const router = new CommandRouter();
  registerAccountCommands(router, service());
  for (const [command, payload] of [
    ["accounts.list", {}],
    ["accounts.remove", {}],
    ["accounts.pollMicrosoftLogin", ""],
    ["accounts.addLocal", 42],
    ["accounts.appearance", {}],
  ])
    await expect(router.invoke(command, payload)).rejects.toThrow();
  expect(() =>
    validateSettingsPatch({ microsoftClientId: "-".repeat(36) }),
  ).toThrow();
});
test("refresh renews the full chain and persists rotated tokens", async () => {
  const s = service();
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  await s.pollMicrosoftLogin(d.loginId);
  const id = (await s.list())[0].id;
  now += 3600000;
  replies = success();
  expect((await s.getLaunchIdentity(id)).accessToken).toBe("SECRET_GAME");
  expect(await service().list()).toMatchObject([{ status: "ready" }]);
  expect(requests.at(-6).init.body).toContain("refresh_token");
});
test("declined and server expiry stop polling and redact response data", async () => {
  for (const error of ["authorization_declined", "expired_token"]) {
    const s = service();
    replies = [device, { error, error_description: "SECRET" }];
    const d = await s.beginMicrosoftLogin();
    now += 5000;
    const result = await s.pollMicrosoftLogin(d.loginId);
    expect(result).toEqual({
      status: error === "expired_token" ? "expired" : "declined",
    });
    expect(await s.pollMicrosoftLogin(d.loginId)).toEqual(result);
  }
});
test("network error never exposes secrets and failed encryption never writes plaintext", async () => {
  const s = service();
  replies = [new Error("SECRET")];
  await expect(s.beginMicrosoftLogin()).rejects.toThrow("身份服务");
  await expect(readFile(join(dir, "accounts.vault"))).rejects.toThrow();
});
test("cancelling an in-flight token poll prevents account insertion", async () => {
  let resolve!: (value: Response) => void;
  let calls = 0;
  const s = new AccountService(
    join(dir, "accounts.vault"),
    protector,
    async () => "12345678-1234-1234-1234-123456789abc",
    async () => {
      if (calls++ === 0) return new Response(JSON.stringify(device));
      return new Promise<Response>((done) => {
        resolve = done;
      });
    },
    () => now,
  );
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  const poll = s.pollMicrosoftLogin(d.loginId);
  await s.cancelMicrosoftLogin(d.loginId);
  resolve(new Response(JSON.stringify(success()[0])));
  expect(await poll).toEqual({ status: "cancelled" });
  expect(await s.list()).toEqual([]);
});
import { vi } from "vitest";
import { rename } from "node:fs/promises";
vi.mock("node:fs/promises", async (original) => {
  const actual = await original<typeof import("node:fs/promises")>();
  return { ...actual, rename: vi.fn(actual.rename) };
});
test("commit boundary rejects cancellation while persisted rename is paused", async () => {
  const actual =
    await vi.importActual<typeof import("node:fs/promises")>(
      "node:fs/promises",
    );
  let entered!: () => void, release!: () => void;
  const paused = new Promise<void>((r) => (entered = r)),
    gate = new Promise<void>((r) => (release = r));
  vi.mocked(rename).mockImplementationOnce(async (from, to) => {
    entered();
    await gate;
    await actual.rename(from, to);
  });
  const s = service();
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  const poll = s.pollMicrosoftLogin(d.loginId);
  await paused;
  let cancellationError: unknown;
  try {
    await s.cancelMicrosoftLogin(d.loginId);
  } catch (e) {
    cancellationError = e;
  }
  release();
  const result = await poll;
  expect(cancellationError).toBeInstanceOf(Error);
  expect(result.status).toBe("completed");
  await s.cancelMicrosoftLogin(d.loginId);
  expect(await s.pollMicrosoftLogin(d.loginId)).toEqual(result);
  expect(await service().list()).toHaveLength(1);
});
test("failed vault commit leaves neither ready memory account nor persisted account", async () => {
  vi.mocked(rename).mockRejectedValueOnce(new Error("disk failure"));
  const s = service();
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  await expect(s.pollMicrosoftLogin(d.loginId)).rejects.toThrow();
  expect(await s.list()).toEqual([]);
  expect(await service().list()).toEqual([]);
});
test("terminal sessions expire and outstanding sessions have a fixed bound", async () => {
  const s = service();
  replies = [device];
  const d = await s.beginMicrosoftLogin();
  await s.cancelMicrosoftLogin(d.loginId);
  now += 300001;
  await expect(s.pollMicrosoftLogin(d.loginId)).rejects.toThrow("登录不存在");
  replies = Array.from({ length: 129 }, () => device);
  for (let i = 0; i < 128; i++) await s.beginMicrosoftLogin();
  await expect(s.beginMicrosoftLogin()).rejects.toThrow("登录会话");
});
test("local insert and remove publish memory changes only after vault commit", async () => {
  const s = service();
  vi.mocked(rename).mockRejectedValueOnce(new Error("disk failure"));
  await expect(s.addLocal("Steve")).rejects.toThrow();
  expect(await s.list()).toEqual([]);
  const account = await s.addLocal("Steve");
  vi.mocked(rename).mockRejectedValueOnce(new Error("disk failure"));
  await expect(s.remove(account.id)).rejects.toThrow();
  expect(await s.list()).toEqual([account]);
  expect(await service().list()).toEqual([account]);
});
test('local custom skin persists across reload and reset without changing launch identity',async()=>{
 const s=service(), a=await s.addLocal('Alex');
 const png='data:image/png;base64,'+PNG.sync.write(new PNG({width:64,height:64})).toString('base64');
 expect(await s.setLocalSkin({id:a.id,png,model:'slim'})).toMatchObject({source:'custom',model:'slim'});
 expect(await service().appearance(a.id)).toMatchObject({source:'custom',model:'slim'});
 expect((await s.getLaunchIdentity(a.id)).uuid).toBe(a.uuid);
 await s.resetLocalSkin(a.id);
 expect(await s.appearance(a.id)).toMatchObject({source:'default'});
});
test('official skin operations reject local accounts before making any request',async()=>{
 const s=service(),a=await s.addLocal('Steve');
 await expect(s.skinProfile(a.id)).rejects.toThrow('正版');
 expect(requests).toHaveLength(0);
});
test('official upload sends validated PNG multipart to fixed service and never returns bearer',async()=>{
 const s=service();replies.push(device,...success());const login=await s.beginMicrosoftLogin();now+=5000;await s.pollMicrosoftLogin(login.loginId);
 const id='microsoft:0123456789abcdef0123456789abcdef';
 replies.push({id:id.slice(10),skins:[{state:'ACTIVE',variant:'SLIM',url:'https://textures.minecraft.net/texture/'+'a'.repeat(64)}],capes:[]});
 const result=await s.uploadSkin({id,model:'slim',png:'data:image/png;base64,'+PNG.sync.write(new PNG({width:64,height:64})).toString('base64')});
 expect(result).toEqual({accountId:id,model:'slim',capes:[]});
 const request=requests.at(-1);expect(request.url).toBe('https://api.minecraftservices.com/minecraft/profile/skins');expect(request.init.body.get('variant')).toBe('slim');expect(request.init.headers.Authorization).toBe('Bearer SECRET_GAME');expect(JSON.stringify(result)).not.toContain('SECRET');
});
test('official profile completing after removal cannot resurrect account',async()=>{
 const s=service();replies.push(device,...success());const login=await s.beginMicrosoftLogin();now+=5000;await s.pollMicrosoftLogin(login.loginId);
 const id='microsoft:0123456789abcdef0123456789abcdef';
 let resolve!: (x:Response)=>void;const pendingResponse=new Promise<Response>(r=>resolve=r);
 // Response body may remain pending while account switching/removal proceeds.
 let finish!:()=>void;const stream=new ReadableStream({start(controller){finish=()=>{controller.enqueue(new TextEncoder().encode(JSON.stringify({id:id.slice(10),skins:[],capes:[]})));controller.close();};}});
 replies.push(new Response(stream));const pending=s.skinProfile(id);await new Promise(r=>setTimeout(r,5));await s.remove(id);finish();await expect(pending).rejects.toThrow('账户已更改');expect(await s.list()).toEqual([]);
});
test('wardrobe upgrades official URLs and shares active cape with the home model',async()=>{
 const s=service();replies.push(device,...success());const login=await s.beginMicrosoftLogin();now+=5000;await s.pollMicrosoftLogin(login.loginId);
 const id='microsoft:0123456789abcdef0123456789abcdef';
 const url='http://textures.minecraft.net/texture/';
 const profile={id:id.slice(10),skins:[{state:'ACTIVE',variant:'SLIM',url:url+'a'.repeat(64)}],
   capes:[{id:'b'.repeat(32),alias:'Test',state:'ACTIVE',url:url+'b'.repeat(64)},
          {id:'c'.repeat(32),alias:'Other',state:'INACTIVE',url:'https://evil.invalid/cape'}]};
 const png=(height:number)=>new Response(new Uint8Array(PNG.sync.write(new PNG({width:64,height}))));
 replies.push(profile,png(32),png(64));
 const start=requests.length;
 const result=await s.skinProfile(id);
 expect(result.capes[0].png).toMatch(/^data:image\/png/);
 expect(result.capes[1].png).toBeUndefined();
 expect(await s.appearance(id)).toMatchObject({source:'official',model:'slim',capePng:result.capes[0].png});
 expect(requests.slice(start+1).map(r=>r.url)).toEqual(['b','a'].map(x=>url.replace('http:', 'https:')+x.repeat(64)));
 expect(requests.slice(start+1).every(r=>!r.init.headers)).toBe(true);
 replies.push(profile,new Response(null,{status:204}),{...profile,capes:profile.capes.map(c=>({...c,state:'INACTIVE'}))});
 const after=await s.changeCape({id,capeId:null});
 expect(after.capes.every(c=>!c.active)).toBe(true);
 expect(requests.at(-2).init.method).toBe('DELETE');
});
test('unowned cape is rejected without mutation request',async()=>{
 const s=service();replies.push(device,...success());const login=await s.beginMicrosoftLogin();now+=5000;await s.pollMicrosoftLogin(login.loginId);
 const id='microsoft:0123456789abcdef0123456789abcdef';replies.push({id:id.slice(10),skins:[],capes:[]});const before=requests.length;
 await expect(s.changeCape({id,capeId:'a'.repeat(32)})).rejects.toThrow('没有');expect(requests.slice(before)).toHaveLength(1);expect(requests.at(-1).init.method).toBe('GET');
});
test.each(['a'.repeat(32),null])('cape change rejects mismatched profile before mutation (%s)',async(capeId)=>{
 const s=service();replies.push(device,...success());const login=await s.beginMicrosoftLogin();now+=5000;await s.pollMicrosoftLogin(login.loginId);
 const id='microsoft:0123456789abcdef0123456789abcdef';
 const profile={id:'f'.repeat(32),skins:[],capes:[{id:'a'.repeat(32),alias:'Cape',state:'ACTIVE'}]};
 replies.push(profile,new Response(null,{status:204}),profile);const before=requests.length;
 await expect(s.changeCape({id,capeId})).rejects.toThrow('正版皮肤资料无效');
 expect(requests.slice(before).map(request=>request.init.method)).toEqual(['GET']);
});
test('official profile body is cancelled as soon as response limit is exceeded',async()=>{
 const s=service();replies.push(device,...success());const login=await s.beginMicrosoftLogin();now+=5000;await s.pollMicrosoftLogin(login.loginId);
 let chunks=0,cancelled=false;replies.push(new Response(new ReadableStream({pull(c){chunks++;c.enqueue(new Uint8Array(40000));if(chunks===10)c.close();},cancel(){cancelled=true;}})));
 await expect(s.skinProfile('microsoft:0123456789abcdef0123456789abcdef')).rejects.toThrow('请求失败');expect(chunks).toBeLessThan(5);expect(cancelled).toBe(true);
});
