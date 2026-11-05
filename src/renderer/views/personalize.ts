import { choice } from "../components/choice";
import {
  api,
  state,
  e,
  button,
  heading,
  panel,
  field,
  input,
  notify,
} from "../ui";
import { applySettings } from "../components/glass";
import { playOpening } from "../components/opening";
import type { Settings } from "../../shared/types";
import { DEFAULT_SETTINGS } from "../../shared/settings";
export function personalize() {
  const node = e("div");
  node.append(
    heading(
      "个性化",
      "光影、玻璃与动效，随心而动。所有修改即时生效并自动保存。",
    ),
  );
  const save = async (patch: Partial<Settings>) => {
    state.settings = await api("settings.patch", patch);
    applySettings(state.settings);
    for (const item of Array.from(
      gallery.querySelectorAll<HTMLButtonElement>("[data-wallpaper]"),
    ))
      item.setAttribute(
        "aria-pressed",
        String(item.dataset.wallpaper === state.settings.wallpaper),
      );
  };
  const wallpapers = panel("窗外的风景");
  const gallery = e("div", "wallpaper-gallery");
  for (const [id, title, file] of [
    ["moon-lake", "月映湖", "moonlake"],
    ["aurora", "极光", "aurora"],
    ["garden", "花园", "garden"],
    ["dunes", "沙丘", "dunes"],
    ["bloom-light", "晨光", "bloom-light"],
    ["bloom-dark", "暮色", "bloom-dark"],
  ]) {
    const choice = button(
      title,
      () => save({ wallpaper: "builtin:" + id }),
      "wallpaper-choice",
    );
    choice.dataset.wallpaper = "builtin:" + id;
    choice.setAttribute(
      "aria-pressed",
      String(state.settings.wallpaper === "builtin:" + id),
    );
    choice.style.backgroundImage = `linear-gradient(transparent,#101628aa),url("./assets/${file}.png")`;
    gallery.append(choice);
  }
  wallpapers.append(
    gallery,
    button(
      "导入本地壁纸",
      async () => {
        const path = await api("dialog.choose", "wallpaper");
        if (path) await save({ wallpaper: path });
      },
      "quiet",
    ),
  );
  node.append(wallpapers);
  const glass = panel("光影与玻璃", "边缘微光与局部折射随鼠标移动。");
  const grid = e("div", "form-grid");
  const choices = <K extends keyof Settings>(
    key: K,
    label: string,
    options: [string, string][],
  ) => {
    const control = choice(options, String(state.settings[key]));
    control.onchange = () => void save({ [key]: control.value }).catch(notify);
    grid.append(field(label, control));
  };
  const range = (
    key: keyof Settings,
    label: string,
    min: number,
    max: number,
    step: number,
  ) => {
    const wrap = e("div", "range-control");
    const control = input(String(state.settings[key]));
    control.type = "range";
    control.min = String(min);
    control.max = String(max);
    control.step = String(step);
    const output = e("output", "", control.value);
    control.oninput = () => {
      output.textContent = control.value;
      applySettings({ ...state.settings, [key]: Number(control.value) });
    };
    control.onchange = () =>
      void save({ [key]: Number(control.value) }).catch(notify);
    wrap.append(control, output);
    control.setAttribute("aria-label", label);
    grid.append(field(label, wrap));
  };
  const check = (key: keyof Settings, label: string) => {
    const control = input();
    control.type = "checkbox";
    control.checked = Boolean(state.settings[key]);
    control.onchange = () =>
      void save({ [key]: control.checked }).catch(notify);
    grid.append(field(label, control));
  };
  choices("theme", "主题", [
    ["dark", "深色"],
    ["light", "浅色"],
    ["system", "跟随系统"],
  ]);
  choices("wallpaperFit", "壁纸填充", [
    ["cover", "填满"],
    ["contain", "完整显示"],
    ["stretch", "拉伸"],
  ]);
  range("wallpaperBrightness", "壁纸亮度", 0, 1, 0.01);
  range("wallpaperBlur", "壁纸模糊", 0, 100, 1);
  range("glassOpacity", "玻璃不透明度", 0, 1, 0.01);
  range("glassBlur", "玻璃模糊", 0, 100, 1);
  range("glassRefraction", "玻璃折射", 0, 1, 0.01);
  range("cornerRadius", "圆角", 0, 48, 1);
  const color = input(state.settings.accentColor);
  color.type = "color";
  color.oninput = () => void save({ accentColor: color.value }).catch(notify);
  grid.append(field("强调色", color));
  choices("density", "界面密度", [
    ["comfortable", "舒适"],
    ["compact", "紧凑"],
  ]);

  glass.append(grid);
  node.append(glass);
  const motion = panel(
    "梦境凝光",
    "2.4 秒的筑梦启程，也可以选择安静地直达。系统的减少动态效果偏好始终优先。",
  );
  const motionGrid = e("div", "form-grid");
  const before = grid.childElementCount;
  choices("openingTheme", "开场主题", [
    ["dream", "月光凝梦"],
    ["aurora", "流光极夜"],
    ["minimal", "极简"],
  ]);
  range("openingSpeed", "开场速度", 0.25, 4, 0.25);
  range("animationSpeed", "界面动画速度", 0.25, 4, 0.25);
  check("openingEnabled", "启用开场");
  check("particles", "粒子效果");
  check("parallax", "鼠标光影");
  check("reducedMotion", "减少动态效果");
  while (grid.childElementCount > before)
    motionGrid.append(grid.children[before]);
  motion.append(
    motionGrid,
    button(
      "预览开场",
      () => playOpening({ ...state.settings, openingEnabled: true }),
      "primary",
    ),
    button(
      "恢复默认外观",
      async () => {
        const {
          javaPath,
          memoryMb,
          javaArgs,
          gameDirectory,
          microsoftClientId,
          ...appearance
        } = DEFAULT_SETTINGS;
        state.settings = await api("settings.patch", appearance);
        applySettings(state.settings);
        window.dispatchEvent(
          new CustomEvent("navigate", { detail: "personalize" }),
        );
      },
      "quiet",
    ),
  );
  node.append(motion);
  return node;
}
