import type { Map as LMap } from "leaflet";
import { tr } from "./i18n";
import { TOUCH } from "./touch";

const SKIP = [
  "sim-bar",
  "draw-bar",
  "leaflet-control-container",
  "sel-anchor",
  "leaflet-popup",
  "vx",
  "fire-knob",
  "peer-cursor",
  "leaflet-tile",
  "map-base",
];
const PAD = 24;
const WEBKIT =
  /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium/.test(navigator.userAgent);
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

const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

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
      img.complete && img.naturalWidth ? img.decode().catch(() => undefined) : Promise.resolve(),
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
      ctx.drawImage(img, r.left - base.left, r.top - base.top, r.width, r.height);
  }
  box.prepend(c);
  return c;
};

const isColor = (c: string) => !!c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent";

const getAngle = (el: Element, stopAt: Element) => {
  let rad = 0;
  for (let cur: Element | null = el; cur && cur !== stopAt; cur = cur.parentElement) {
    const t = getComputedStyle(cur).transform;
    if (!t || t === "none") continue;
    try {
      const m = new DOMMatrix(t);
      if (m.b !== 0 || m.a !== 1) rad += Math.atan2(m.b, m.a);
    } catch {
      /* ignore invalid matrix */
    }
  }
  return rad;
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
  borderStyle: string,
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
    if (borderStyle === "dashed") ctx.setLineDash([6, 4]);
    else if (borderStyle === "dotted") ctx.setLineDash([2, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
};

const drawBorderTriangle = (
  ctx: CanvasRenderingContext2D,
  cs: CSSStyleDeclaration,
  cx: number,
  cy: number,
  rad: number,
) => {
  const blw = parseFloat(cs.borderLeftWidth) || 0;
  const brw = parseFloat(cs.borderRightWidth) || 0;
  const btw = parseFloat(cs.borderTopWidth) || 0;
  const bbw = parseFloat(cs.borderBottomWidth) || 0;
  const sides = [
    { w: blw, c: cs.borderLeftColor, dir: "r" as const },
    { w: brw, c: cs.borderRightColor, dir: "l" as const },
    { w: btw, c: cs.borderTopColor, dir: "d" as const },
    { w: bbw, c: cs.borderBottomColor, dir: "u" as const },
  ].filter((s) => s.w > 0 && isColor(s.c));
  if (sides.length !== 1) return false;
  const s = sides[0];
  ctx.save();
  ctx.globalAlpha = Number(cs.opacity) || 1;
  ctx.translate(cx, cy);
  if (rad) ctx.rotate(rad);
  ctx.beginPath();
  if (s.dir === "r") {
    ctx.moveTo(-blw / 2, -btw);
    ctx.lineTo(blw / 2, 0);
    ctx.lineTo(-blw / 2, bbw);
  } else if (s.dir === "l") {
    ctx.moveTo(brw / 2, -btw);
    ctx.lineTo(-brw / 2, 0);
    ctx.lineTo(brw / 2, bbw);
  } else if (s.dir === "d") {
    ctx.moveTo(-blw, -btw / 2);
    ctx.lineTo(brw, -btw / 2);
    ctx.lineTo(0, btw / 2);
  } else {
    ctx.moveTo(-blw, bbw / 2);
    ctx.lineTo(brw, bbw / 2);
    ctx.lineTo(0, -bbw / 2);
  }
  ctx.closePath();
  ctx.fillStyle = s.c;
  ctx.fill();
  ctx.restore();
  return true;
};

const SHAPES = "path, polygon, polyline, rect, circle, ellipse, line";

const inlineInk = (el: HTMLElement) => {
  const back: (() => void)[] = [];
  const shapes = [...el.querySelectorAll<SVGElement>(".leaflet-marker-pane svg")].flatMap((svg) => [
    ...svg.querySelectorAll<SVGElement>(SHAPES),
  ]);
  const inks = shapes.map((shape) => {
    const { fill, stroke, strokeWidth } = getComputedStyle(shape);
    return { fill, stroke, strokeWidth };
  });
  shapes.forEach((shape, i) => {
    const was = shape.getAttribute("style");
    Object.assign(shape.style, inks[i]);
    back.push(() =>
      was === null ? shape.removeAttribute("style") : shape.setAttribute("style", was),
    );
  });
  return () => back.forEach((f) => f());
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

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const range = document.createRange();

  const paintCanvas = (c: HTMLCanvasElement) => {
    if (c === stitched || !c.width || !c.height) return;
    const r = c.getBoundingClientRect();
    if (r.width > 0 && r.height > 0)
      ctx.drawImage(c, r.left - base.left, r.top - base.top, r.width, r.height);
  };
  const paintBox = (node: HTMLElement, pane: Element) => {
    const cs = getComputedStyle(node);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return;
    const r = node.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const cx = r.left - base.left + r.width / 2;
    const cy = r.top - base.top + r.height / 2;
    const rad = getAngle(node, pane);

    if (node.clientWidth === 0 && node.clientHeight === 0) {
      if (drawBorderTriangle(ctx, cs, cx, cy, rad)) return;
    }

    const bg = isColor(cs.backgroundColor) ? cs.backgroundColor : "";
    const bw = parseFloat(cs.borderTopWidth) || 0;
    const bc =
      bw > 0 && cs.borderTopStyle !== "none" && isColor(cs.borderTopColor) ? cs.borderTopColor : "";
    if (!bg && !bc) return;

    const w = Math.abs(rad) > 0.001 ? node.offsetWidth || r.width : r.width;
    const h = Math.abs(rad) > 0.001 ? node.offsetHeight || r.height : r.height;
    const corner = parseFloat(cs.borderTopLeftRadius) || 0;
    ctx.save();
    ctx.globalAlpha = Number(cs.opacity) || 1;
    if (Math.abs(rad) > 0.001) {
      ctx.translate(cx, cy);
      ctx.rotate(rad);
      drawBox(ctx, -w / 2, -h / 2, w, h, corner, bg, bw, bc, cs.borderTopStyle);
    } else {
      drawBox(
        ctx,
        r.left - base.left,
        r.top - base.top,
        w,
        h,
        corner,
        bg,
        bw,
        bc,
        cs.borderTopStyle,
      );
    }
    ctx.restore();
  };
  const paintImg = (img: HTMLImageElement, pane: Element) => {
    if (!img.complete || !img.naturalWidth) return;
    const cs = getComputedStyle(img);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return;
    const r = img.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const rad = getAngle(img, pane);
    const w = Math.abs(rad) > 0.001 ? parseFloat(cs.width) || r.width : r.width;
    const h = Math.abs(rad) > 0.001 ? parseFloat(cs.height) || r.height : r.height;
    ctx.save();
    ctx.globalAlpha = Number(cs.opacity) || 1;
    if (Math.abs(rad) > 0.001) {
      ctx.translate(r.left - base.left + r.width / 2, r.top - base.top + r.height / 2);
      ctx.rotate(rad);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else {
      ctx.drawImage(img, r.left - base.left, r.top - base.top, w, h);
    }
    ctx.restore();
  };
  const paintSvg = async (svg: SVGSVGElement, pane: Element) => {
    const cs = getComputedStyle(svg);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return;
    const r = svg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const rad = getAngle(svg, pane);
    const w = Math.abs(rad) > 0.001 ? parseFloat(cs.width) || r.width : r.width;
    const h = Math.abs(rad) > 0.001 ? parseFloat(cs.height) || r.height : r.height;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(w));
    clone.setAttribute("height", String(h));
    if (cs.color) clone.style.color = cs.color;
    const origShapes = svg.querySelectorAll("path, polygon, polyline, rect, circle, ellipse, line");
    const cloneShapes = clone.querySelectorAll(
      "path, polygon, polyline, rect, circle, ellipse, line",
    );
    origShapes.forEach((shape, idx) => {
      const scs = getComputedStyle(shape);
      const target = cloneShapes[idx] as SVGElement | undefined;
      if (!target) return;
      if (scs.fill && scs.fill !== "none") target.setAttribute("fill", scs.fill);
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
    if (!img) return;
    ctx.save();
    ctx.globalAlpha = Number(cs.opacity) || 1;
    if (Math.abs(rad) > 0.001) {
      ctx.translate(r.left - base.left + r.width / 2, r.top - base.top + r.height / 2);
      ctx.rotate(rad);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else {
      ctx.drawImage(img, r.left - base.left, r.top - base.top, w, h);
    }
    ctx.restore();
  };
  const paintText = (node: Node) => {
    const text = node.nodeValue?.trim();
    const parent = node.parentElement;
    if (!text || !parent) return;
    const cs = getComputedStyle(parent);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return;
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const x = r.left - base.left + r.width / 2;
    const y = r.top - base.top + r.height / 2;
    const hasBg = (() => {
      for (
        let cur: HTMLElement | null = parent, i = 0;
        cur && i < 3;
        cur = cur.parentElement, i++
      ) {
        if (isColor(getComputedStyle(cur).backgroundColor)) return true;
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
  };
  const paint = async (node: Node, pane: Element): Promise<void> => {
    if (node.nodeType === Node.TEXT_NODE) return paintText(node);
    if (!keep(node)) return;
    if (node instanceof SVGSVGElement) return paintSvg(node, pane);
    if (node instanceof HTMLCanvasElement) return paintCanvas(node);
    if (!(node instanceof HTMLElement)) return;
    const cs = getComputedStyle(node);
    if (cs.display === "none" || Number(cs.opacity) === 0) return;
    paintBox(node, pane);
    if (node instanceof HTMLImageElement) return paintImg(node, pane);
    for (const child of node.childNodes) await paint(child, pane);
  };

  const byLayer = (nodes: Iterable<Element>) =>
    [...nodes]
      .map((n) => ({ n, z: Number(getComputedStyle(n).zIndex) || 0 }))
      .sort((a, b) => a.z - b.z)
      .map(({ n }) => n);
  const panes = byLayer(box.querySelectorAll(".leaflet-map-pane > .leaflet-pane"));
  for (const c of box.querySelectorAll("canvas"))
    if (!panes.some((p) => p.contains(c)) || c.closest(".leaflet-tile-pane")) paintCanvas(c);
  for (const pane of panes) {
    if (pane.matches(".leaflet-tile-pane, .leaflet-popup-pane")) continue;
    for (const node of byLayer(pane.children)) await paint(node, pane);
  }

  return out;
};

export async function savePng(el: HTMLElement, name: string, w: number, h: number) {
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
    'position:fixed;inset:0;z-index:9999;background:#151413;display:grid;place-items:center;color:#e9e3d5;font:500 15px/1.4 "Fira Sans",system-ui,sans-serif;cursor:wait';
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
    if (TOUCH || WEBKIT) {
      out = await renderDirectCanvas(el, stitched, W, H);
    } else {
      const ink = inlineInk(el);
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
          onImageErrorHandler: () => undefined,
          style: { position: "relative", left: "0", top: "0" },
        });
      } catch (err) {
        console.error("[savePng] toCanvas failed, using direct canvas:", err);
        out = await renderDirectCanvas(el, stitched, W, H);
      } finally {
        ink();
      }
    }
    if (out) {
      blob = await new Promise<Blob | null>((r) => out!.toBlob(r, "image/jpeg", 0.9));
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
      return true;
    } catch (e) {
      if ((e as DOMException)?.name === "AbortError") return false;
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
  return true;
}
