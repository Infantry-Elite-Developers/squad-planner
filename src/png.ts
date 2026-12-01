import type { Map as LMap } from "leaflet";
import { tr } from "./i18n";
import { TOUCH } from "./touch";

const SKIP = [
  "sim-bar",
  "draw-bar",
  "leaflet-control-container",
  "sel-anchor",
  "peer-cursor",
  "leaflet-tile",
];
const PAD = 24;
const TARGET = TOUCH ? 1200 : 2200;

let current: LMap | null = null;
export const bindMap = (m: LMap | null) => {
  current = m;
};

const keep = (n: Node) => {
  if (!(n instanceof HTMLElement)) return true;
  if (SKIP.some((c) => n.classList.contains(c))) return false;
  if (n instanceof HTMLCanvasElement && (!n.width || !n.height)) return false;
  return true;
};

const frame = () =>
  new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

const waitTiles = async (map: LMap, timeoutMs = 8000) => {
  const pane = map.getPane("tilePane");
  if (!pane) return;
  const imgs = [...pane.querySelectorAll("img")];
  const pending = imgs.filter((img) => !img.complete);
  if (pending.length) {
    await Promise.race([
      Promise.all(
        pending.map(
          (img) =>
            new Promise<void>((res) => {
              img.addEventListener("load", () => res(), { once: true });
              img.addEventListener("error", () => res(), { once: true });
            }),
        ),
      ),
      new Promise<void>((res) => setTimeout(res, timeoutMs)),
    ]);
  }
  await Promise.all(
    [...pane.querySelectorAll("img")].map((img) =>
      img.complete && img.naturalWidth
        ? img.decode().catch(() => undefined)
        : Promise.resolve(),
    ),
  );
};

const stitchTiles = (map: LMap, el: HTMLElement, W: number, H: number) => {
  const pane = map.getPane("tilePane");
  const box = el.querySelector(".leaflet-container");
  if (!pane || !box) return null;
  const imgs = [...pane.querySelectorAll<HTMLImageElement>("img.leaflet-tile")];
  if (!imgs.length) return null;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  c.style.cssText = "position:absolute;left:0;top:0;pointer-events:none";
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const base = box.getBoundingClientRect();
  for (const img of imgs) {
    if (!img.complete || !img.naturalWidth) continue;
    const r = img.getBoundingClientRect();
    if (r.width > 0 && r.height > 0)
      ctx.drawImage(
        img,
        r.left - base.left,
        r.top - base.top,
        r.width,
        r.height,
      );
  }
  box.prepend(c);
  return c;
};

const fallbackComposite = (
  el: HTMLElement,
  stitched: HTMLCanvasElement | null,
  W: number,
  H: number,
) => {
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const ctx = out.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#0e0f12";
  ctx.fillRect(0, 0, W, H);
  const base = el.getBoundingClientRect();
  if (stitched) ctx.drawImage(stitched, 0, 0);
  for (const c of el.querySelectorAll("canvas")) {
    if (c === stitched || !c.width || !c.height) continue;
    const r = c.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      ctx.drawImage(c, r.left - base.left, r.top - base.top, r.width, r.height);
    }
  }
  return out;
};

export async function savePng(
  el: HTMLElement,
  name: string,
  w: number,
  h: number,
) {
  const map = current;
  if (!map) throw new Error("no map");
  const center = map.getCenter();
  const zoom = map.getZoom();
  const limits = map.options.maxBounds;
  const style = el.getAttribute("style");
  const z = Math.min(0, Math.round(Math.log2(TARGET / Math.max(w, h))));
  const W = Math.round(w * 2 ** z) + PAD * 2;
  const H = Math.round(h * 2 ** z) + PAD * 2;
  const curtain = document.createElement("div");
  curtain.style.cssText =
    "position:fixed;inset:0;z-index:9999;background:#0e0f12;display:grid;place-items:center;color:#e6e8ec;font:500 15px/1.4 system-ui,sans-serif;cursor:wait";
  curtain.textContent = `${tr("Сохранение")}…`;
  document.body.appendChild(curtain);
  el.style.cssText += `;position:fixed;left:0;top:0;z-index:1;width:${W}px;height:${H}px;flex:none`;
  let blob: Blob | null = null;
  let stitched: HTMLCanvasElement | null = null;
  try {
    await frame();
    map.setMaxBounds(null as never);
    map.invalidateSize({ animate: false });
    map.setView([-h / 2, w / 2], z, { animate: false });
    await frame();
    await waitTiles(map);
    await frame();
    stitched = stitchTiles(map, el, W, H);
    let out: HTMLCanvasElement | null = null;
    try {
      const { toCanvas } = await import("html-to-image");
      out = await toCanvas(el, {
        pixelRatio: 1,
        width: W,
        height: H,
        backgroundColor: "#0e0f12",
        skipAutoScale: true,
        cacheBust: false,
        fontEmbedCSS: "",
        filter: keep,
        style: { position: "relative", left: "0", top: "0" },
      });
    } catch (err) {
      console.error("[savePng] toCanvas failed, using canvas fallback:", err);
      out = fallbackComposite(el, stitched, W, H);
    }
    if (out) {
      blob = await new Promise<Blob | null>((r) =>
        out!.toBlob(r, "image/jpeg", 0.9),
      );
    }
  } finally {
    stitched?.remove();
    if (style === null) el.removeAttribute("style");
    else el.setAttribute("style", style);
    map.invalidateSize({ animate: false });
    map.setView(center, zoom, { animate: false });
    if (limits) map.setMaxBounds(limits);
    curtain.remove();
  }
  if (!blob) throw new Error("empty image");
  const file = new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  if (TOUCH && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as DOMException)?.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.jpg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
