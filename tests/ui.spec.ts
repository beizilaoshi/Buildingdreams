import { test, expect, _electron as electron } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("real imported-data mapping, explicit export checklist, IPC exclusions and exit details", async () => {
  const data = await mkdtemp(join(tmpdir(), "zhumeng-final-ui-"));
  const { mkdir, writeFile, readFile } = await import("node:fs/promises");
  const root = join(data, "minecraft"),
    mapped = join(data, "mapped"),
    output = join(data, "selected.mrpack");
  for (const dir of ["versions/existing", "saves/World", "mods"])
    await mkdir(join(root, dir), { recursive: true });
  await writeFile(
    join(root, "versions/existing/existing.json"),
    JSON.stringify({
      id: "existing",
      mainClass: "Main",
      libraries: [],
      minecraftArguments: "",
    }),
  );
  await writeFile(join(root, "saves/World/level.dat"), "existing world");
  await writeFile(join(root, "mods/local.jar"), "existing mod");
  await mkdir(join(mapped, "config"), { recursive: true });
  await writeFile(join(mapped, "config/safe.txt"), "safe override");
  await writeFile(join(mapped, "config/service.json"), "private content");
  await writeFile(join(mapped, "config/token.json"), "secret");
  const app = await electron.launch({
    args: ["."],
    env: { ...process.env, ZHUMENG_DATA_DIR: data },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector(".home-intro");
    await page.keyboard.press("Escape");
    await app.evaluate(
      ({ dialog }, paths) => {
        let index = 0;
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [paths[index++]],
        });
      },
      [root, mapped],
    );
    await page.getByRole("button", { name: "游戏库", exact: true }).click();
    await page
      .getByRole("button", { name: "导入游戏目录", exact: true })
      .click();
    await expect(page.locator(".game-data-path")).toContainText(root);
    const [item] = await page.evaluate(() =>
      window.launcher.invoke("instances.list", undefined),
    );
    expect(
      await page.evaluate(
        (id) => window.launcher.invoke("mods.list", id),
        item.id,
      ),
    ).toMatchObject([{ fileName: "local.jar" }]);
    await page
      .getByRole("button", { name: "更改数据目录", exact: true })
      .click();
    await expect(page.locator(".game-data-path")).toContainText(mapped);
    expect(
      (
        await page.evaluate(
          (path) => window.launcher.invoke("instances.import", path),
          root,
        )
      )[0].gameDir,
    ).toBe(mapped);
    expect(await readFile(join(root, "saves/World/level.dat"), "utf8")).toBe(
      "existing world",
    );
    await app.evaluate(
      ({}, modulePath) => {
        const { LaunchService } = (process as any).mainModule.require(
          modulePath,
        );
        LaunchService.prototype.logs = () => [
          { time: Date.now(), type: "exit", code: 0, signal: null },
          { time: Date.now(), type: "exit", code: 7, signal: "SIGTERM" },
        ];
      },
      join(process.cwd(), "dist/main/services/launch.js"),
    );
    await page.getByRole("button", { name: "日志", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText(
      "游戏正常退出 · 退出码 0 · 信号 无",
    );
    await expect(page.getByRole("dialog")).toContainText(
      "游戏异常退出 · 退出码 7 · 信号 SIGTERM",
    );
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "整合包", exact: true }).click();
    const safe = page.getByRole("checkbox", {
      name: "config/safe.txt",
      exact: true,
    });
    const privateFile = page.getByRole("checkbox", {
      name: "config/service.json",
      exact: true,
    });
    await expect(safe).not.toBeChecked();
    await expect(privateFile).not.toBeChecked();
    await expect(
      page.getByRole("checkbox", { name: "config/token.json", exact: true }),
    ).toHaveCount(0);
    await safe.check();
    await app.evaluate(({ dialog }, path) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: path });
    }, output);
    await page.getByRole("button", { name: "导出整合包", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await page.evaluate(() =>
              window.launcher.invoke("tasks.list", undefined),
            )
          ).at(-1)?.status,
      )
      .toBe("completed");
    const { readArchive } = await import("../src/main/services/archive");
    const zip = await readArchive(output);
    try {
      expect(zip.entries.map((entry) => entry.fileName)).toEqual([
        "modrinth.index.json",
        "overrides/config/safe.txt",
      ]);
    } finally {
      zip.close();
    }
    const rejected = await page.evaluate(
      async ({ id, output }) => {
        try {
          await window.launcher.invoke("packs.export", {
            instanceId: id,
            destination: output,
            options: { overridePaths: "config/safe.txt" as any },
          });
          return false;
        } catch {
          return true;
        }
      },
      { id: item.id, output },
    );
    expect(rejected).toBe(true);
    await page.screenshot({
      path: ".superpowers/sdd/2026-11-03-zhumeng-launcher/final-fix-export.png",
    });
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});

test("real Electron empty library, keyboard opening skip, settings and identity persist", async () => {
  const data = await mkdtemp(join(tmpdir(), "zhumeng-ui-"));
  const start = () =>
    electron.launch({
      args: ["."],
      env: { ...process.env, ZHUMENG_DATA_DIR: data },
    });
  let app = await start();
  try {
    let page = await app.firstWindow();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "安装游戏", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "个性化", exact: true }).click();
    await page.getByLabel("主题", { exact: true }).selectOption("light");
    await page.getByLabel("减少动态效果", { exact: true }).check();
    await page.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByLabel("本地玩家名").fill("Dreamer");
    await page
      .getByRole("button", { name: "添加本地账号", exact: true })
      .click();
    await expect(
      page.getByText("Dreamer", { exact: true }).first(),
    ).toBeVisible();
    await app.close();
    app = await start();
    page = await app.firstWindow();
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: "个性化", exact: true }).click();
    await expect(
      page.getByLabel("减少动态效果", { exact: true }),
    ).toBeChecked();
    await page.getByRole("button", { name: "设置", exact: true }).click();
    await expect(
      page.getByText("Dreamer", { exact: true }).first(),
    ).toBeVisible();
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});

test("real IPC imports an invalid game fixture and displays launch preflight error", async () => {
  const data = await mkdtemp(join(tmpdir(), "zhumeng-import-"));
  const root = join(data, "minecraft");
  const { mkdir, writeFile } = await import("node:fs/promises");
  await mkdir(join(root, "versions", "broken"), { recursive: true });
  await writeFile(
    join(root, "versions", "broken", "broken.json"),
    JSON.stringify({ id: "broken", inheritsFrom: "missing" }),
  );
  const app = await electron.launch({
    args: ["."],
    env: { ...process.env, ZHUMENG_DATA_DIR: data },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector(".home-intro");
    await page.keyboard.press("Escape");
    await app.evaluate(({ dialog }, root) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [root],
      });
    }, root);
    await page.getByRole("button", { name: "游戏库", exact: true }).click();
    await page
      .getByRole("button", { name: "导入游戏目录", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "broken", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByLabel("本地玩家名").fill("Tester");
    await page
      .getByRole("button", { name: "添加本地账号", exact: true })
      .click();
    await expect(
      page.getByText("Tester", { exact: true }).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "首页", exact: true }).click();
    await page.getByRole("button", { name: "启动游戏", exact: true }).click();
    await expect(page.locator("#toasts")).toContainText(
      /missing|找不到|ENOENT/,
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});

test("real pack inspection exposes missing CurseForge files and hashes supplied mapping", async () => {
  const data = await mkdtemp(join(tmpdir(), "zhumeng-pack-ui-"));
  const file = join(data, "fixture.zip");
  const supplied = join(data, "example.jar");
  const invalid = join(data, "invalid.zip");
  const { writeFile } = await import("node:fs/promises");
  await writeFile(supplied, "fixture-mod");
  await writeFile(invalid, "not a ZIP archive");
  const { ZipFile } = await import("yazl");
  const { createWriteStream } = await import("node:fs");
  const zip = new ZipFile();
  zip.addBuffer(
    Buffer.from(
      JSON.stringify({
        manifestType: "minecraftModpack",
        manifestVersion: 1,
        name: "Fixture Journey",
        version: "1",
        author: "Fixture",
        minecraft: { version: "1.20.1", modLoaders: [] },
        files: [{ projectID: 123, fileID: 456, required: true }],
        overrides: "overrides",
      }),
    ),
    "manifest.json",
  );
  await new Promise<void>((resolve, reject) => {
    zip.outputStream
      .pipe(createWriteStream(file))
      .on("close", resolve)
      .on("error", reject);
    zip.end();
  });
  const app = await electron.launch({
    args: ["."],
    env: { ...process.env, ZHUMENG_DATA_DIR: data },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector(".home-intro");
    await page.keyboard.press("Escape");
    await app.evaluate(
      ({ dialog }, paths) => {
        let call = 0;
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [paths[call++]],
        });
      },
      [file, supplied, invalid],
    );
    await page.getByRole("button", { name: "整合包", exact: true }).click();
    await page
      .getByRole("button", { name: "选择整合包文件", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Fixture Journey", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("项目 123 / 文件 456 · 尚未提供"),
    ).toBeVisible();
    await page.getByRole("button", { name: "选择并校验", exact: true }).click();
    await expect(page.getByText(/项目 123 \/ 文件 456 · 已校验/)).toBeVisible();
    await expect(
      page.getByLabel("临时 CurseForge API Key（不保存）"),
    ).toHaveValue("");
    await page
      .getByRole("button", { name: "选择整合包文件", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Fixture Journey", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "安装整合包", exact: true }),
    ).toHaveCount(0);
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});

test("real IPC installs a fixture version and filters Modrinth versions by compatibility", async () => {
  const data = await mkdtemp(join(tmpdir(), "zhumeng-install-ui-"));
  const app = await electron.launch({
    args: ["."],
    env: { ...process.env, ZHUMENG_DATA_DIR: data },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector(".home-intro");
    await page.keyboard.press("Escape");
    const { createHash } = await import("node:crypto");
    const bytes = "fixture jar";
    const hash = createHash("sha1").update(bytes).digest("hex");
    const index = JSON.stringify({ objects: {} });
    const profile = JSON.stringify({
      id: "1.fixture",
      type: "release",
      mainClass: "net.minecraft.client.main.Main",
      minecraftArguments: "",
      time: "2024-01-01T00:00:00Z",
      releaseTime: "2024-01-01T00:00:00Z",
      assets: "fixture",
      assetIndex: {
        id: "fixture",
        url: "https://fixture.invalid/index",
        sha1: createHash("sha1").update(index).digest("hex"),
        size: Buffer.byteLength(index),
      },
      downloads: {
        client: {
          url: "https://fixture.invalid/client",
          sha1: hash,
          size: bytes.length,
        },
      },
      libraries: [],
    });
    await app.evaluate(
      ({}, bodies) => {
        (globalThis as any).__requests = [];
        globalThis.fetch = async (url: any) => {
          const target = String(url);
          (globalThis as any).__requests.push(target);
          const response = (bodies as Record<string, string>)[target];
          if (response === undefined)
            throw new Error("Unexpected fixture URL " + target);
          return new Response(response, { status: 200 });
        };
      },
      {
        "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json":
          JSON.stringify({
            versions: [
              {
                id: "1.fixture",
                url: "https://fixture.invalid/version",
                type: "release",
              },
            ],
          }),
        "https://fixture.invalid/version": profile,
        "https://fixture.invalid/client": bytes,
        "https://fixture.invalid/index": index,
      },
    );
    await page.getByRole("button", { name: "安装游戏", exact: true }).click();
    await expect(page.getByLabel("Minecraft 版本")).toHaveValue("1.fixture");
    await page.getByLabel("游戏名称").fill("Fixture World");
    await page.getByRole("button", { name: "开始安装", exact: true }).click();
    await expect(page.getByText("已完成", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "游戏库", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Fixture World", exact: true }),
    ).toBeVisible();
    await app.evaluate(() => {
      globalThis.fetch = async (url: any) => {
        const target = String(url);
        (globalThis as any).__requests.push(target);
        return new Response(
          JSON.stringify(
            target.includes("/version")
              ? [
                  {
                    id: "version-fixture",
                    project_id: "project-fixture",
                    name: "Compatible release",
                    version_number: "1",
                    date_published: "2024-01-01",
                    game_versions: ["1.fixture"],
                    loaders: ["fabric"],
                    files: [],
                    dependencies: [],
                  },
                ]
              : {
                  hits: [
                    {
                      project_id: "project-fixture",
                      title: "A <safe> Mod",
                      description: "Fixture compatibility result",
                      downloads: 12,
                    },
                  ],
                  offset: 0,
                  limit: 12,
                  total_hits: 1,
                },
          ),
        );
      };
    });
    await page.getByRole("button", { name: "模组", exact: true }).click();
    await page.getByLabel("兼容加载器").selectOption("fabric");
    await page.getByLabel("搜索 Mod").fill("fixture");
    await page.getByRole("button", { name: "搜索", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "A <safe> Mod", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "选择版本", exact: true }).click();
    await expect(
      page.getByText("Compatible release · 1.fixture · fabric"),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const requests = await app.evaluate(
      () => (globalThis as any).__requests as string[],
    );
    expect(
      requests.some((x) =>
        decodeURIComponent(x).includes("versions:1.fixture"),
      ),
    ).toBe(true);
    expect(
      requests.some((x) => decodeURIComponent(x).includes("categories:fabric")),
    ).toBe(true);
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});

test("wallpaper import uses managed protocol and developer link remains constrained", async () => {
  const data = await mkdtemp(join(tmpdir(), "zhumeng-wall-ui-"));
  const { copyFile, readdir } = await import("node:fs/promises");
  const source = join(data, "source.png");
  await copyFile(
    join(process.cwd(), "public", "assets", "moonlake.png"),
    source,
  );
  const app = await electron.launch({
    args: ["."],
    env: { ...process.env, ZHUMENG_DATA_DIR: data },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector(".home-intro");
    await page.keyboard.press("Escape");
    await app.evaluate(({ dialog }, source) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [source],
      });
    }, source);
    await page.getByRole("button", { name: "个性化", exact: true }).click();
    await page
      .getByRole("button", { name: "导入本地壁纸", exact: true })
      .click();
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.documentElement.style.getPropertyValue("--wallpaper"),
        ),
      )
      .toContain("zhumeng-wallpaper://local/");
    const wallpaper = await page.evaluate(() =>
      window.launcher
        .invoke("settings.read", undefined)
        .then((x) => x.wallpaper),
    );
    expect(await readdir(join(data, "wallpapers"))).toHaveLength(1);
    await rm(source);
    expect(
      await page.evaluate(async (url) => {
        const image = new Image();
        image.src = url;
        try {
          await image.decode();
          return image.naturalWidth > 0;
        } catch {
          return false;
        }
      }, wallpaper),
    ).toBe(true);
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.getByLabel("主题", { exact: true }).selectOption("system");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute(
      "data-motion",
      "reduced",
    );
    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await app.evaluate(({ shell }) => {
      shell.openExternal = async (url) => {
        (globalThis as any).__opened = url;
      };
    });
    await page.getByRole("button", { name: "关于", exact: true }).click();
    await page
      .getByRole("button", { name: "GitHub · 杯艺宣 ↗", exact: true })
      .focus();
    await page.keyboard.press("Enter");
    expect(await app.evaluate(() => (globalThis as any).__opened)).toBe(
      "https://github.com/beizilaoshi",
    );
    await page
      .getByRole("button", { name: "查看第三方软件许可", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toContainText("MIT");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});

test("out-of-order loader responses cannot repopulate a superseded selection", async () => {
  const data = await mkdtemp(join(tmpdir(), "zhumeng-loader-race-"));
  const app = await electron.launch({
    args: ["."],
    env: { ...process.env, ZHUMENG_DATA_DIR: data },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector(".home-intro");
    await page.keyboard.press("Escape");
    await app.evaluate(() => {
      (globalThis as any).__loaderReplies = [];
      globalThis.fetch = async (url: any) => {
        const target = String(url);
        if (target.includes("version_manifest"))
          return new Response(
            JSON.stringify({
              versions: [
                { id: "1.20.1", url: "https://fixture.invalid/120" },
                { id: "1.21.1", url: "https://fixture.invalid/121" },
              ],
            }),
          );
        return new Promise<Response>((resolve) =>
          (globalThis as any).__loaderReplies.push((body: string) =>
            resolve(new Response(body)),
          ),
        );
      };
    });
    await page.getByRole("button", { name: "下载", exact: true }).click();
    await expect(page.getByLabel("Minecraft 版本")).toHaveValue("1.20.1");
    const kind = page.getByLabel("加载器", { exact: true });
    const versions = page.getByLabel("加载器版本", { exact: true });
    const install = page.getByRole("button", { name: "开始安装", exact: true });
    await kind.selectOption("forge");
    await expect(install).toBeDisabled();
    await kind.selectOption("fabric");
    await expect
      .poll(() =>
        app.evaluate(() => (globalThis as any).__loaderReplies.length),
      )
      .toBe(2);
    await app.evaluate(() =>
      (globalThis as any).__loaderReplies[1](
        JSON.stringify([{ loader: { version: "0.16.10", stable: true } }]),
      ),
    );
    await expect(versions).toHaveValue("0.16.10");
    await expect(install).toBeEnabled();
    await app.evaluate(() =>
      (globalThis as any).__loaderReplies[0](
        "<metadata><versioning><versions><version>1.20.1-47.3.0</version></versions></versioning></metadata>",
      ),
    );
    await expect(versions.locator("option")).toHaveCount(1);
    await expect(versions).toHaveValue("0.16.10");
    await page.getByLabel("Minecraft 版本").selectOption("1.21.1");
    await expect(install).toBeDisabled();
    await expect
      .poll(() =>
        app.evaluate(() => (globalThis as any).__loaderReplies.length),
      )
      .toBe(3);
    await kind.selectOption("");
    await expect(install).toBeEnabled();
    await app.evaluate(() =>
      (globalThis as any).__loaderReplies[2](
        JSON.stringify([{ loader: { version: "0.16.11", stable: true } }]),
      ),
    );
    await expect(versions.locator("option")).toHaveCount(0);
    await expect(versions).toHaveValue("");
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});

test("terminal device-login states dismiss through Close and Escape", async () => {
  const data = await mkdtemp(join(tmpdir(), "zhumeng-device-terminal-"));
  const app = await electron.launch({
    args: ["."],
    env: { ...process.env, ZHUMENG_DATA_DIR: data },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector(".home-intro");
    await page.keyboard.press("Escape");
    await page.evaluate(() =>
      window.launcher.invoke("settings.patch", {
        microsoftClientId: "11111111-2222-3333-4444-555555555555",
      }),
    );
    await app.evaluate(
      ({}, modulePath) => {
        const { MockAgent, setGlobalDispatcher } = (
          process as any
        ).mainModule.require(modulePath);
        const agent = new MockAgent();
        agent.disableNetConnect();
        const authority = agent.get("https://login.microsoftonline.com");
        authority
          .intercept({
            path: "/consumers/oauth2/v2.0/devicecode",
            method: "POST",
          })
          .reply(200, {
            user_code: "FIXTURE-CODE",
            device_code: "fixture-device",
            expires_in: 120,
            interval: 5,
          })
          .persist();
        authority
          .intercept({ path: "/consumers/oauth2/v2.0/token", method: "POST" })
          .reply(400, { error: "authorization_declined" })
          .persist();
        setGlobalDispatcher(agent);
      },
      join(process.cwd(), "node_modules", "undici", "index.js"),
    );
    await page.getByRole("button", { name: "设置", exact: true }).click();
    for (const action of ["close", "escape"]) {
      await page
        .getByRole("button", { name: "登录 Microsoft", exact: true })
        .click();
      const modal = page.getByRole("dialog");
      await expect(modal).toContainText("登录状态：declined", {
        timeout: 10000,
      });
      if (action === "close")
        await modal.getByRole("button", { name: "关闭", exact: true }).click();
      else await page.keyboard.press("Escape");
      await expect(modal).toHaveCount(0);
    }
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
