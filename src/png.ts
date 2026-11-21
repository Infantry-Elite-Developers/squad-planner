import { toBlob } from "html-to-image";

const SKIP = ["sim-bar", "draw-bar", "leaflet-control-container", "sel-anchor", "peer-cursor"];

const keep = (n: Node) =>
  !(n instanceof HTMLElement && SKIP.some((c) => n.classList.contains(c)));

export async function savePng(el: HTMLElement, name: string) {
  const blob = await toBlob(el, {
    pixelRatio: 2,
    backgroundColor: "#0e0f12",
    filter: keep,
  });
  if (!blob) throw new Error("empty image");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
