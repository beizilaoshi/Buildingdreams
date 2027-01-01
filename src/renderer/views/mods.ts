import type { ContentKind } from "../../shared/content";
import { choice } from "../components/choice";
import { contentSearch } from "../components/content-browser";
import { bedrockContent } from "../components/bedrock-content";
import { e } from "../ui";
import "./mods.css";
export function mods() {
  const node = e("div", "mods-view");
  const header = e("header", "page-heading mods-heading");
  const edition = choice([["java", "Java 版"], ["bedrock", "基岩版"]], "java");
  edition.classList.add("mods-edition");
  edition.setAttribute("aria-label", "游戏版本类型");
  header.append(e("h1", "", "模组下载"), edition);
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
  categories.classList.add("mods-categories");
  const browser = e("div", "mods-browser");
  const showCategory = () => {
    browser.replaceChildren(edition.value === "bedrock"
      ? bedrockContent()
      : contentSearch(categories.value as ContentKind, categories));
    const scroller = node.closest(".content");
    if (scroller) scroller.scrollTop = 0;
  };
  edition.onchange = showCategory;
  categories.onchange = showCategory;
  showCategory();
  node.append(header, browser);
  return node;
}
