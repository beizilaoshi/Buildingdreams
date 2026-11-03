import {
  api,
  state,
  e,
  button,
  heading,
  panel,
  field,
  input,
  select,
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
  node.append(
    heading("发现新的开始", "选择 Minecraft 版本，再为世界添一点可能。"),
  );
  const form = panel("安装 Minecraft", "所有文件经过校验后才会加入游戏库。");
  const name = input("我的世界", "游戏名称");
  const version = select([["", "正在获取官方版本…"]]);
  const loader = select([
    ["", "原版"],
    ["fabric", "Fabric"],
    ["quilt", "Quilt"],
    ["forge", "Forge"],
    ["neoforge", "NeoForge"],
  ]);
  const loaderVersion = select([["", "先选择加载器"]]);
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
    loaderVersion.replaceChildren();
    loadersPending = Boolean(requestedKind && requestedMinecraft);
    loaderVersion.disabled = true;
    updateInstallState();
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
      loaderVersion.replaceChildren(
        ...versions.map(
          (x) =>
            new Option(`${x.version}${x.stable ? " · 稳定" : ""}`, x.version),
        ),
      );
      loaderVersion.disabled = !versions.length;
    } catch (error) {
      if (current()) notify(error);
    } finally {
      if (current()) {
        loadersPending = false;
        updateInstallState();
      }
    }
  };
  version.onchange = () => void reloadLoaders().catch(notify);
  loader.onchange = () => void reloadLoaders().catch(notify);
  loaderVersion.onchange = updateInstallState;
  const grid = e("div", "form-grid");
  grid.append(
    field("游戏名称", name),
    field("Minecraft 版本", version),
    field("加载器", loader),
    field("加载器版本", loaderVersion),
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
  form.append(grid, installButton);
  updateInstallState();
  node.append(form, e("h2", "section-title", "下载任务"), taskCards());
  void api("install.versions", undefined)
    .then((versions) => {
      version.replaceChildren();
      for (const item of versions) {
        version.add(
          new Option(
            `${item.id}${item.type === "release" ? " · 正式版" : item.type === "snapshot" ? " · 快照" : ""}`,
            item.id,
          ),
        );
      }
      void reloadLoaders();
    })
    .catch((error) => {
      version.replaceChildren(new Option("获取失败，请重新进入重试", ""));
      notify(error);
    });
  return node;
}
