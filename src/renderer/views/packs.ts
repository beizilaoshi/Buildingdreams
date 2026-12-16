import { choice } from "../components/choice";
import {
  api,
  selected,
  e,
  button,
  heading,
  panel,
  field,
  input,
  notify,
} from "../ui";
import { contentSearch } from "../components/content-browser";
import type { PackInstallOptions, PackPreview } from "../../shared/packs";
import { packParticleOrbit } from "../components/pack-particles";
export function packs() {
  const node = e("div");
  node.append(
    heading("整合包", "在线发现、导入与导出，让精心搭配的冒险触手可及。"),
  );
  const local = panel(
    "本地整合包",
    "支持 Modrinth、CurseForge、MultiMC / Prism、HMCL、MCBBS 整合包及标准 .minecraft ZIP；缺失文件可逐项补全。",
  );
  const preview = e("div");
  let selectionGeneration = 0;
  let inspectionGeneration = 0;
  const name = input();
  const key = input();
  key.type = "password";
  key.autocomplete = "off";
  const optional = input();
  optional.type = "checkbox";
  optional.checked = true;
  const dropzone = e("div", "pack-dropzone");
  dropzone.setAttribute("role", "button");
  dropzone.tabIndex = 0;
  dropzone.setAttribute("aria-label", "拖放整合包文件到此处，或选择文件");
  dropzone.append(packParticleOrbit(), e("strong", "", "拖放整合包到这里"), e("span", "muted", "支持 .mrpack、.zip · 也可以点击选择文件"));
  const chooseButton = button(
      "选择整合包文件",
      async () => {
        const selection = ++selectionGeneration;
        const chosen = await api("dialog.choose", "pack");
        if (!chosen || selection !== selectionGeneration) return;
        const generation = ++inspectionGeneration;
        const current = () => generation === inspectionGeneration;
        const mappings: NonNullable<PackInstallOptions["suppliedFiles"]> = [];
        key.value = "";
        preview.replaceChildren(e("p", "muted", "正在检查整合包…"));
        let inspected: PackPreview;
        try {
          inspected = await api("packs.inspect", chosen);
        } catch (error) {
          if (!current()) return;
          preview.replaceChildren(
            e("p", "error", "无法读取此整合包，请重新选择文件。"),
          );
          throw error;
        }
        if (!current()) return;
        const file = chosen;
        const info = inspected;
        preview.replaceChildren(
          e("h3", "", info.name),
          e("p", "muted", info.format === "minecraft-zip"
            ? `普通 Minecraft ZIP · 检测到 ${info.vanillaVersions?.length ?? 0} 个可安全重装的原版版本`
            : `${info.format} · Minecraft ${info.minecraft} · ${info.loader?.kind ?? "原版"} · ${info.files.length} 个文件`),
        );
        for (const warning of info.warnings ?? []) preview.append(e("p", "muted", warning));
        name.value = info.name;
        let installButton: HTMLButtonElement;
        let selectedVersionId = info.vanillaVersions?.length === 1 ? info.vanillaVersions[0].id : "";
        let versionChoice: ReturnType<typeof choice> | undefined;
        if (info.format === "minecraft-zip") {
          const versions = info.vanillaVersions ?? [];
          versionChoice = choice(
            versions.map((version) => [version.id, `${version.id}${version.type ? ` · ${version.type}` : ""}`]),
            selectedVersionId,
            false,
            true,
          );
          versionChoice.setAttribute("aria-label", "选择要导入的 Minecraft 版本");
          preview.append(
            e("h3", "", "选择要导入的版本"),
            e("p", "muted", versions.length > 1
              ? "ZIP 含多个版本，请明确选择一个。筑梦将从官方清单重新下载该版本；不会使用 ZIP 内的版本文件、库、存档或启动配置。"
              : "已预选此版本。筑梦会从官方清单重新下载原版文件。"),
            versionChoice,
          );
          versionChoice.addEventListener("change", () => {
            selectedVersionId = versionChoice?.value ?? "";
            installButton.disabled = !selectedVersionId;
          });
        }
        preview.append(
          field("安装后的游戏名称", name),
          ...(info.format === "minecraft-zip" ? [] : [field("包含可选文件", optional)]),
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
            const target = choice([
              ["mods", "Mod"],
              ["resourcepacks", "资源包"],
              ["shaderpacks", "光影包"],
            ]);
            let pending = false;
            const chooseSupplied = button(
              "选择并校验",
              async () => {
                if (!current() || pending) return;
                pending = true;
                chooseSupplied.disabled = true;
                try {
                  const path = await api("dialog.choose", "supplied");
                  if (!current() || !path) return;
                  const sha1 = await api("packs.hashSupplied", path);
                  if (!current()) return;
                  const existing = mappings.findIndex(
                    (x) =>
                      x.projectID === missing.projectID && x.fileID === missing.fileID,
                  );
                  const entry = {
                    ...missing,
                    path,
                    sha1,
                    target: target.value as "mods" | "resourcepacks" | "shaderpacks",
                  };
                  if (existing >= 0) mappings[existing] = entry;
                  else mappings.push(entry);
                  status.textContent = `项目 ${missing.projectID} / 文件 ${missing.fileID} · 已校验 ${sha1.slice(0, 10)}…`;
                  target.onchange = () => {
                    if (current()) entry.target = target.value as typeof entry.target;
                  };
                } catch (error) {
                  if (current()) throw error;
                } finally {
                  pending = false;
                  chooseSupplied.disabled = false;
                }
              },
              "quiet",
            );
            row.append(
              status,
              field("文件类型", target),
              chooseSupplied,
            );
            preview.append(row);
          }
          preview.append(field("临时 CurseForge API Key（不保存）", key));
        }
        let installing = false;
        installButton = button(
          "安装整合包",
          async () => {
            if (!current() || installing) return;
            if (info.format === "minecraft-zip" && !selectedVersionId)
              throw new Error("请先选择要导入的版本");
            const payload = {
              file,
              name: name.value,
              options: info.format === "minecraft-zip"
                ? { selectedVersionId }
                : {
                    includeOptional: optional.checked,
                    suppliedFiles: mappings.map((entry) => ({ ...entry })),
                    ...(key.value ? { curseForgeKey: key.value } : {}),
                  },
            };
            installing = true;
            installButton.disabled = true;
            try {
              await api("packs.install", payload);
              if (!current()) return;
              key.value = "";
              notify("整合包安装已加入任务");
            } catch (error) {
              if (current()) throw error;
            } finally {
              installing = false;
              installButton.disabled = false;
            }
          },
          "primary",
        );
        installButton.disabled = info.format === "minecraft-zip" && !selectedVersionId;
        preview.append(installButton);
      },
      "primary",
    );
  const installDroppedPack = async (file: string) => {
    const selection = ++selectionGeneration;
    const generation = ++inspectionGeneration;
    const current = () => selection === selectionGeneration && generation === inspectionGeneration;
    preview.replaceChildren(e("p", "muted", "正在检查整合包并准备下载…"));
    try {
      const info = await api("packs.inspect", file);
      if (!current()) return;
      const existing = await api("instances.list", undefined);
      if (!current()) return;
      const names = new Set(existing.map((item) => item.name.trim().toLocaleLowerCase()));
      const baseName = info.name;
      let installName = baseName;
      for (let suffix = 2; names.has(installName.trim().toLocaleLowerCase()); suffix++)
        installName = `${baseName} (${suffix})`;
      const selectedVersionId = info.vanillaVersions?.at(-1)?.id;
      if (info.format === "minecraft-zip" && !selectedVersionId)
        throw new Error("ZIP 中没有可自动选择的游戏版本");
      preview.replaceChildren(
        e("h3", "", info.name),
        e("p", "muted", "正在加入下载任务…"),
      );
      await api("packs.install", {
        file,
        name: installName,
        options: info.format === "minecraft-zip"
          ? { selectedVersionId }
          : { includeOptional: true },
      });
      if (!current()) return;
      preview.replaceChildren(
        e("h3", "", info.name),
        e("p", "success", `已开始下载并安装「${installName}」，可在顶部“任务”查看进度。`),
      );
      notify(`已开始下载整合包：${installName}`);
    } catch (error) {
      if (!current()) return;
      const message = error instanceof Error ? error.message : String(error);
      preview.replaceChildren(e("p", "error", `无法自动导入：${message}`));
      notify(`整合包导入失败：${message}`);
    }
  };
  chooseButton.dataset.packImportTrigger = "true";
  const acceptDrop = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    dropzone.classList.remove("is-dragging");
    const file = event.dataTransfer?.files[0];
    if (!file) return;
    if (event.dataTransfer!.files.length !== 1) { notify("一次只能导入一个整合包文件"); return; }
    if (!/\.(mrpack|zip)$/i.test(file.name)) { notify("请选择 .mrpack 或 .zip 整合包文件"); return; }
    const path = window.launcher.pathForFile(file);
    if (!path) { notify("无法读取拖入文件，请点击“选择整合包文件”重试"); return; }
    void installDroppedPack(path);
  };
  for (const eventName of ["dragenter", "dragover"] as const) dropzone.addEventListener(eventName, (event) => { event.preventDefault(); event.stopPropagation(); dropzone.classList.add("is-dragging"); });
  dropzone.addEventListener("dragleave", (event) => { if (!dropzone.contains(event.relatedTarget as Node | null)) dropzone.classList.remove("is-dragging"); });
  dropzone.addEventListener("drop", acceptDrop);
  dropzone.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); chooseButton.click(); } });
  node.addEventListener("pack-file-drop", (event) => {
    const path = (event as CustomEvent<string>).detail;
    if (!path) return;
    void installDroppedPack(path);
  });
  local.append(dropzone, chooseButton, preview);
  const exportPanel = panel(
    "导出当前实例",
    "勾选要分享的本地覆盖文件。默认不选择；已校验下载来源的文件保留为引用。已知敏感文件名、日志与存档强制排除，普通配置仍可能含隐私，请检查内容。",
  );
  const exportItem = selected();
  const exportFiles = e("div", "export-files");
  const checks = new Map<string, HTMLInputElement>();
  const exportButton = button(
    "导出整合包",
    async () => {
      if (!exportItem) throw new Error("请先选择实例");
      const destination = await api("dialog.choose", "export");
      if (destination) {
        await api("packs.export", {
          instanceId: exportItem.id,
          destination,
          options: {
            overridePaths: [...checks]
              .filter(([, check]) => check.checked)
              .map(([path]) => path),
          },
        });
        notify("导出已加入任务");
      }
    },
    "primary",
  );
  exportButton.disabled = true;
  let exportGeneration = 0;
  const loadExportFiles = async () => {
    if (!exportItem) return;
    const generation = ++exportGeneration;
    exportButton.disabled = true;
    checks.clear();
    exportFiles.replaceChildren(e("p", "muted", "正在检查导出文件…"));
    const inventory = await api("packs.previewExport", exportItem.id);
    if (generation !== exportGeneration) return;
    exportFiles.replaceChildren(e("h3", "", "本地覆盖文件（请明确勾选）"));
    if (!inventory.overrides.length)
      exportFiles.append(e("p", "muted", "没有可选择的本地覆盖文件。"));
    for (const file of inventory.overrides) {
      const label = e("label", "glass version-row export-file");
      const check = input();
      check.type = "checkbox";
      check.setAttribute("aria-label", file.path);
      checks.set(file.path, check);
      label.append(
        check,
        e("span", "", file.path),
        e("span", "muted", `${file.size.toLocaleString()} 字节`),
      );
      exportFiles.append(label);
    }
    exportFiles.append(
      e("h3", "", `已校验下载引用 · ${inventory.references.length} 个`),
    );
    for (const file of inventory.references)
      exportFiles.append(
        e(
          "p",
          "glass version-row",
          `${file.path} · ${file.fileSize.toLocaleString()} 字节 · 下载引用`,
        ),
      );
    exportButton.disabled = false;
  };
  exportPanel.append(
    e("p", "muted", exportItem?.name ?? "请先选择一个游戏实例"),
    button("刷新导出文件", loadExportFiles, "quiet"),
    button(
      "全选覆盖文件",
      () => {
        for (const check of checks.values()) check.checked = true;
      },
      "quiet",
    ),
    button(
      "清空选择",
      () => {
        for (const check of checks.values()) check.checked = false;
      },
      "quiet",
    ),
    exportFiles,
    exportButton,
  );
  void loadExportFiles().catch(notify);
  node.append(contentSearch("modpack"), local, exportPanel);
  return node;
}
