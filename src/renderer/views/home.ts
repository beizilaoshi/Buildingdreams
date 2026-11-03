import {
  api,
  state,
  selected,
  account,
  e,
  button,
  go,
  notify,
  heading,
  refresh,
} from "../ui";
import { choice } from "../components/choice";
export function home() {
  const node = e("div", "home-page");
  const intro = heading("首页", "准备好，向下一个世界出发。");
  intro.classList.add("home-intro");
  node.append(intro);
  const workspace = e("div", "home-lower");
  const launch = e("section", "glass launch-panel");
  const item = selected();
  launch.append(
    e("p", "eyebrow", "MINECRAFT"),
    e("h2", "", item?.name ?? "创建你的第一个世界"),
    e(
      "p",
      "muted",
      item
        ? `Minecraft ${item.minecraft} · ${item.loader?.kind ?? "原版"} · ${item.memoryMb} MB`
        : "安装新版本，或导入已有的游戏目录。",
    ),
  );
  if (item) {
    launch.append(
      e(
        "p",
        "launch-status",
        item.status === "ready" ? "● 已就绪，可以启动" : "● 需要检查游戏文件",
      ),
    );
  }
  const actions = e("div", "row");
  actions.append(
    button(
      item ? "启动游戏" : "安装游戏",
      async () => {
        if (!item) {
          go("download");
          return;
        }
        const identity = account();
        if (!identity) {
          notify("请先在设置中添加或登录账号");
          go("settings");
          return;
        }
        await api("launch.start", {
          instanceId: item.id,
          accountId: identity.id,
        });
        notify("游戏进程已启动");
      },
      "primary launch-button",
    ),
    button("管理游戏库", () => go("library"), "quiet"),
  );
  launch.append(actions);
  const aside = e("aside", "glass home-aside");
  aside.append(
    e("p", "eyebrow", "账号与运行环境"),
    e("h3", "", account()?.name ?? "添加玩家身份"),
    e(
      "p",
      "muted",
      account()?.kind === "microsoft"
        ? "Microsoft · 正版账号"
        : account()
          ? "本地身份"
          : "登录 Microsoft 或添加本地账号",
    ),
  );
  if (state.accounts.length > 1) {
    const picker = choice(
      state.accounts.map((x) => [x.id, x.name]),
      account()?.id,
    );
    picker.setAttribute("aria-label", "当前账号");
    picker.onchange = () => {
      state.accountId = picker.value;
      localStorage.setItem("account", picker.value);
      go("home");
    };
    aside.append(picker);
  }
  aside.append(
    e(
      "p",
      "muted runtime-summary",
      `运行内存 · ${item?.memoryMb ?? state.settings.memoryMb} MB`,
    ),
    button("账号与运行环境 →", () => go("settings"), "text-button"),
  );
  workspace.append(launch, aside);
  node.append(workspace);
  const section = e("section", "home-games");
  section.append(
    e("h2", "section-title", state.instances.length ? "可用游戏" : "开始使用"),
  );
  const cards = e("div", "home-card-grid");
  if (state.instances.length) {
    for (const instance of state.instances.slice(0, 6)) {
      const card = button(
        "",
        () => {
          state.instanceId = instance.id;
          localStorage.setItem("instance", instance.id);
          go("home");
        },
        "glass home-game-card",
      );
      card.setAttribute("aria-pressed", String(selected()?.id === instance.id));
      card.append(
        e("span", "badge", instance.loader?.kind ?? "原版"),
        e("h3", "", instance.name),
        e("p", "muted", `Minecraft ${instance.minecraft}`),
      );
      cards.append(card);
    }
  } else {
    for (const [title, description, action] of [
      ["安装 Minecraft", "选择 Minecraft 与加载器版本", () => go("download")],
      [
        "导入游戏目录",
        "保留已有世界与游戏文件",
        async () => {
          const path = await api("dialog.choose", "game");
          if (path) {
            await api("instances.import", path);
            await refresh();
            go("home");
          }
        },
      ],
      ["添加账号", "管理 Microsoft 与本地身份", () => go("settings")],
    ] as const) {
      const card = button("", action, "glass home-game-card");
      card.append(e("h3", "", title), e("p", "muted", description));
      cards.append(card);
    }
  }
  section.append(cards);
  node.append(section);
  const shortcuts = e("div", "row home-shortcuts");
  shortcuts.append(
    button("管理模组", () => go("mods"), "quiet"),
    button("导入或导出整合包", () => go("packs"), "quiet"),
    button("调整外观", () => go("personalize"), "quiet"),
  );
  node.append(shortcuts);
  return node;
}
