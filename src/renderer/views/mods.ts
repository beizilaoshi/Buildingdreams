import type { ContentKind } from "../../shared/content";
import { choice } from "../components/choice";
import { contentSearch } from "../components/content-browser";
import {
  api,
  state,
  selected,
  e,
  button,
  heading,
  panel,
  input,
  field,
  instancePicker,
  notify,
} from "../ui";
import { dialog } from "../components/dialog";
export function mods() {
  const node = e("div", "mods-view");
  node.append(
    heading("模组", "寻找契合版本的模组，也照顾已经安装的每一份创意。"),
  );
  const current = panel("当前实例");
  current.append(instancePicker());
  const local = e("div", "local-mods");
  const load = async () => {
    local.replaceChildren();
    const item = selected();
    if (!item) {
      local.append(e("p", "muted", "请先在游戏库中选择实例。"));
      return;
    }
    for (const mod of await api("mods.list", item.id)) {
      const row = e("div", "version-row");
      row.append(
        e("span", "", mod.fileName),
        button(
          mod.enabled ? "禁用" : "启用",
          async () => {
            await api("mods.toggle", {
              instanceId: item.id,
              fileName: mod.fileName,
              enabled: !mod.enabled,
            });
            await load();
          },
          "quiet",
        ),
        button(
          "移除",
          () => {
            const body = e("div");
            body.append(
              e("p", "", `移除 ${mod.fileName}？`),
              button(
                "确认移除",
                async () => {
                  await api("mods.remove", {
                    instanceId: item.id,
                    fileName: mod.fileName,
                  });
                  modal.close();
                  await load();
                },
                "danger",
              ),
            );
            const modal = dialog("移除 Mod", body);
          },
          "quiet",
        ),
      );
      local.append(row);
    }
    if (!local.children.length)
      local.append(e("p", "muted", "还没有安装 Mod。"));
  };
  node.addEventListener("mods-refresh", () => {
    void load().catch(notify);
  });
  const tools = e("div", "row");
  tools.append(
    button(
      "导入本地 Mod",
      async () => {
        const item = selected();
        if (!item) throw new Error("请先选择实例");
        const path = await api("dialog.choose", "mod");
        if (path) {
          await api("mods.import", { instanceId: item.id, path });
          await load();
        }
      },
      "quiet",
    ),
    button(
      "检查更新",
      async () => {
        const item = selected();
        if (!item) throw new Error("请先选择实例");
        const updates = await api("mods.checkUpdates", item.id);
        if (!updates.length) notify("已是最新版本，或本地文件没有在线来源");
        for (const update of updates) {
          const row = e("div", "version-row");
          row.append(
            e("span", "", `${update.fileName} → ${update.version.name}`),
            button(
              "更新",
              () =>
                api("mods.update", {
                  instanceId: item.id,
                  versionId: update.version.id,
                }),
              "primary",
            ),
          );
          local.prepend(row);
        }
      },
      "quiet",
    ),
  );
  current.append(tools, local);
  const categories = choice(
    [
      ["mod", "Mod"],
      ["resourcepack", "资源包"],
      ["shader", "光影"],
      ["datapack", "数据包"],
    ],
    "mod",
  );
  categories.setAttribute("aria-label", "资源类型");
  const browser = e("div");
  const showCategory = () => {
    browser.replaceChildren(contentSearch(categories.value as ContentKind));
    current.hidden = categories.value !== "mod";
  };
  categories.onchange = showCategory;
  showCategory();
  node.append(categories, browser, current);
  void load().catch(notify);
  return node;
}
