import { choice } from "../components/choice";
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
import type { ContentFilter, ContentVersion } from "../../shared/content";
import { dialog } from "../components/dialog";
export function contentSearch(type: "mod" | "modpack") {
  const box = panel(
    type === "mod" ? "发现 Mod" : "在线整合包",
    "来自 Modrinth · 安装时自动处理必需依赖与校验",
  );
  const row = e("div", "toolbar");
  const query = input("", "搜索项目");
  query.setAttribute("aria-label", type === "mod" ? "搜索 Mod" : "搜索整合包");
  const minecraft = input(
    selected()?.minecraft ?? "",
    "Minecraft 版本（可选）",
  );
  minecraft.setAttribute("aria-label", "兼容版本");
  const loader = choice(
    [
      ["", "所有加载器"],
      ["fabric", "Fabric"],
      ["quilt", "Quilt"],
      ["forge", "Forge"],
      ["neoforge", "NeoForge"],
    ],
    selected()?.loader?.kind ?? "",
  );
  loader.setAttribute("aria-label", "兼容加载器");
  const results = e("div", "search-results");
  let offset = 0;
  const filter = (): ContentFilter => ({
    projectType: type,
    ...(minecraft.value ? { minecraft: minecraft.value } : {}),
    ...(loader.value ? { loader: loader.value as any } : {}),
    offset,
    limit: 12,
  });
  const search = async (reset = true) => {
    if (reset) offset = 0;
    results.replaceChildren(e("p", "muted", "正在搜索…"));
    const response = await api("content.search", {
      query: query.value,
      filter: filter(),
    });
    results.replaceChildren();
    for (const hit of response.hits) {
      const card = e("article", "result-card");
      const copy = e("div");
      copy.append(
        e("h3", "", hit.title),
        e("p", "muted", hit.description),
        e("small", "muted", `${hit.downloads.toLocaleString()} 次下载`),
      );
      if (hit.icon_url?.startsWith("https:")) {
        const image = document.createElement("img");
        image.src = hit.icon_url;
        image.alt = "";
        image.loading = "lazy";
        card.append(image);
      }
      card.append(
        copy,
        button(
          "选择版本",
          async () => {
            const versions = await api("content.versions", {
              projectId: hit.project_id,
              filter: filter(),
            });
            const body = e("div", "version-list");
            if (!versions.length)
              body.append(
                e("p", "muted", "没有符合当前游戏版本和加载器的版本。"),
              );
            if (versions.length) {
              const choices = choice(
                versions.map((version) => [
                  version.id,
                  `${version.name} · ${version.game_versions.join(", ")} · ${version.loaders.join(", ")}`,
                ]),
                versions[0].id,
                true,
              );
              choices.setAttribute("aria-label", "项目版本");
              body.append(
                choices,
                button(
                  "安装",
                  async () => {
                    const version = versions.find(
                      (item) => item.id === choices.value,
                    );
                    if (!version) throw new Error("请选择项目版本");
                    if (type === "mod") {
                      const instance = selected();
                      if (!instance)
                        throw new Error("请先安装并选择一个游戏实例");
                      await api("mods.install", {
                        instanceId: instance.id,
                        versionId: version.id,
                      });
                    } else
                      await api("packs.installModrinth", {
                        versionId: version.id,
                        name: hit.title,
                      });
                    notify("安装已加入任务");
                    modal.close();
                  },
                  "primary",
                ),
              );
            }
            const modal = dialog(hit.title + " · 版本", body);
          },
          "quiet",
        ),
      );
      results.append(card);
    }
    if (!response.hits.length)
      results.append(
        e("p", "muted", "没有找到匹配项目，试试其他关键词或兼容条件。"),
      );
    if (response.offset + response.hits.length < response.total_hits)
      results.append(
        button(
          "下一页",
          () => {
            offset += 12;
            return search(false);
          },
          "quiet",
        ),
      );
  };
  row.append(
    query,
    minecraft,
    loader,
    button("搜索", () => search(), "primary"),
  );
  query.onkeydown = (event) => {
    if (event.key === "Enter") void search().catch(notify);
  };
  box.append(row, results);
  return box;
}
export function mods() {
  const node = e("div");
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
  node.append(current, contentSearch("mod"));
  void load().catch(notify);
  return node;
}
