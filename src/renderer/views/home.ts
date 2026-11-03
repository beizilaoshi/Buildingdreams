import {
  api,
  state,
  selected,
  account,
  e,
  button,
  select,
  go,
  notify,
} from "../ui";
export function home() {
  const node = e("div", "home-page");
  const intro = e("div", "home-intro");
  intro.append(
    e("p", "eyebrow", "ZHUMENG LAUNCHER / 筑梦"),
    e("h1", "", "让每一个世界，\n从梦开始。"),
    e("p", "home-caption", "月光已至，你的下一段冒险正在等待。"),
  );
  node.append(intro);
  const lower = e("div", "home-lower");
  const launch = e("section", "glass launch-panel");
  const item = selected();
  launch.append(
    e("p", "eyebrow", item ? "READY TO EXPLORE" : "A WORLD OF POSSIBILITIES"),
    e("h2", "", item?.name ?? "为梦想，创建第一个世界"),
    e(
      "p",
      "muted",
      item
        ? `Minecraft ${item.minecraft} · ${item.loader?.kind ?? "原版"} · ${item.memoryMb} MB`
        : "安装喜爱的版本，或带上已有的游戏目录。",
    ),
  );
  const row = e("div", "row");
  row.append(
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
  launch.append(row);
  lower.append(launch);
  const aside = e("aside", "glass home-aside");
  aside.append(
    e("p", "eyebrow", "旅途信息"),
    e("h3", "", account()?.name ?? "尚未选择账号"),
    e(
      "p",
      "muted",
      account()?.kind === "microsoft"
        ? "Microsoft · 正版账号"
        : "本地身份 / 在设置中管理",
    ),
  );
  if (state.accounts.length) {
    const picker = select(
      state.accounts.map((x) => [x.id, x.name]),
      account()?.id,
    );
    picker.setAttribute("aria-label", "当前账号");
    picker.onchange = () => {
      state.accountId = picker.value;
      localStorage.setItem("account", picker.value);
    };
    aside.append(picker);
  }
  aside.append(button("账号与运行环境 →", () => go("settings"), "text-button"));
  lower.append(aside);
  node.append(lower);
  return node;
}
