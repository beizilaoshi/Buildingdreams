import type { ContentKind } from "../../shared/content";
import { choice } from "../components/choice";
import { contentSearch } from "../components/content-browser";
import { e, heading } from "../ui";
export function mods() {
  const node = e("div", "mods-view");
  node.append(
    heading("模组", "发现与收藏模组，通过快速安装选择目标游戏。"),
  );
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
  };
  categories.onchange = showCategory;
  showCategory();
  node.append(categories, browser);
  return node;
}
