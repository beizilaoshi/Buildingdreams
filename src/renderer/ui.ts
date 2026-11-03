import { notify } from "./components/toast";
export { notify } from "./components/toast";
import type {
  Settings,
  Instance,
  AccountSummary,
  TaskSnapshot,
  CommandMap,
} from "../shared/types";
export const api = <K extends keyof CommandMap>(
  command: K,
  payload: CommandMap[K]["payload"],
) => window.launcher.invoke(command, payload);
function readFavorites(): string[] {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem("favorites") ?? "[]",
    );
    return Array.isArray(saved)
      ? saved.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}
export const state = {
  settings: null as unknown as Settings,
  instances: [] as Instance[],
  accounts: [] as AccountSummary[],
  tasks: [] as TaskSnapshot[],
  instanceId: localStorage.getItem("instance") ?? "",
  accountId: localStorage.getItem("account") ?? "",
  page: "home",
  favorites: new Set<string>(readFavorites()),
};
export const selected = () =>
  state.instances.find((x) => x.id === state.instanceId) ?? state.instances[0];
export const account = () =>
  state.accounts.find((x) => x.id === state.accountId) ?? state.accounts[0];
export async function refresh() {
  [state.instances, state.accounts, state.tasks] = await Promise.all([
    api("instances.list", undefined),
    api("accounts.list", undefined),
    api("tasks.list", undefined),
  ]);
}
export const e = (tag: string, className = "", text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};
export function button(text: string, action: () => unknown, className = "") {
  const node = e("button", className, text) as HTMLButtonElement;
  node.type = "button";
  node.onclick = () => {
    try {
      const result = action();
      if (result instanceof Promise) void result.catch(notify);
    } catch (error) {
      notify(error);
    }
  };
  return node;
}
export function field(label: string, input: HTMLElement) {
  const node = e("label", "field");
  node.append(e("span", "field-label", label), input);
  input.setAttribute("aria-label", label);
  return node;
}
export function input(value = "", placeholder = "") {
  const node = document.createElement("input");
  node.value = value;
  node.placeholder = placeholder;
  return node;
}
export function select(options: [string, string][], value = "") {
  const node = document.createElement("select");
  for (const [id, label] of options) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = label;
    node.append(option);
  }
  node.value = value;
  return node;
}
export function panel(title: string, subtitle = "") {
  const node = e("section", "glass panel");
  node.append(e("h2", "", title));
  if (subtitle) node.append(e("p", "muted", subtitle));
  return node;
}
export function heading(title: string, subtitle: string) {
  const node = e("header", "page-heading");
  node.append(
    e("p", "eyebrow", "YOUR NEXT ADVENTURE"),
    e("h1", "", title),
    e("p", "muted", subtitle),
  );
  return node;
}
export const go = (page: string) =>
  window.dispatchEvent(new CustomEvent("navigate", { detail: page }));
export function instancePicker() {
  const node = select(
    state.instances.length
      ? state.instances.map((x) => [x.id, x.name])
      : [["", "暂无游戏实例"]],
    selected()?.id,
  );
  node.disabled = !state.instances.length;
  node.setAttribute("aria-label", "当前实例");
  node.onchange = () => {
    state.instanceId = node.value;
    localStorage.setItem("instance", node.value);
    go(state.page);
  };
  return node;
}
export function persistFavorite(id: string) {
  state.favorites.has(id)
    ? state.favorites.delete(id)
    : state.favorites.add(id);
  localStorage.setItem("favorites", JSON.stringify([...state.favorites]));
}
