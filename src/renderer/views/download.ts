import { versionBrowser } from "../components/version-browser";
import { choice } from "../components/choice";
import {
  api,
  state,
  e,
  button,
  heading,
  panel,
  field,
  input,
  notify,
} from "../ui";
import type { LoaderKind } from "../../shared/types";
export function taskCards() {
  const list = e("div", "task-list");
  for (const task of state.tasks.slice().reverse()) {
    const card = e("article", "glass task-card");
    const top = e("div", "row between");
    top.append(
      e("strong", "", task.label),
      e(
        "span",
        "badge",
        {
          queued: "等待中",
          running: "下载中",
          completed: "已完成",
          failed: "失败",
          cancelled: "已取消",
        }[task.status],
      ),
    );
    const progress = document.createElement("progress");
    progress.max = 1;
    progress.value = task.progress;
    card.append(
      top,
      progress,
      e(
        "p",
        "muted",
        `${Math.round(task.progress * 100)}% · ${(task.bytesPerSecond / 1048576).toFixed(2)} MB/s`,
      ),
    );
    if (task.error) card.append(e("p", "error", task.error));
    if (["running", "queued"].includes(task.status))
      card.append(
        button("取消任务", () => api("tasks.cancel", task.id), "quiet"),
      );
    if (["failed", "cancelled"].includes(task.status))
      card.append(button("重试", () => api("tasks.retry", task.id), "quiet"));
    list.append(card);
  }
  if (!state.tasks.length)
    list.append(
      e("p", "muted", "暂无下载任务。开始安装后，进度将在这里实时更新。"),
    );
  return list;
}
export function download() {
  const node = e("div");
  node.append(heading("下载与安装", "选择游戏与加载器版本，查看安装任务。"));
  const form = panel("安装 Minecraft", "所有文件经过校验后才会加入游戏库。");
  form.classList.add("version-install-detail");
  const name = input("我的世界", "游戏名称");
  const version = { value: "" };
  const detailTitle = form.querySelector("h2")!;
  const loader = choice([
    ["", "原版"],
    ["fabric", "Fabric"],
    ["quilt", "Quilt"],
    ["forge", "Forge"],
    ["neoforge", "NeoForge"],
  ]);
  const loaderVersion = choice([], "", true);
  const loaderVersionField = field("加载器版本", loaderVersion);
  const loaderStatus = e("p", "muted");
  loaderStatus.setAttribute("role", "status");
  let loading = false;
  let loadersPending = false;
  let loaderGeneration = 0;
  const updateInstallState = () => {
    installButton.disabled =
      loading ||
      !version.value ||
      loadersPending ||
      Boolean(loader.value && !loaderVersion.value);
  };
  const reloadLoaders = async () => {
    const generation = ++loaderGeneration;
    const requestedKind = loader.value;
    const requestedMinecraft = version.value;
    loaderVersion.setOptions([]);
    loadersPending = Boolean(requestedKind && requestedMinecraft);
    loaderVersion.disabled = true;
    loaderVersionField.hidden = !requestedKind;
    updateInstallState();
    loaderStatus.textContent = loadersPending
      ? "正在获取加载器版本…"
      : "原版安装无需加载器。";
    if (!loadersPending) return;
    const current = () =>
      generation === loaderGeneration &&
      loader.value === requestedKind &&
      version.value === requestedMinecraft;
    try {
      const versions = await api("loaders.versions", {
        kind: requestedKind as LoaderKind,
        minecraft: requestedMinecraft,
      });
      if (!current()) return;
      loaderVersion.setOptions(
        versions.map((x) => ({
          value: x.version,
          label: `${x.version}${x.stable ? " · 稳定" : ""}`,
        })),
      );
      loaderVersion.disabled = !versions.length;
      loaderStatus.textContent = versions.length
        ? "请选择需要安装的加载器版本。"
        : "此 Minecraft 版本暂无可用加载器。";
    } catch (error) {
      if (current()) {
        loaderStatus.textContent = "加载器版本获取失败，请切换加载器后重试。";
        notify(error);
      }
    } finally {
      if (current()) {
        loadersPending = false;
        updateInstallState();
      }
    }
  };

  loader.onchange = () => void reloadLoaders().catch(notify);
  loaderVersion.onchange = updateInstallState;
  const grid = e("div", "form-grid");
  grid.append(
    field("游戏名称", name),

    field("加载器", loader),
    loaderVersionField,
  );
  const installButton = button(
    "开始安装",
    async () => {
      if (loading || loadersPending) return;
      if (!version.value) throw new Error("请先选择 Minecraft 版本");
      if (loader.value && !loaderVersion.value)
        throw new Error("请选择加载器版本");
      loading = true;
      updateInstallState();
      try {
        await api("install.vanilla", {
          name: name.value,
          version: version.value,
          ...(loader.value
            ? {
                loader: {
                  kind: loader.value as LoaderKind,
                  version: loaderVersion.value,
                },
              }
            : {}),
        });
        notify("已加入下载任务");
      } finally {
        loading = false;
        updateInstallState();
      }
    },
    "primary",
  );
  form.append(grid, loaderStatus, e("p","muted","Java 按实际游戏与加载器要求自动选择；缺少时会在下载任务中配置并校验官方运行环境。可在设置中关闭自动下载或手动指定。"), installButton);
  updateInstallState();
  const browser = versionBrowser((item) => {
    version.value = item.id;
    detailTitle.textContent = `安装 ${item.id}`;
    browser.node.hidden = true;
    form.hidden = false;
    node.closest("main")?.scrollTo({ top: 0 });
    void reloadLoaders();
    detailTitle.tabIndex = -1;
    detailTitle.focus({ preventScroll: true });
  });
  form.prepend(
    button(
      "返回版本列表",
      () => {
        form.hidden = true;
        browser.node.hidden = false;
        browser.focusSelection();
      },
      "quiet",
    ),
  );
  form.hidden = true;
  const tasks = panel("下载任务");
  tasks.append(taskCards());
  node.append(browser.node, form, tasks);
  void api("install.catalog", undefined)
    .then((catalog) => browser.setCatalog(catalog))
    .catch((error) => {
      browser.error();
      notify(error);
    });
  return node;
}
