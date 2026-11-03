import { beforeEach, afterEach, expect, test } from "vitest";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCipheriv, createDecipheriv } from "node:crypto";
import { AccountService } from "../src/main/services/accounts";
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
test("refresh failure expires account and never returns stale credentials or remote error", async () => {
  const s = service();
  replies = [device, ...success()];
  const d = await s.beginMicrosoftLogin();
  now += 5000;
  await s.pollMicrosoftLogin(d.loginId);
  const id = (await s.list())[0].id;
  now += 3600000;
  replies = [new Error("SECRET_REFRESH")];
  await expect(s.getLaunchIdentity(id)).rejects.toThrow("过期");
  expect(await s.list()).toMatchObject([{ status: "expired" }]);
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
