import type { ContentProject, SearchPage } from "../../shared/content";
import { e, button } from "../ui";
import { compareMinecraftNames } from "../../shared/minecraft-versions";
export type ProjectIdentity = SearchPage["hits"][number];
export function projectIdentity(
  project: ContentProject,
  fallbackAuthor?: string,
): ProjectIdentity {
  return {
    provider: project.provider,
    project_id: project.id,
    title: project.title,
    chineseTitle: project.chineseTitle,
    categoryLabels: project.categoryLabels,
    description: project.description,
    icon_url: project.icon_url,
    author:
      project.authors.join("、") ||
      fallbackAuthor ||
      project.authorError ||
      "作者未知",
    downloads: project.downloads,
    categories: project.categories,
  };
}
export function projectRow(hit: ProjectIdentity, open?: () => void, compact = false) {
  const row = open
    ? button("", open, "content-project-row")
    : e("div", "content-project-row content-project-header");
  const icon = e("span", "content-project-icon");
  const fallback = e("span", "content-icon-fallback", "◇");
  fallback.setAttribute("aria-label", "项目图标不可用");
  icon.append(fallback);
  if (hit.icon_url) {
    const image = document.createElement("img");
    image.alt = hit.title + " 图标";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.src = hit.icon_url;
    image.onload = () => {
      fallback.hidden = true;
    };
    image.onerror = () => {
      image.remove();
      fallback.hidden = false;
    };
    icon.append(image);
  }
  const copy = e("span", "content-project-copy");
  if (compact) {
    const title = e("span", "catalog-title");
    const name = hit.chineseTitle || hit.title;
    title.append(e("h3", "", name));
    if (hit.chineseTitle && !name.toLowerCase().includes(hit.title.toLowerCase()))
      title.append(e("span", "muted content-original-title", hit.title));
    if (hit.author) title.append(e("span", "muted content-author", "by " + hit.author));
    const meta = e("span", "muted content-project-meta");
    const provider = e("span", "catalog-source", hit.provider === "curseforge" ? "CurseForge" : "Modrinth");
    provider.dataset.source = hit.provider;
    meta.append(provider, e("span", "", hit.downloads.toLocaleString() + " 次下载"));
    if (hit.date_modified) meta.append(e("span", "catalog-date", "更新于 " + new Date(hit.date_modified).toLocaleDateString("zh-CN")));
    const tags = hit.categoryLabels ?? hit.categories;
    if (tags?.length) meta.append(e("span", "content-tags", tags.slice(0, 4).join(" · ")));
    const summary = e("span", "content-summary", hit.description);
    summary.title = hit.description;
    title.title = [name, hit.title !== name ? hit.title : "", hit.author].filter(Boolean).join(" · ");
    if (hit.versions?.length) meta.title = "Minecraft " + hit.versions.join(" / ");
    copy.append(title, summary, meta);
    row.title = "查看「" + name + "」的详情和版本";
    row.append(icon, copy, e("span", "content-row-arrow", "›"));
    return row;
  }
  copy.append(
    e(open ? "h3" : "h2", "", hit.chineseTitle || hit.title),
    ...(hit.chineseTitle && hit.chineseTitle !== hit.title
      ? [e("span", "muted content-original-title", hit.title)]
      : []),
    e("span", "muted content-author", hit.author || "作者未知"),
    e("span", "content-summary", hit.description),
  );
  const meta = e(
    "span",
    "muted content-project-meta",
    `${hit.downloads.toLocaleString()} 次下载 · ${hit.provider === "curseforge" ? "CurseForge" : "Modrinth"}`,
  );
  if (hit.categories?.length)
    meta.append(
      e(
        "span",
        "content-tags",
        (hit.categoryLabels ?? hit.categories).slice(0, 6).join(" · "),
      ),
    );
  copy.append(meta);
  if (hit.versions?.length) {
    const versions = [...hit.versions].sort(compareMinecraftNames);
    copy.append(
      e(
        "span",
        "muted content-project-meta",
        `Minecraft ${versions.slice(0, 3).join(" / ")}${versions.length > 3 ? ` 等 ${versions.length} 个版本` : ""}`,
      ),
    );
  }
  if (hit.date_modified)
    copy.append(
      e(
        "span",
        "muted content-project-meta",
        `更新于 ${new Date(hit.date_modified).toLocaleDateString("zh-CN")}`,
      ),
    );
  row.append(icon, copy);
  if (open) row.append(e("span", "content-row-arrow", "›"));
  return row;
}
