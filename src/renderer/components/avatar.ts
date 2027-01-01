import { api, account, e } from "../ui";
import type { AccountSummary } from "../../shared/types";

export function drawDefaultSteveHead(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const pixels = ["00000000", "00000000", "00000000", "00111100", "01111110", "01233421", "01166110", "00111100"];
  const colors = ["#563a28", "#c99a72", "#a87352", "#f4eee0", "#3c78b5", "#243f68", "#75483b"];
  pixels.forEach((row, y) => [...row].forEach((color, x) => { ctx.fillStyle = colors[Number(color)]; ctx.fillRect(x, y, 1, 1); }));
}
/** Minecraft's head UVs, with legacy opaque unused hat pixels suppressed. */
export function drawSkinHead(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 8, 8);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 8, 8, 8, 8, 0, 0, 8, 8);
  if (image.naturalHeight === 32) {
    const probe = document.createElement("canvas");
    probe.width = 32; probe.height = 32;
    const p = probe.getContext("2d")!;
    p.drawImage(image, 32, 0, 32, 32, 0, 0, 32, 32);
    const rgba = p.getImageData(0, 0, 32, 32).data;
    if (rgba.every((v, i) => i % 4 !== 3 || v >= 128)) return;
  }
  ctx.drawImage(image, 40, 8, 8, 8, 0, 0, 8, 8);
}
export function avatar(identity: AccountSummary | undefined, mode:'compact'|'head'|'model'='compact') {
  const node = e("div", `player-avatar avatar-mode-${mode}`);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  canvas.className = "avatar-head";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", identity ? `${identity.name} 的 Steve 默认头像` : "Steve 默认头像");
  drawDefaultSteveHead(canvas);
  const preview = document.createElement("canvas");
  preview.className = "avatar-skin-3d";
  preview.width = 70;
  preview.height = 76;
  preview.hidden = true;
  preview.setAttribute("role", "img");
  preview.setAttribute("aria-label", identity ? `${identity.name} 的 3D Minecraft 皮肤预览，可拖动旋转` : "3D Minecraft 皮肤预览");
  const status = e("p", "muted avatar-status", identity?.kind === "microsoft" ? "获取皮肤中" : "Steve 头像");
  node.append(canvas, preview, status);
  const current = () => node.isConnected && account()?.id === identity?.id;
  if (identity) {
    void api("accounts.appearance", identity.id).then(async (result) => {
      if (!current() || result.accountId !== identity.id) return;
      if (result.source !== "default") {
        const image = new Image();
        image.src = result.png;
        await image.decode();
        if (!current()) return;
        drawSkinHead(canvas, image);
        canvas.setAttribute("aria-label", `${identity.name} 的 Minecraft 皮肤头像`);
        if(mode==='head'){status.textContent='';return;}
        try {
          const { SkinViewer, IdleAnimation } = await import("skinview3d");
          if (!current()) return;
          const viewer = new SkinViewer({
            canvas: preview,
            width: mode==='model'?240:70,
            height: mode==='model'?210:76,
            pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
            skin: result.png,
            cape: result.source === 'official' ? result.capePng : undefined,
            model: result.model ? result.model === "slim" ? "slim" : "default" : "auto-detect",
            fov: 34,
            zoom: 0.88,
            enableControls: true,
            animation: new IdleAnimation(),
          });
          viewer.playerObject.rotation.y = 0.42;
          viewer.autoRotate = true;
          viewer.autoRotateSpeed = 0.45;
          viewer.controls.enableZoom = false;
          canvas.hidden = true;
          preview.hidden = false;
          status.textContent = "拖动旋转";
          const release = () => {
            if (node.isConnected) return;
            viewer.dispose();
            observer.disconnect();
            document.removeEventListener("visibilitychange", visibility);
          };
          const observer = new MutationObserver(release);
          observer.observe(document.body, { childList: true, subtree: true });
          const visibility = () => { if (!viewer.disposed) viewer.renderPaused = document.hidden || !node.isConnected; };
          document.addEventListener("visibilitychange", visibility);
        } catch {
          if (current()) status.textContent = "3D 预览不可用 · 已显示皮肤头像";
        }
        if (current() && status.textContent !== "拖动旋转" && !status.textContent.startsWith("3D 预览不可用"))
          status.textContent = result.source === "custom" ? "启动器自定义皮肤" : result.source==='external'?'外置账号皮肤':"正版皮肤";
      } else status.textContent = result.reason === "unavailable" ? "皮肤暂不可用 · Steve 头像" : "Steve 头像";
    }).catch(() => { if (current()) status.textContent = "皮肤暂不可用 · Steve 头像"; });
  }
  return node;
}
