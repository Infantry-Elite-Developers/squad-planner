import type { Map as LMap } from "leaflet";

const SKIP = ["sim-bar", "draw-bar", "leaflet-control-container", "sel-anchor", "peer-cursor"];
const PAD = 24;
const MAX = 2 ** 24;

let current: LMap | null = null;
export const bindMap = (m: LMap | null) => {
  current = m;
};

const keep = (n: Node) =>
  !(n instanceof HTMLElement && SKIP.some((c) => n.classList.contains(c)));

const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

export async function savePng(el: HTMLElement, name: string, w: number, h: number) {
  const map = current;
  if (!map) throw new Error("no map");
  const center = map.getCenter();
  const zoom = map.getZoom();
  const limits = map.options.maxBounds;
  const style = el.getAttribute("style");
  const z = Math.min(0, Math.floor(2 * Math.log2(MAX / ((w + PAD * 2) * (h + PAD * 2)))) / 4);
  const W = Math.round(w * 2 ** z) + PAD * 2;
  const H = Math.round(h * 2 ** z) + PAD * 2;
  el.style.cssText += `;position:fixed;left:0;top:0;z-index:-1;width:${W}px;height:${H}px;flex:none`;
  let blob: Blob | null = null;
  try {
    map.setMaxBounds(null as never);
    map.invalidateSize({ animate: false });
    map.setView([-h / 2, w / 2], z, { animate: false });
    await frame();
    const { toCanvas } = await import("html-to-image");
    const out = await toCanvas(el, {
      pixelRatio: 1,
      width: W,
      height: H,
      backgroundColor: "#0e0f12",
      filter: keep,
      style: { position: "relative", left: "0", top: "0" },
    });
    blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/jpeg", 0.92));
  } finally {
    if (style === null) el.removeAttribute("style");
    else el.setAttribute("style", style);
    map.invalidateSize({ animate: false });
    map.setView(center, zoom, { animate: false });
    if (limits) map.setMaxBounds(limits);
  }
  if (!blob) throw new Error("empty image");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.jpg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
