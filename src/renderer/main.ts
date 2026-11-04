import "./styles.css";
import { api, state, refresh, e, button, go, notify } from "./ui";
import { applySettings, installGlass } from "./components/glass";
import { playOpening } from "./components/opening";
import { home } from "./views/home";
import { library } from "./views/library";
import { download, taskCards } from "./views/download";
import { mods } from "./views/mods";
import { packs } from "./views/packs";
import { personalize } from "./views/personalize";
import { settings } from "./views/settings";
import { about } from "./views/about";
const views: Record<string, () => HTMLElement> = {
  home,
  library,
  download,
  mods,
  packs,
  personalize,
  settings,
  about,
};
const labels = [
  ["home", "⌂", "首页"],
  ["library", "▦", "游戏库"],
  ["download", "↓", "下载"],
  ["mods", "◇", "模组"],
  ["packs", "▧", "整合包"],
  ["personalize", "✧", "个性化"],
  ["settings", "⚙", "设置"],
  ["about", "ⓘ", "关于"],
];
const app = document.querySelector("#app")!;
const title = e("header", "titlebar");
title.append(e("span", "window-brand", "筑梦 · ZHUMENG"));
const controls = e("div", "window-controls");
for (const [action, label] of [
  ["minimize", "最小化"],
  ["maximize", "最大化"],
  ["close", "关闭窗口"],
] as const) {
  const control = button(
    action === "minimize" ? "−" : action === "maximize" ? "□" : "×",
    () => api("window.action", action),
    "window-control",
  );
  control.setAttribute("aria-label", label);
  controls.append(control);
}
title.append(controls);
app.append(title);
const shell = e("div", "app-shell");
const nav = e("nav", "glass navigation");
nav.setAttribute("aria-label", "主导航");
const logo = document.createElement("img");
logo.src = "./assets/logos/lunar.svg";
logo.alt = "筑梦";
logo.className = "nav-logo";
nav.append(logo);
for (const [id, icon, label] of labels) {
  const item = button("", () => go(id), "nav-item");
  item.dataset.page = id;
  item.setAttribute("aria-label", label);
  item.append(e("span", "nav-icon", icon), e("span", "nav-label", label));
  nav.append(item);
}
nav.append(e("span", "nav-footer", "筑梦 / 0.1"));
const indicator = e("div", "nav-indicator");
nav.append(indicator);
const main = e("main", "content");
shell.append(nav, main);
app.append(shell);
function render(page: string) {
  if (!views[page]) return;
  state.page = page;
  for (const item of Array.from(
    nav.querySelectorAll<HTMLElement>("[data-page]"),
  )) {
    item.classList.toggle("active", item.dataset.page === page);
    item.setAttribute(
      "aria-current",
      item.dataset.page === page ? "page" : "false",
    );
    if (item.dataset.page === page)
      indicator.style.top = `${item.offsetTop + (item.offsetHeight - 23) / 2}px`;
  }
  main.replaceChildren(views[page]());
  main.scrollTop = 0;
  main.classList.remove("enter");
  requestAnimationFrame(() => main.classList.add("enter"));
}
window.addEventListener("navigate", (event) =>
  render((event as CustomEvent<string>).detail),
);
async function init() {
  try {
    state.settings = await api("settings.read", undefined);
    applySettings(state.settings);
    await refresh();
    render("home");
    installGlass();
    void playOpening(state.settings);
    for (const query of [
      "(prefers-color-scheme: dark)",
      "(prefers-reduced-motion: reduce)",
    ])
      matchMedia(query).addEventListener("change", () =>
        applySettings(state.settings),
      );
    let javaRefreshPending = false;
    let progressTimer: ReturnType<typeof setTimeout> | undefined;
    window.launcher.onTask((task) => {
      const index = state.tasks.findIndex((x) => x.id === task.id);
      if (index < 0) state.tasks.push(task);
      else state.tasks[index] = task;
      if (["completed","failed","cancelled"].includes(task.status)) javaRefreshPending = true;
      if (!progressTimer)
        progressTimer = setTimeout(() => {
          progressTimer = undefined;
          main.querySelector(".task-list")?.replaceWith(taskCards());
          main.querySelector(".java-task-summary")?.dispatchEvent(new Event("java-task"));
          if (javaRefreshPending) { javaRefreshPending = false; main.querySelector(".java-plan-status")?.dispatchEvent(new Event("java-refresh")); }
        }, 100);
      if (task.status === "completed")
        void refresh().then(() => {
          if (state.page === "mods")
            main
              .querySelector(".mods-view")
              ?.dispatchEvent(new Event("mods-refresh"));
          if (["home", "library"].includes(state.page)) render(state.page);
        });
      if (task.status === "failed") notify(task.error ?? "任务失败");
    });
  } catch (error) {
    main.replaceChildren(
      e("h1", "", "初始化遇到问题"),
      e("p", "error", String(error)),
      button("重新加载", () => location.reload(), "primary"),
    );
  }
}
void init();
