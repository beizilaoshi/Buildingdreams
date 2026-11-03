import {
  api,
  selected,
  e,
  button,
  heading,
  panel,
  field,
  input,
  select,
  notify,
} from "../ui";
import { contentSearch } from "./mods";
import type { PackInstallOptions, PackPreview } from "../../shared/packs";
export function packs() {
  const node = e("div");
  node.append(
    heading(
      "带着整个世界出发",
      "在线发现、导入与导出，让精心搭配的冒险触手可及。",
    ),
  );
  const local = panel(
    "本地整合包",
    "支持 .mrpack 与 CurseForge ZIP；缺失文件可在安装前逐项补全。",
  );
  const preview = e("div");
  let file = "",
    info: PackPreview | undefined;
  let inspectionGeneration = 0;
  const mappings: NonNullable<PackInstallOptions["suppliedFiles"]> = [];
  const name = input();
  const key = input();
  key.type = "password";
  key.autocomplete = "off";
  const optional = input();
  optional.type = "checkbox";
  optional.checked = true;
  local.append(
    button(
      "选择整合包文件",
      async () => {
        const chosen = await api("dialog.choose", "pack");
        if (!chosen) return;
        const generation = ++inspectionGeneration;
        file = "";
        info = undefined;
        mappings.splice(0);
        key.value = "";
        preview.replaceChildren(e("p", "muted", "正在检查整合包…"));
        let inspected: PackPreview;
        try {
          inspected = await api("packs.inspect", chosen);
        } catch (error) {
          if (generation === inspectionGeneration)
            preview.replaceChildren(
              e("p", "error", "无法读取此整合包，请重新选择文件。"),
            );
          throw error;
        }
        if (generation !== inspectionGeneration) return;
        file = chosen;
        info = inspected;
        preview.replaceChildren(
          e("h3", "", info.name),
          e(
            "p",
            "muted",
            `${info.format} · Minecraft ${info.minecraft} · ${info.loader?.kind ?? "原版"} · ${info.files.length} 个文件`,
          ),
        );
        name.value = info.name;
        preview.append(
          field("安装后的游戏名称", name),
          field("包含可选文件", optional),
        );
        if (info.missingFiles.length) {
          preview.append(
            e("h3", "", "需要补充的文件"),
            e(
              "p",
              "muted",
              "选择你已下载的文件，SHA-1 将自动计算。ZIP 请选择文件类型。也可填写临时 CurseForge API Key 自动解析。",
            ),
          );
          for (const missing of info.missingFiles) {
            const row = e("div", "version-row");
            const status = e(
              "span",
              "",
              `项目 ${missing.projectID} / 文件 ${missing.fileID} · 尚未提供`,
            );
            const target = select([
              ["mods", "Mod"],
              ["resourcepacks", "资源包"],
              ["shaderpacks", "光影包"],
            ]);
            row.append(
              status,
              field("文件类型", target),
              button(
                "选择并校验",
                async () => {
                  const path = await api("dialog.choose", "supplied");
                  if (!path) return;
                  const sha1 = await api("packs.hashSupplied", path);
                  const existing = mappings.findIndex(
                    (x) =>
                      x.projectID === missing.projectID &&
                      x.fileID === missing.fileID,
                  );
                  const entry = {
                    ...missing,
                    path,
                    sha1,
                    target: target.value as
                      "mods" | "resourcepacks" | "shaderpacks",
                  };
                  if (existing >= 0) mappings[existing] = entry;
                  else mappings.push(entry);
                  status.textContent = `项目 ${missing.projectID} / 文件 ${missing.fileID} · 已校验 ${sha1.slice(0, 10)}…`;
                  target.onchange = () => {
                    entry.target = target.value as typeof entry.target;
                  };
                },
                "quiet",
              ),
            );
            preview.append(row);
          }
          preview.append(field("临时 CurseForge API Key（不保存）", key));
        }
        preview.append(
          button(
            "安装整合包",
            async () => {
              await api("packs.install", {
                file,
                name: name.value,
                options: {
                  includeOptional: optional.checked,
                  suppliedFiles: mappings,
                  ...(key.value ? { curseForgeKey: key.value } : {}),
                },
              });
              key.value = "";
              notify("整合包安装已加入任务");
            },
            "primary",
          ),
        );
      },
      "primary",
    ),
    preview,
  );
  const exportPanel = panel(
    "导出当前实例",
    "导出为 Modrinth 整合包；世界、账号与日志不会包含在内。",
  );
  exportPanel.append(
    e("p", "muted", selected()?.name ?? "请先选择一个游戏实例"),
    button(
      "导出整合包",
      async () => {
        const item = selected();
        if (!item) throw new Error("请先选择实例");
        const destination = await api("dialog.choose", "export");
        if (destination) {
          await api("packs.export", { instanceId: item.id, destination });
          notify("导出已加入任务");
        }
      },
      "quiet",
    ),
  );
  node.append(local, contentSearch("modpack"), exportPanel);
  return node;
}
