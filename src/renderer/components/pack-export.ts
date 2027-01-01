import {api,button,e,input,notify,panel} from '../ui';
import type {Instance} from '../../shared/types';

export function packExport(exportItem:Instance){
  const exportPanel = panel(
    "导出整合包",
    "勾选要分享的本地覆盖文件。默认不选择；已校验下载来源的文件保留为引用。已知敏感文件名、日志与存档强制排除，普通配置仍可能含隐私，请检查内容。",
  );
  const exportFiles = e("div", "export-files");
  const checks = new Map<string, HTMLInputElement>();
  const exportButton = button(
    "导出整合包",
    async () => {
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
  return exportPanel;
}
