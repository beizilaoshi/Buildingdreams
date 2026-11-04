import { choice } from "./choice";
import { api, selected, e, button, input, field, panel, notify } from "../ui";
import type {
  ContentFilter,
  ContentKind,
  SearchPage,
} from "../../shared/content";
import { projectRow, type ProjectIdentity } from "./content-project-row";
import { projectDetail } from "./content-project-detail";
interface SearchState {
  query: string;
  mc: string;
  loader: string;
  page: number;
  response?: SearchPage;
  generation: number;
}
const memories = new Map<string, SearchState>();
export function contentSearch(type: ContentKind) {
  const label = {
    mod: "Mod",
    modpack: "整合包",
    resourcepack: "资源包",
    shader: "光影",
    datapack: "数据包",
  }[type];
  const usesLoader = type === "mod" || type === "modpack";
  let memory = memories.get(type);
  if (!memory) {
    memory = {
      query: "",
      mc: selected()?.minecraft ?? "",
      loader: usesLoader ? (selected()?.loader?.kind ?? "") : "",
      page: 0,
      generation: 0,
    };
    memories.set(type, memory);
  }
  const saved = memory;
  ++saved.generation;
  const host = e("div", "content-browser");
  const searchPanel = panel(
    type === "modpack"
      ? "在线整合包"
      : type === "mod"
        ? "发现 Mod"
        : `发现${label}`,
    "Modrinth · 点击项目查看介绍、前置资源与版本文件",
  );
  const query = input(saved.query, "搜索项目");
  query.setAttribute(
    "aria-label",
    type === "mod" ? "搜索 Mod" : `搜索${label}`,
  );
  const mc = input(saved.mc, "例如 1.21.1");
  const loader = choice(
    [
      ["", "所有加载器"],
      ["fabric", "Fabric"],
      ["quilt", "Quilt"],
      ["forge", "Forge"],
      ["neoforge", "NeoForge"],
    ],
    saved.loader,
  );
  const toolbar = e("div", "content-search-toolbar");
  const results = e("div", "content-search-results");
  const stack: {
    node: HTMLElement;
    scroll: number;
    focus: HTMLElement | null;
  }[] = [];
  const show = (node: HTMLElement, scroll = 0) => {
    host.replaceChildren(node);
    const scroller = host.closest(".content");
    if (scroller) scroller.scrollTop = scroll;
  };
  const open = (hit: ProjectIdentity) => {
    if (stack.length >= 8) {
      notify("前置浏览已达 8 层，请先返回上一级");
      return;
    }
    const current = host.firstElementChild as HTMLElement;
    stack.push({
      node: current,
      scroll: host.closest(".content")?.scrollTop ?? 0,
      focus:
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
    });
    const target = selected(); // Capture immutable target at detail entry, never read selection after awaits.
    const detail = projectDetail(
      hit,
      type,
      {
        minecraft: saved.mc || target?.minecraft || "",
        loader: usesLoader ? saved.loader || target?.loader?.kind || "" : "",
        instance: target
          ? {
              id: target.id,
              name: target.name,
              minecraft: target.minecraft,
              loader: target.loader?.kind,
            }
          : undefined,
      },
      open,
      () => {
        const previous = stack.pop()!;
        show(previous.node, previous.scroll);
        (previous.focus?.isConnected ? previous.focus : query).focus({
          preventScroll: true,
        });
      },
      stack.length > 1,
    );
    show(detail);
    detail
      .querySelector<HTMLButtonElement>(".content-back")
      ?.focus({ preventScroll: true });
  };
  const render = () => {
    results.replaceChildren();
    const response = saved.response;
    if (!response) return;
    results.append(
      e(
        "p",
        "muted content-result-count",
        `${response.total_hits.toLocaleString()} 个项目 · 第 ${saved.page + 1} 页`,
      ),
    );
    for (const hit of response.hits)
      results.append(projectRow(hit, () => open(hit)));
    if (!response.hits.length)
      results.append(
        e("p", "muted", "没有找到匹配项目，试试其他关键词或兼容条件。"),
      );
    const pages = e("div", "row content-pagination");
    const previous = button(
      "上一页",
      () => search(false, saved.page - 1),
      "quiet",
    );
    previous.disabled = saved.page === 0;
    const next = button("下一页", () => search(false, saved.page + 1), "quiet");
    next.disabled =
      response.offset + response.hits.length >= response.total_hits;
    pages.append(previous, next);
    results.append(pages);
  };
  const search = async (reset = true, page = 0) => {
    saved.query = query.value;
    saved.mc = mc.value.trim();
    saved.loader = loader.value;
    saved.page = reset ? 0 : page;
    const generation = ++saved.generation;
    saved.response = undefined;
    const filter: ContentFilter = {
      projectType: type,
      ...(saved.mc ? { minecraft: saved.mc } : {}),
      ...(usesLoader && saved.loader
        ? { loader: saved.loader as ContentFilter["loader"] }
        : {}),
      offset: saved.page * 40,
      limit: 40,
    };
    results.replaceChildren(e("p", "muted", "正在搜索…"));
    try {
      const response = await api("content.search", {
        query: saved.query,
        filter,
      });
      if (generation !== saved.generation) return;
      saved.response = response;
      render();
    } catch (error) {
      if (generation !== saved.generation) return;
      results.replaceChildren(
        e(
          "p",
          "error",
          `搜索失败：${error instanceof Error ? error.message : String(error)}`,
        ),
        button("重试搜索", () => search(false, saved.page), "quiet"),
      );
    }
  };
  query.oninput = () => {
    saved.query = query.value;
  };
  mc.oninput = () => {
    saved.mc = mc.value;
  };
  loader.onchange = () => {
    saved.loader = loader.value;
  };
  query.onkeydown = (event) => {
    if (event.key === "Enter") void search();
  };
  toolbar.append(
    field(type === "mod" ? "搜索 Mod" : `搜索${label}`, query),
    field("兼容版本", mc),
    ...(usesLoader ? [field("兼容加载器", loader)] : []),
    button("搜索", () => search(), "primary"),
  );
  searchPanel.append(
    toolbar,
    e("p", "muted content-source", "来源：Modrinth"),
    results,
  );
  show(searchPanel);
  if (saved.response) render();
  else void search();
  return host;
}
