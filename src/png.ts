import { toCanvas } from "html-to-image";

const SKIP = ["sim-bar", "draw-bar", "leaflet-control-container", "sel-anchor", "peer-cursor"];
const RATIO = 2;
const PAD = 24;

const keep = (n: Node) =>
  !(n instanceof HTMLElement && SKIP.some((c) => n.classList.contains(c)));

export async function savePng(el: HTMLElement, name: string) {
  const full = await toCanvas(el, {
    pixelRatio: RATIO,
    backgroundColor: "#0e0f12",
    filter: keep,
  });
  const box = el.getBoundingClientRect();
  const img = el.querySelector(".leaflet-image-layer")?.getBoundingClientRect() ?? box;
  const x = Math.max(img.left - PAD, box.left) - box.left;
  const y = Math.max(img.top - PAD, box.top) - box.top;
  const w = Math.min(img.right + PAD, box.right) - box.left - x;
  const h = Math.min(img.bottom + PAD, box.bottom) - box.top - y;
  const out = document.createElement("canvas");
  out.width = Math.round(w * RATIO);
  out.height = Math.round(h * RATIO);
  out
    .getContext("2d")!
    .drawImage(full, x * RATIO, y * RATIO, out.width, out.height, 0, 0, out.width, out.height);
  const blob = await new Promise<Blob | null>((r) => out.toBlob(r));
  if (!blob) throw new Error("empty image");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
