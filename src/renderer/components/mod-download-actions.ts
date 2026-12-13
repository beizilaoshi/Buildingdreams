import type { ContentFilter, ContentVersion } from "../../shared/content";
import type { Instance } from "../../shared/types";
import { api, button, e, notify, state } from "../ui";
import { choice } from "./choice";
import { dialog } from "./dialog";
import type { ProjectIdentity } from "./content-project-row";

const STORAGE_KEY = "zhumeng:favorite-mod-projects";
type SavedProject = Pick<ProjectIdentity, "provider" | "project_id" | "title" | "chineseTitle" | "description" | "icon_url" | "author" | "downloads" | "categories" | "categoryLabels" | "slug">;

function readFavorites(): SavedProject[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is SavedProject =>
      !!item && typeof item === "object" &&
      (item as SavedProject).provider !== undefined &&
      typeof (item as SavedProject).project_id === "string" &&
      typeof (item as SavedProject).title === "string",
    );
  } catch { return []; }
}

let favorites = readFavorites();
const keyOf = (project: Pick<ProjectIdentity, "provider" | "project_id">) => `${project.provider ?? "modrinth"}:${project.project_id}`;
export const isModFavorite = (project: ProjectIdentity) => favorites.some((item) => keyOf(item) === keyOf(project));
export const modFavoriteCount = () => favorites.length;
export function toggleModFavorite(project: ProjectIdentity) {
  const key = keyOf(project);
  favorites = isModFavorite(project)
    ? favorites.filter((item) => keyOf(item) !== key)
    : [{ ...project }, ...favorites.filter((item) => keyOf(item) !== key)];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites));
  window.dispatchEvent(new Event("mod-favorites-changed"));
  return isModFavorite(project);
}

const versionLabel = (version: ContentVersion) => `${version.version_number || version.name} · ${version.game_versions.slice(0, 2).join("/") || "未知游戏版本"} · ${new Date(version.date_published).toLocaleDateString("zh-CN")}`;
const compatibleVersions = (versions: ContentVersion[], instance: Instance) => versions
  .filter((version) => version.game_versions.includes(instance.minecraft) &&
    (!instance.loader?.kind || version.loaders.includes(instance.loader.kind)) &&
    version.files.some((file) => !!file.url && !file.unavailableReason))
  .sort((a, b) => Date.parse(b.date_published) - Date.parse(a.date_published));

export async function quickInstallMod(project: ProjectIdentity) {
  if (!state.instances.length) { notify("请先创建或导入一个游戏实例"); return; }
  const instancePicker = choice(state.instances.map((instance) => [instance.id, `${instance.name} · ${instance.minecraft} · ${instance.loader?.kind ?? "原版"}`]), state.instances[0].id, true);
  instancePicker.setAttribute("aria-label", "安装目标实例");
  instancePicker.querySelector<HTMLInputElement>('input')!.placeholder = '搜索游戏名称或版本';
  const versionPicker = choice([], "", true);
  versionPicker.setAttribute("aria-label", "安装 Mod 版本");
  const status = e("p", "muted", "正在读取兼容版本…");
  const error = e("p", "error");
  const summary = e("p", "mod-install-summary", "请选择游戏和兼容版本");
  const submit = button("安装到所选实例", async () => {
    if (submit.disabled || !versionPicker.value) { error.textContent = "请选择一个兼容版本"; return; }
    submit.disabled = true;
    instancePicker.disabled = true; versionPicker.disabled = true;
    try {
      await api("mods.install", { instanceId: instancePicker.value, versionId: versionPicker.value });
      notify("Mod 安装已加入任务");
      modal.close();
    } catch (err) { error.textContent = err instanceof Error ? err.message : String(err); submit.disabled = false; instancePicker.disabled = false; versionPicker.disabled = false; }
  }, "primary");
  const body = e("div", "mod-quick-install");
  submit.disabled = true;
  const columns = e("div", "mod-install-columns");
  const targetField = e("section", "mod-install-step");
  targetField.append(e("h3", "", "1 · 选择游戏"), e("p", "muted", "模组将安装到这个游戏的 mods 文件夹。"), instancePicker);
  const versionField = e("section", "mod-install-step");
  versionField.append(e("h3", "", "2 · 选择模组版本"), status, versionPicker);
  columns.append(targetField, versionField);
  const footer = e("div", "mod-install-footer"); footer.append(summary, submit);
  body.append(e("p", "mod-install-project", project.chineseTitle || project.title), columns, error, footer);
  const modal = dialog("快速安装 Mod", body);
  modal.classList.add("mod-install-dialog");
  let request = 0;
  const load = async () => {
    const id = ++request;
    const instance = state.instances.find((item) => item.id === instancePicker.value);
    if (!instance) return;
    error.textContent = "";
    summary.textContent = `安装目标：${instance.name} · ${instance.minecraft} · ${instance.loader?.kind ?? '原版'}`;
    if (!instance.loader) {
      versionPicker.setOptions([], "");
      status.textContent = `${instance.name} 尚未安装 Mod 加载器。请先为此实例安装 Fabric、Forge、NeoForge 或 Quilt。`;
      error.textContent = "原版 Minecraft 实例无法直接安装 Mod。";
      submit.disabled = true;
      return;
    }
    status.textContent = `正在读取 ${instance.name} 的兼容版本…`;
    versionPicker.setOptions([], "");
    submit.disabled = true;
    try {
      const filter: ContentFilter = { projectType: "mod", minecraft: instance.minecraft, ...(instance.loader?.kind ? { loader: instance.loader.kind } : {}) };
      const versions = compatibleVersions(await api("content.versions", { projectId: project.project_id, filter }), instance);
      if (id !== request || !modal.open) return;
      versionPicker.setOptions(versions.map((version) => ({ value: version.id, label: versionLabel(version) })));
      updateSummary();
      status.textContent = versions.length ? `已找到 ${versions.length} 个兼容版本` : "没有找到兼容版本，请确认实例的游戏版本和加载器";
      submit.disabled = versions.length === 0;
    } catch (err) {
      if (id !== request || !modal.open) return;
      status.textContent = "读取版本失败";
      error.textContent = err instanceof Error ? err.message : String(err);
    }
  };
  const updateSummary = () => {
    const instance = state.instances.find(item => item.id === instancePicker.value);
    const chosen = versionPicker.querySelector<HTMLElement>('[aria-checked="true"]')?.textContent;
    summary.textContent = `${instance?.name ?? '未选择游戏'} → ${chosen ?? '暂无兼容版本'}`;
  };
  versionPicker.onchange = updateSummary;
  instancePicker.onchange = () => { void load(); };
  void load();
}

export function openModFavorites(open: (project: ProjectIdentity) => void, changed?: () => void) {
  const body = e("div", "mod-favorites-list");
  const modal = dialog(`我的 Mod 收藏 · ${favorites.length}`, body);
  const render = () => {
    body.replaceChildren();
    if (!favorites.length) { body.append(e("p", "muted", "还没有收藏 Mod。点击下载列表中的星标即可保存常用项目。")); return; }
    for (const saved of favorites) {
      const project = saved as ProjectIdentity;
      const row = e("div", "mod-favorite-item");
      const copy = e("div", "mod-favorite-copy");
      copy.append(e("strong", "", project.chineseTitle || project.title), e("span", "muted", `${project.author || "作者未知"} · ${project.provider === "curseforge" ? "CurseForge" : "Modrinth"}`));
      row.append(copy,
        button("查看版本", () => { modal.close(); open(project); }, "quiet"),
        button("快速安装", () => { void quickInstallMod(project); }, "primary"),
        button("★ 取消收藏", () => { toggleModFavorite(project); changed?.(); render(); }, "quiet"));
      body.append(row);
    }
  };
  render();
}
