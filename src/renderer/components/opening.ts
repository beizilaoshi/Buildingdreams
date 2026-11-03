import type { Settings } from "../../shared/types";
import { e, button } from "../ui";
export async function playOpening(settings: Settings): Promise<void> {
  if (
    !settings.openingEnabled ||
    settings.reducedMotion ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  await new Promise<void>((resolve) => {
    const node = e("div", `opening ${settings.openingTheme}`);
    node.setAttribute("role", "dialog");
    node.setAttribute("aria-label", "筑梦开场");
    node.style.setProperty(
      "--opening-duration",
      `${2400 / (settings.openingSpeed * settings.animationSpeed)}ms`,
    );
    const ring = e("div", "opening-ring");
    const mark = document.createElement("img");
    mark.src = `./assets/logos/${settings.openingTheme === "aurora" ? "liquid" : "lunar"}.svg`;
    mark.alt = "筑梦标识";
    ring.append(mark);
    node.append(
      ring,
      e("h1", "", "筑 梦"),
      e("p", "eyebrow", "LET YOUR WORLDS BEGIN"),
    );
    if (settings.particles)
      for (let i = 0; i < 28; i++) {
        const dot = e("i", "particle");
        dot.style.setProperty("--i", String(i));
        node.append(dot);
      }
    let timer: ReturnType<typeof setTimeout>;
    const end = () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", key);
      node.remove();
      document.querySelector<HTMLElement>("#app")!.inert = false;
      resolve();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") end();
    };
    node.append(button("跳过开场 · Esc", end, "opening-skip"));
    node.onclick = end;
    document.body.append(node);
    document.querySelector<HTMLElement>("#app")!.inert = true;
    node.querySelector<HTMLButtonElement>("button")!.focus();
    document.addEventListener("keydown", key);
    timer = setTimeout(
      end,
      2400 / (settings.openingSpeed * settings.animationSpeed),
    );
  });
}
