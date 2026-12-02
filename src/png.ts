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

const drawBox = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  bg: string,
  borderW: number,
  borderColor: string,
) => {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fill();
  }
  if (borderW > 0 && borderColor) {
    ctx.lineWidth = borderW;
    ctx.strokeStyle = borderColor;
    ctx.stroke();
  }
};

const renderDirectCanvas = async (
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
  const box = el.querySelector(".leaflet-container") ?? el;
  const base = box.getBoundingClientRect();

  if (stitched) ctx.drawImage(stitched, 0, 0);

  for (const c of box.querySelectorAll("canvas")) {
    if (c === stitched || !c.width || !c.height) continue;
    const r = c.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      ctx.drawImage(c, r.left - base.left, r.top - base.top, r.width, r.height);
    }
  }

  for (const pane of box.querySelectorAll(
    ".leaflet-marker-pane, .leaflet-tooltip-pane",
  )) {
    for (const node of pane.querySelectorAll<HTMLElement>("*")) {
      const cs = getComputedStyle(node);
      if (
        cs.display === "none" ||
        cs.visibility === "hidden" ||
        Number(cs.opacity) === 0
      )
        continue;
      if (node.parentElement?.classList.contains("arrow-head")) {
        const blw = parseFloat(cs.borderLeftWidth) || 0;
        const btw = parseFloat(cs.borderTopWidth) || 0;
        const bbw = parseFloat(cs.borderBottomWidth) || 0;
        const blc = cs.borderLeftColor;
        if (blw > 0 && blc && blc !== "rgba(0, 0, 0, 0)") {
          const r = node.getBoundingClientRect();
          const cx = r.left - base.left + r.width / 2;
          const cy = r.top - base.top + r.height / 2;
          const rot = node.style.transform.match(/rotate\(([-\d.]+)deg\)/);
          const deg = rot ? Number(rot[1]) : 0;
          ctx.save();
          ctx.globalAlpha = Number(cs.opacity) || 1;
          ctx.translate(cx, cy);
          ctx.rotate((deg * Math.PI) / 180);
          ctx.beginPath();
          ctx.moveTo(-blw / 2, -btw);
          ctx.lineTo(blw / 2, 0);
          ctx.lineTo(-blw / 2, bbw);
          ctx.closePath();
          ctx.fillStyle = blc;
          ctx.fill();
          ctx.restore();
        }
        continue;
      }
      const bg =
        cs.backgroundColor &&
        cs.backgroundColor !== "rgba(0, 0, 0, 0)" &&
        cs.backgroundColor !== "transparent"
          ? cs.backgroundColor
          : "";
      const bw = parseFloat(cs.borderTopWidth) || 0;
      const bc =
        bw > 0 &&
        cs.borderTopStyle !== "none" &&
        cs.borderTopColor !== "rgba(0, 0, 0, 0)"
          ? cs.borderTopColor
          : "";
      if (!bg && !bc) continue;
      const r = node.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const rad = parseFloat(cs.borderTopLeftRadius) || 0;
      ctx.save();
      ctx.globalAlpha = Number(cs.opacity) || 1;
      drawBox(
        ctx,
        r.left - base.left,
        r.top - base.top,
        r.width,
        r.height,
        rad,
        bg,
        bw,
        bc,
      );
      ctx.restore();
    }
  }

  for (const img of box.querySelectorAll<HTMLImageElement>(
    ".leaflet-marker-pane img, .leaflet-tooltip-pane img",
  )) {
    if (!img.complete || !img.naturalWidth) continue;
    const r = img.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const wrap = img.closest<HTMLElement>("[style*='rotate']");
    const rot = wrap?.style.transform.match(/rotate\(([-\d.]+)deg\)/);
    const deg = rot ? Number(rot[1]) : 0;
    if (deg) {
      ctx.save();
      ctx.translate(
        r.left - base.left + r.width / 2,
        r.top - base.top + r.height / 2,
      );
      ctx.rotate((deg * Math.PI) / 180);
      ctx.drawImage(img, -r.width / 2, -r.height / 2, r.width, r.height);
      ctx.restore();
    } else {
      ctx.drawImage(
        img,
        r.left - base.left,
        r.top - base.top,
        r.width,
        r.height,
      );
    }
  }
  for (const svg of box.querySelectorAll<SVGSVGElement>(
    ".leaflet-marker-pane svg, .leaflet-tooltip-pane svg",
  )) {
    const cs = getComputedStyle(svg);
    if (
      cs.display === "none" ||
      cs.visibility === "hidden" ||
      Number(cs.opacity) === 0
    )
      continue;
    const r = svg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const w = parseFloat(cs.width) || r.width;
    const h = parseFloat(cs.height) || r.height;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(w));
    clone.setAttribute("height", String(h));
    if (cs.color) clone.style.color = cs.color;
    const origShapes = svg.querySelectorAll(
      "path, polygon, polyline, rect, circle, ellipse, line",
    );
    const cloneShapes = clone.querySelectorAll(
      "path, polygon, polyline, rect, circle, ellipse, line",
    );
    origShapes.forEach((el, idx) => {
      const scs = getComputedStyle(el);
      const target = cloneShapes[idx] as SVGElement | undefined;
      if (!target) return;
      if (scs.fill && scs.fill !== "none")
        target.setAttribute("fill", scs.fill);
      if (scs.stroke && scs.stroke !== "none") {
        target.setAttribute("stroke", scs.stroke);
        target.setAttribute("stroke-width", scs.strokeWidth);
      }
    });
    const xml = new XMLSerializer().serializeToString(clone);
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    const img = await new Promise<HTMLImageElement | null>((res) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = url;
    });
    if (!img) continue;
    const wrap = svg.closest<HTMLElement>("[style*='rotate']");
    const rot = wrap?.style.transform.match(/rotate\(([-\d.]+)deg\)/);
    const deg = rot ? Number(rot[1]) : 0;
    ctx.save();
    ctx.globalAlpha = Number(cs.opacity) || 1;
    if (deg) {
      ctx.translate(
        r.left - base.left + r.width / 2,
        r.top - base.top + r.height / 2,
      );
      ctx.rotate((deg * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else {
      ctx.drawImage(img, r.left - base.left, r.top - base.top, w, h);
    }
    ctx.restore();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const range = document.createRange();
  for (const pane of box.querySelectorAll(
    ".leaflet-marker-pane, .leaflet-tooltip-pane",
  )) {
    const walker = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = node.nodeValue?.trim();
      const parent = node.parentElement;
      if (!text || !parent) continue;
      const cs = getComputedStyle(parent);
      if (
        cs.display === "none" ||
        cs.visibility === "hidden" ||
        Number(cs.opacity) === 0
      )
        continue;
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const x = r.left - base.left + r.width / 2;
      const y = r.top - base.top + r.height / 2;
      const hasBg = (() => {
        for (
          let cur: HTMLElement | null = parent, i = 0;
          cur && i < 3;
          cur = cur.parentElement, i++
        ) {
          const bg = getComputedStyle(cur).backgroundColor;
          if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent")
            return true;
        }
        return false;
      })();
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if (!hasBg) {
        ctx.strokeStyle = "rgba(0,0,0,0.85)";
        ctx.lineWidth = 2.5;
        ctx.lineJoin = "round";
        ctx.strokeText(text, x, y);
      }
      ctx.fillStyle = cs.color || "#ffffff";
      ctx.fillText(text, x, y);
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
  el.style.cssText += `;position:fixed;left:0;top:0;z-index:1;width:${W}px;height:${H}px;max-width:none;max-height:none;flex:none`;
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
    if (TOUCH) {
      out = await renderDirectCanvas(el, stitched, W, H);
    } else {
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
        console.error("[savePng] toCanvas failed, using direct canvas:", err);
        out = await renderDirectCanvas(el, stitched, W, H);
      }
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
