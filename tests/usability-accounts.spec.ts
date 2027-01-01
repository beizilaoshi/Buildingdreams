import {
  test,
  expect,
  _electron as electron,
  type ElectronApplication,
  type Page,
} from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
let app: ElectronApplication, page: Page, data: string;
const evidence = ".superpowers/sdd/2026-11-11-accounts";
test.beforeEach(async () => {
  data = await mkdtemp(join(tmpdir(), "zhumeng-accounts-ui-"));
  app = await electron.launch({
    args: ["."],
    env: { ...process.env, ZHUMENG_DATA_DIR: data },
  });
  page = await app.firstWindow();
  await page.waitForSelector(".home-intro");
  await page.keyboard.press("Escape");
  await page.evaluate(() =>
    window.launcher.invoke("settings.patch", {
      openingEnabled: false,
      reducedMotion: true,
    }),
  );
  await page.reload();
});
test.afterEach(async () => {
  await app.close();
  await rm(data, { recursive: true, force: true });
});
test("offline modal validates Enter, duplicates and direct home rename preserves selected record", async () => {
  await page
    .getByRole("button", { name: "登录 / 添加账号 →", exact: true })
    .click();
  await page.getByRole("button", { name: "添加本地账号", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "添加本地账号", exact: true });
  await expect(modal).toBeVisible();
  await modal.getByLabel("本地玩家名").fill("x");
  await modal.getByLabel("本地玩家名").press("Enter");
  await expect(modal.getByRole("alert")).toContainText("3–16");
  await modal.getByLabel("本地玩家名").fill("Steve");
  await modal.getByLabel("本地玩家名").press("Enter");
  await expect(modal).toHaveCount(0);
  const id = await page.evaluate(() => localStorage.getItem("account"));
  await page.getByRole("button", { name: "添加本地账号", exact: true }).click();
  await page.getByRole("dialog").getByLabel("本地玩家名").fill("Alex");
  await page.getByRole("dialog").getByLabel("本地玩家名").press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "首页", exact: true }).click();
  await page.getByRole("button", { name: "修改名字", exact: true }).click();
  const rename = page.getByRole("dialog", {
    name: "修改本地玩家名",
    exact: true,
  });
  await expect(rename).toContainText("UUID");
  await rename.getByLabel("本地玩家名").fill("Steve");
  await rename.getByLabel("本地玩家名").press("Enter");
  await expect(rename.getByRole("alert")).toContainText("同名");
  await expect(rename.getByRole("alert")).not.toContainText(
    "Error invoking remote method",
  );
  await rename.getByLabel("本地玩家名").fill("Notch");
  await page.setViewportSize({ width: 960, height: 760 });
  await page.screenshot({ path: evidence + "/offline-960.png" });
  await rename.getByLabel("本地玩家名").press("Enter");
  await expect(rename).toHaveCount(0);
  await expect(page.locator(".player-summary")).toContainText("Notch");
  const accounts = await page.evaluate(() =>
    window.launcher.invoke("accounts.list", undefined),
  );
  expect(accounts).toHaveLength(2);
  expect(accounts[0].id).toBe(id);
  expect(accounts[1].uuid).toBe("b50ad385829d3141a2167e7d7539ba7f");
  await page.getByRole("button", { name: "修改名字", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("homepage shows an interactive 3D preview for the selected local skin", async () => {
  await page.evaluate(async () => {
    const player = await window.launcher.invoke("accounts.addLocal", "SkinViewer");
    const texture = document.createElement("canvas");
    texture.width = texture.height = 64;
    const context = texture.getContext("2d")!;
    context.fillStyle = "#385d9c"; context.fillRect(0, 0, 64, 64);
    context.fillStyle = "#f3c9aa"; context.fillRect(8, 8, 8, 8); context.fillRect(40, 8, 8, 8);
    context.fillStyle = "#e9e4f4"; context.fillRect(20, 20, 8, 12);
    await window.launcher.invoke("accounts.skinLocal", { id: player.id, png: texture.toDataURL("image/png"), model: "classic" });
    localStorage.setItem("account", player.id);
    localStorage.setItem("accountSelection", JSON.stringify({ kind: "local", local: player.id }));
  });
  await page.reload();
  await page.waitForSelector(".home-intro");
  await expect(page.locator(".avatar-skin-3d")).toBeVisible();
  const avatarLayout = await page.evaluate(() => {
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON();
    return { canvas: rect(".avatar-skin-3d"), status: rect(".avatar-status"), player: rect(".player-avatar"), summary: rect(".player-summary"), info: rect(".player-info"), actions: rect(".account-actions"), card: rect(".home-account") };
  });
  expect(avatarLayout.status.top - avatarLayout.canvas.bottom, JSON.stringify(avatarLayout)).toBeLessThan(20);
  expect(avatarLayout.summary.height, JSON.stringify(avatarLayout)).toBeLessThan(120);
  expect(avatarLayout.actions.top - avatarLayout.summary.bottom, JSON.stringify(avatarLayout)).toBeLessThan(50);
  expect(avatarLayout.card.height, JSON.stringify(avatarLayout)).toBeLessThan(300);
  await expect(page.locator(".avatar-skin-3d")).toHaveAttribute("aria-label", "SkinViewer 的 3D Minecraft 皮肤预览，可拖动旋转");
  await expect(page.locator(".avatar-status")).toContainText("拖动旋转");
  await page.screenshot({ path: evidence + "/homepage-3d-skin.png" });
});
test("accounts without a skin show the Steve default avatar", async () => {
  await page.evaluate(async () => {
    const player = await window.launcher.invoke("accounts.addLocal", "StevePlayer");
    localStorage.setItem("account", player.id);
    localStorage.setItem("accountSelection", JSON.stringify({ kind: "local", local: player.id }));
  });
  await page.reload();
  await page.waitForSelector(".home-intro");
  await expect(page.locator(".avatar-head")).toBeVisible();
  await expect(page.locator(".avatar-head")).toHaveAttribute("aria-label", "StevePlayer 的 Steve 默认头像");
  await expect(page.locator(".avatar-status")).toHaveText("Steve 头像");
  await expect(page.locator(".avatar-skin-3d")).toBeHidden();
});
async function fixture() {
  await app.evaluate((_e, cwd) => {
    const req = (process as any).mainModule.require.bind(
      (process as any).mainModule,
    );
    const Router = req(
      req("node:path").join(cwd, "dist/main/ipc.js"),
    ).CommandRouter;
    const original = Router.prototype.invoke;
    const f: any = ((globalThis as any).accountsFixture = {
      calls: [],
      mode: "pending",
      hold: false,
      generation: 0,
    });
    Router.prototype.invoke = async function (command: string, payload: any) {
      f.calls.push({ command, payload });
      if (command === "accounts.beginMicrosoftLogin") {
        if (f.beginError) throw Error(f.beginError);
        if (f.missingClient) throw Error("请配置有效微软客户端 ID");
        if (f.hold) await new Promise((r) => (f.release = r));
        return {
          loginId: "fixture-session-" + ++f.generation,
          userCode: "ABCD-EFGH",
          verificationUri: "https://www.microsoft.com/devicelogin",
          expiresAt: Date.now() + 900000,
          interval: 0.02,
        };
      }
      if (command === "accounts.pollMicrosoftLogin") {
        if (f.holdPoll) await new Promise((r) => (f.releasePoll = r));
        if (f.mode === "completed") {
          f.account = {
            id: "microsoft:" + "a".repeat(32),
            uuid: "a".repeat(32),
            name: "MicrosoftFixture",
            kind: "microsoft",
            status: "ready",
          };
          return { status: "completed", account: f.account };
        }
        if (f.mode === "failed") return { status: "failed", code: f.code, diagnostic:f.diagnostic, clientMatch:f.clientMatch };
        return f.mode === "pending"
          ? { status: "pending", interval: 0.02 }
          : { status: f.mode };
      }
      if (command === "accounts.list" && f.account)
        return [...await original.call(this, command, payload), f.account];
      if (command === "accounts.appearance" && payload === f.account?.id)
        return { accountId: payload, source: "default", reason: "missing" };
      if (command === "accounts.copyRegistrationReport") return;
      if (command === "accounts.copyUserCode") {
        if (f.copyFail) throw Error("clipboard fixture failure");
        return;
      }
      if (command === "app.openVerification") {
        if (f.openFail) throw Error("browser fixture failure");
        return;
      }
      if (command === "accounts.cancelMicrosoftLogin") return;
      if (command === "accounts.addLocal" && f.unreadableVault) {
        f.unreadableVault = false;
        throw Error("账户保险库无法读取：系统加密数据无法解密或数据格式损坏");
      }
      if (command === "accounts.recoverUnreadableVault") {
        f.calls.push({ command, payload });
        return { backupName: "accounts.vault.unreadable-test.bak" };
      }
      if (command === "accounts.addLocal" && f.holdLocal)
        await new Promise((r) => (f.releaseLocal = r));
      return original.call(this, command, payload);
    };
  }, process.cwd());
}
test("unreadable account vault offers an explicit backup and resumes local account creation", async () => {
  await fixture();
  await app.evaluate(() => ((globalThis as any).accountsFixture.unreadableVault = true));
  await page.getByRole("button", { name: "登录 / 添加账号 →", exact: true }).click();
  await page.getByRole("button", { name: "添加本地账号", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "添加本地账号", exact: true });
  await modal.getByLabel("本地玩家名").fill("beizi");
  await modal.getByLabel("本地玩家名").press("Enter");
  await expect(modal.getByRole("alert")).toContainText("系统加密数据无法解密");
  await expect(modal).toContainText("旧账号凭据无法由当前系统解密");
  await modal.getByRole("button", { name: "备份旧账号库并继续", exact: true }).click();
  await expect(modal).toHaveCount(0);
  expect(await app.evaluate(() => (globalThis as any).accountsFixture.calls.some((c: any) => c.command === "accounts.recoverUnreadableVault"))).toBe(true);
  await expect.poll(() => page.evaluate(async () => (await window.launcher.invoke("accounts.list", undefined)).some(account => account.name === "beizi"))).toBe(true);
});
test("home Microsoft login opens one verification page per attempt and cancels the pending session", async () => {
  await fixture();
  await page.getByRole("radio", { name: "微软正版", exact: true }).click();
  await page.getByRole("button", { name: "登录 Microsoft", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "登录 Microsoft", exact: true });
  await expect(modal.locator(".device-code")).toHaveText("ABCD-EFGH");
  await expect(modal.getByLabel("Microsoft 客户端 ID")).toHaveCount(0);
  await expect(modal).not.toContainText("PCL");
  await expect.poll(() => app.evaluate(() =>
    (globalThis as any).accountsFixture.calls.filter((c: any) => c.command === "accounts.pollMicrosoftLogin").length,
  )).toBeGreaterThanOrEqual(2);
  const calls = await app.evaluate(() => (globalThis as any).accountsFixture.calls);
  expect(calls.filter((c: any) => c.command === "app.openVerification")).toEqual([
    { command: "app.openVerification", payload: "https://www.microsoft.com/devicelogin" },
  ]);
  expect(calls.filter((c: any) => c.command === "accounts.copyUserCode")).toEqual([
    { command: "accounts.copyUserCode", payload: "ABCD-EFGH" },
  ]);
  await modal.getByRole("button", { name: "取消登录", exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect.poll(() => app.evaluate(() =>
    (globalThis as any).accountsFixture.calls.filter((c: any) => c.command === "accounts.cancelMicrosoftLogin"),
  )).toEqual([{ command: "accounts.cancelMicrosoftLogin", payload: "fixture-session-1" }]);
  expect(await page.evaluate(() => localStorage.getItem("account"))).toBeNull();
});
test("Microsoft error reasons are actionable and retry starts a fresh session", async () => {
  await fixture();
  await page.getByRole("radio", { name: "微软正版", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "登录 Microsoft", exact: true });
  let action = page.getByRole("button", { name: "登录 Microsoft", exact: true });
  const cases = [
    ["xbox_profile", "创建 Xbox 玩家档案"],
    ["xbox_family", "Xbox 家庭设置"],
    ["xbox_region", "地区暂不支持"],
    ["access_restricted", "身份服务拒绝"],
    ["app_registration", "Minecraft 未认可"],
    ["unexpected_page", "网络拦截"],
    ["rate_limited", "过于频繁"],
    ["xbox_terms", "最新服务条款"],
    ["xbox_age", "年龄验证"],
    ["missing_profile", "尚未创建 Minecraft Java 版角色"],
    ["network_error", "认证网络请求失败"],
    ["invalid_client", "登录应用配置无效"],
    ["session_error", "登录会话无效"],
  ] as const;
  for (const [code, text] of cases) {
    await app.evaluate((_e, reason) => {
      const f = (globalThis as any).accountsFixture;
      f.mode = "failed";
      f.code = reason;
      f.clientMatch = reason === "app_registration" ? "same" : undefined;
      f.diagnostic = reason === "app_registration" ? "Minecraft 登录 · HTTP 403 · Invalid app registration" : undefined;
    }, code);
    await action.click();
    await expect(modal.getByRole("status")).toContainText(text);
    if (code === "app_registration") {
      await expect(modal).toContainText("Minecraft 登录 · HTTP 403 · Invalid app registration");
      await expect(modal).toContainText("清空设置不会更换应用");
      await expect(modal).not.toContainText("清空自定义客户端 ID");
      await modal.getByRole("button",{name:"复制脱敏信息"}).click();
      await expect(modal).toContainText("已复制失败时间");
    } else {
      await expect(modal.locator(".login-diagnostic")).toHaveCount(0);
      await expect(modal.locator(".copy-login-report")).toHaveCount(0);
    }
    await expect(modal.locator(".device-code")).toHaveCount(0);
    await expect(modal).not.toContainText("PCL");
    action = modal.getByRole("button", { name: "重试登录", exact: true });
    await expect(action).toBeVisible();
  }
  expect(await app.evaluate(() => (globalThis as any).accountsFixture.generation)).toBe(cases.length);
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
});
test("Microsoft begin error does not ask for a client ID when the failure is unrelated", async () => {
  await fixture();
  await app.evaluate(() => ((globalThis as any).accountsFixture.beginError = "系统凭据加密不可用"));
  await page.getByRole("radio", { name: "微软正版", exact: true }).click();
  await page.getByRole("button", { name: "登录 Microsoft", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "登录 Microsoft", exact: true });
  await expect(modal).toContainText("系统凭据加密不可用");
  await expect(modal.getByLabel("Microsoft 客户端 ID")).toHaveCount(0);
  await expect(modal.getByRole("button", { name: "重试登录", exact: true })).toBeVisible();
  expect(await app.evaluate(() => (globalThis as any).accountsFixture.calls.some(
    (c: any) => c.command === "app.openVerification" || c.command === "accounts.copyUserCode",
  ))).toBe(false);
});
test("Microsoft immediate pending, automatic copy/open, failures, retry and persisted success", async () => {
  await fixture();
  await page
    .getByRole("button", { name: "登录 / 添加账号 →", exact: true })
    .click();
  await app.evaluate(() => {
    const f = (globalThis as any).accountsFixture;
    f.hold = true;
    f.openFail = true;
    f.copyFail = true;
  });
  await page
    .getByRole("button", { name: "登录 Microsoft", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "登录 Microsoft",
    exact: true,
  });
  await expect(modal).toContainText("正在");
  await expect.poll(() => app.evaluate(() => typeof (globalThis as any).accountsFixture.release)).toBe("function");
  await app.evaluate(() => {
    const f = (globalThis as any).accountsFixture;
    f.hold = false;
    f.release();
  });
  await expect(modal).toContainText("ABCD-EFGH");
  await expect(modal).toContainText("复制失败");
  await expect(modal).toContainText("打开失败");
  await app.evaluate(() => {
    const f = (globalThis as any).accountsFixture;
    f.openFail = false;
    f.copyFail = false;
  });
  await modal.getByRole("button", { name: "复制代码", exact: true }).click();
  await modal
    .getByRole("button", { name: "重新打开验证页面", exact: true })
    .click();
  await expect(modal).toContainText("代码已复制");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: evidence + "/microsoft-1280.png" });
  await app.evaluate(
    () => ((globalThis as any).accountsFixture.mode = "declined"),
  );
  await expect(modal).toContainText("已拒绝");
  await expect(modal.locator(".device-code")).toHaveCount(0);
  await app.evaluate(
    () => ((globalThis as any).accountsFixture.mode = "pending"),
  );
  await modal.getByRole("button", { name: "重试登录", exact: true }).click();
  await expect(modal.locator(".device-code")).toHaveText("ABCD-EFGH");
  await app.evaluate(
    () => ((globalThis as any).accountsFixture.mode = "completed"),
  );
  await expect(modal).toHaveCount(0);
  const selected = await page.evaluate(() => localStorage.getItem("account"));
  const accounts = await page.evaluate(() =>
    window.launcher.invoke("accounts.list", undefined),
  );
  expect(accounts.find((a) => a.id === selected)).toMatchObject({
    kind: "microsoft",
    name: "MicrosoftFixture",
  });
  await page.reload();
  await expect(page.locator(".player-summary")).toContainText("MicrosoftFixture");
  await expect(page.getByRole("radio", { name: "微软正版", exact: true })).toHaveAttribute("aria-checked", "true");
});
test("missing client can be configured and late closed begin never opens browser or selects", async () => {
  await fixture();
  await app.evaluate(() => ((globalThis as any).accountsFixture.missingClient = true));
  await page
    .getByRole("button", { name: "登录 / 添加账号 →", exact: true })
    .click();
  await page
    .getByRole("button", { name: "登录 Microsoft", exact: true })
    .click();
  const modal = page.getByRole("dialog", { name: "登录 Microsoft", exact: true });
  await expect(modal.getByLabel("Microsoft 客户端 ID")).toBeVisible();
  await app.evaluate(() => {
    const f = (globalThis as any).accountsFixture;
    f.missingClient = false;
    f.hold = true;
  });
  await modal
    .getByLabel("Microsoft 客户端 ID")
    .fill("12345678-1234-1234-1234-123456789abc");
  await modal.getByRole("button", { name: "保存并重试", exact: true }).click();
  await expect.poll(() => app.evaluate(() => typeof (globalThis as any).accountsFixture.release)).toBe("function");
  await modal.getByRole("button", { name: "关闭", exact: true }).click();
  await app.evaluate(() => (globalThis as any).accountsFixture.release());
  await expect
    .poll(() =>
      app.evaluate(
        () =>
          (globalThis as any).accountsFixture.calls.filter(
            (c: any) => c.command === "accounts.cancelMicrosoftLogin",
          ).length,
      ),
    )
    .toBe(1);
  expect(
    await app.evaluate(
      () =>
        (globalThis as any).accountsFixture.calls.filter((c: any) =>
          ["app.openVerification", "accounts.copyUserCode"].includes(c.command),
        ).length,
    ),
  ).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("account"))).toBeNull();
});

for (const outcome of ["expired", "unlicensed", "cancelled"] as const)
  test(`Microsoft ${outcome} remains readable and retryable`, async () => {
    await fixture();
    await app.evaluate(
      (_e, value) => ((globalThis as any).accountsFixture.mode = value),
      outcome,
    );
    await page
      .getByRole("button", { name: "登录 / 添加账号 →", exact: true })
      .click();
    await page
      .getByRole("button", { name: "登录 Microsoft", exact: true })
      .click();
    const modal = page.getByRole("dialog", {
      name: "登录 Microsoft",
      exact: true,
    });
    await expect(modal).toContainText(
      outcome === "expired"
        ? "已过期"
        : outcome === "unlicensed"
          ? "没有 Minecraft"
          : "已取消",
    );
    await expect(
      modal.getByRole("button", { name: "重试登录", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);
  });
test("duplicate Microsoft action creates one pending session and navigation cancels late response", async () => {
  await fixture();
  await app.evaluate(() => ((globalThis as any).accountsFixture.hold = true));
  await page
    .getByRole("button", { name: "登录 / 添加账号 →", exact: true })
    .click();
  await page
    .getByRole("button", { name: "登录 Microsoft", exact: true })
    .evaluate((node: HTMLButtonElement) => {
      node.click();
      node.click();
      node.click();
    });
  await expect(
    page.getByRole("dialog", { name: "登录 Microsoft", exact: true }),
  ).toBeVisible();
  await expect.poll(
    () => app.evaluate(
      () =>
        (globalThis as any).accountsFixture.calls.filter(
          (c: any) => c.command === "accounts.beginMicrosoftLogin",
        ).length,
    ),
  ).toBe(1);
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("navigate", { detail: "home" })),
  );
  await app.evaluate(() => (globalThis as any).accountsFixture.release());
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(() =>
      app.evaluate(
        () =>
          (globalThis as any).accountsFixture.calls.filter(
            (c: any) => c.command === "accounts.cancelMicrosoftLogin",
          ).length,
      ),
    )
    .toBe(1);
  expect(
    await app.evaluate(
      () =>
        (globalThis as any).accountsFixture.calls.filter((c: any) =>
          [
            "app.openVerification",
            "accounts.copyUserCode",
            "accounts.pollMicrosoftLogin",
          ].includes(c.command),
        ).length,
    ),
  ).toBe(0);
});
test("late completed poll after navigation never selects an account", async () => {
  await fixture();
  await app.evaluate(() => {
    const f = (globalThis as any).accountsFixture;
    f.holdPoll = true;
    f.mode = "completed";
  });
  await page
    .getByRole("button", { name: "登录 / 添加账号 →", exact: true })
    .click();
  await page
    .getByRole("button", { name: "登录 Microsoft", exact: true })
    .click();
  await expect
    .poll(() =>
      app.evaluate(
        () => typeof (globalThis as any).accountsFixture.releasePoll,
      ),
    )
    .toBe("function");
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("navigate", { detail: "home" })),
  );
  await app.evaluate(() => (globalThis as any).accountsFixture.releasePoll());
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The fixture delivers a completed account after cancellation, deliberately ignoring the real service's cancellation barrier.
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await window.launcher.invoke("accounts.list", undefined)).length,
      ),
    )
    .toBe(1);
  expect(await page.evaluate(() => localStorage.getItem("account"))).toBeNull();
});
test("offline pending submit guard, duplicate reuse, select and remove preserve other identities", async () => {
  await fixture();
  await app.evaluate(
    () => ((globalThis as any).accountsFixture.holdLocal = true),
  );
  await page
    .getByRole("button", { name: "登录 / 添加账号 →", exact: true })
    .click();
  await page.getByRole("button", { name: "添加本地账号", exact: true }).click();
  let modal = page.getByRole("dialog");
  await modal.getByLabel("本地玩家名").fill("Steve");
  await modal
    .getByRole("button", { name: "保存", exact: true })
    .evaluate((node: HTMLButtonElement) => {
      node.click();
      node.click();
    });
  await modal.getByLabel("本地玩家名").press("Enter");
  await expect(
    modal.getByRole("button", { name: "保存", exact: true }),
  ).toBeDisabled();
  expect(
    await app.evaluate(
      () =>
        (globalThis as any).accountsFixture.calls.filter(
          (c: any) => c.command === "accounts.addLocal",
        ).length,
    ),
  ).toBe(1);
  await app.evaluate(() => {
    const f = (globalThis as any).accountsFixture;
    f.holdLocal = false;
    f.releaseLocal();
  });
  await expect(modal).toHaveCount(0);
  for (const name of ["Steve", "Alex"]) {
    await page
      .getByRole("button", { name: "添加本地账号", exact: true })
      .click();
    modal = page.getByRole("dialog");
    await modal.getByLabel("本地玩家名").fill(name);
    await modal.getByLabel("本地玩家名").press("Enter");
    await expect(modal).toHaveCount(0);
  }
  expect(
    await page.evaluate(
      async () =>
        (await window.launcher.invoke("accounts.list", undefined)).length,
    ),
  ).toBe(2);
  const row = page
    .locator(".version-row")
    .filter({ has: page.getByText("Steve", { exact: true }) });
  await row.getByRole("button", { name: "选择", exact: true }).click();
  await expect(
    row.getByRole("button", { name: "已选择", exact: true }),
  ).toBeVisible();
  await row.getByRole("button", { name: "移除", exact: true }).click();
  await expect(row).toHaveCount(0);
  const remaining = await page.evaluate(() =>
    window.launcher.invoke("accounts.list", undefined),
  );
  expect(remaining.map((a) => a.name)).toEqual(["Alex"]);
  expect(await page.evaluate(() => localStorage.getItem("account"))).toBe(
    remaining[0].id,
  );
});

test('inline client configuration synchronizes advanced save without losing directory draft', async () => {
  await fixture();
  await app.evaluate(() => ((globalThis as any).accountsFixture.missingClient = true));
  const clientId = '12345678-1234-1234-1234-123456789abc';
  await page.getByRole('button', { name: '登录 / 添加账号 →', exact: true }).click();
  const advanced = page.locator('details.account-advanced');
  await advanced.locator('summary').click();
  const installation = page.locator('section').filter({ has: page.getByRole('heading', { name: '游戏安装目录', exact: true }) });
  await expect(advanced.getByLabel('Microsoft 客户端 ID', { exact: true })).toHaveValue('');
  const directoryDraft = 'E:\\UnsavedAccountRegressionDraft';
  await installation.getByLabel('新游戏安装目录（留空使用应用数据目录）').fill(directoryDraft);
  await page.getByRole('button', { name: '登录 Microsoft', exact: true }).click();
  const modal = page.getByRole('dialog', { name: '登录 Microsoft', exact: true });
  await expect(modal.getByLabel('Microsoft 客户端 ID', { exact: true })).toBeVisible();
  await app.evaluate(() => ((globalThis as any).accountsFixture.missingClient = false));
  await modal.getByLabel('Microsoft 客户端 ID', { exact: true }).fill(clientId);
  await modal.getByRole('button', { name: '保存并重试', exact: true }).click();
  await expect(modal).toContainText('ABCD-EFGH');
  await modal.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(advanced.getByLabel('Microsoft 客户端 ID', { exact: true })).toHaveValue(clientId);
  await expect(installation.getByLabel('新游戏安装目录（留空使用应用数据目录）')).toHaveValue(directoryDraft);
  await advanced.getByRole('button', { name: '保存客户端 ID', exact: true }).click();
  const saved = await page.evaluate(() => window.launcher.invoke('settings.read', undefined));
  expect(saved.microsoftClientId).toBe(clientId);
  expect(saved.gameDirectory).toBe('');
  await advanced.getByLabel('Microsoft 客户端 ID', { exact: true }).fill('');
  await advanced.getByRole('button', { name: '保存客户端 ID', exact: true }).click();
  await expect.poll(() => page.evaluate(async () => (await window.launcher.invoke('settings.read', undefined)).microsoftClientId)).toBe('');
  await expect(installation.getByLabel('新游戏安装目录（留空使用应用数据目录）')).toHaveValue(directoryDraft);
});
test('skin workbench labels local customization honestly and offers model selection',async()=>{
 await page.getByRole('button',{name:'登录 / 添加账号 →',exact:true}).click();
 await page.getByRole('button',{name:'添加本地账号',exact:true}).click();
 await page.getByLabel('本地玩家名').fill('Alex');await page.getByLabel('本地玩家名').press('Enter');
 await page.evaluate(async()=>{const [player]=await window.launcher.invoke('accounts.list',undefined);const texture=document.createElement('canvas');texture.width=texture.height=64;const context=texture.getContext('2d')!;context.fillStyle='#4266a5';context.fillRect(0,0,64,64);context.fillStyle='#f3c9aa';context.fillRect(8,8,8,8);context.fillRect(40,8,8,8);await window.launcher.invoke('accounts.skinLocal',{id:player.id,png:texture.toDataURL('image/png'),model:'classic'});});
 await page.getByRole('button',{name:'皮肤管理',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'皮肤管理 · Alex'});
 await expect(modal).toContainText('不会改变原版 Minecraft 的游戏内皮肤');
 await expect(modal.locator('.skin-model-preview')).toBeVisible();
 await expect(modal.getByText('3D 预览 · 拖动旋转')).toBeVisible();
 expect(await modal.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await expect(modal.getByLabel('角色模型')).toHaveValue('classic');
 await page.screenshot({path:evidence+'/skin-workbench-3d.png'});
 await modal.getByLabel('角色模型').selectOption('slim');
 await expect(modal.getByRole('button',{name:'应用启动器头像'})).toBeDisabled();
});
