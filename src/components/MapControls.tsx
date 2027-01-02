import { useEffect } from "react";
import { useMap } from "react-leaflet";
import { PHONE } from "../touch";

const DRAG_TOLERANCE = 6;
const DOUBLE_TOLERANCE = 14;
const DOUBLE_MS = 500;

export function DragTolerance() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    let last = 0;
    let zooming = false;
    let reenable = false;
    const onZoomStart = () => {
      zooming = true;
      if (!map.dragging.enabled()) return;
      reenable = true;
      map.dragging.disable();
    };
    const onZoomEnd = () => {
      zooming = false;
      if (!reenable) return;
      reenable = false;
      map.dragging.enable();
    };
    const down = () => {
      const dbl = zooming || performance.now() - last < DOUBLE_MS;
      const d = (
        map.dragging as unknown as {
          _draggable?: { options: { clickTolerance: number } };
        }
      )._draggable;
      if (d) d.options.clickTolerance = dbl ? DOUBLE_TOLERANCE : DRAG_TOLERANCE;
    };
    const up = () => (last = performance.now());
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointerup", up, true);
    map.on("zoomstart", onZoomStart);
    map.on("zoomend", onZoomEnd);
    return () => {
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointerup", up, true);
      map.off("zoomstart", onZoomStart);
      map.off("zoomend", onZoomEnd);
      if (reenable) map.dragging.enable();
    };
  }, [map]);
  return null;
}

const TYPING = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export function Limits({ width, height }: { width: number; height: number }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      const size = map.getSize();
      const k = 2 ** -map.getMinZoom();
      const w = (s: string) =>
        matchMedia(PHONE).matches ? 0 : (document.querySelector<HTMLElement>(s)?.offsetWidth ?? 0);
      map.setMaxBounds([
        [
          Math.min(-2 * height, -height / 2 - size.y * k),
          Math.min(-width, width / 2 - (size.x - w(".sidebar")) * k),
        ],
        [
          Math.max(height, -height / 2 + size.y * k),
          Math.max(2 * width, width / 2 + (size.x - w(".leftbar")) * k),
        ],
      ]);
    };
    fit();
    const watch = new ResizeObserver(fit);
    for (const el of document.querySelectorAll(".leftbar, .sidebar")) watch.observe(el);
    map.on("resize", fit);
    return () => {
      watch.disconnect();
      map.off("resize", fit);
    };
  }, [map, width, height]);
  return null;
}

export function MapControls() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const keys = new Set<string>();
    let shift = false;
    let raf = 0;
    let prev = 0;

    const step = (now: number) => {
      const dt = prev ? Math.min((now - prev) / 1000, 0.05) : 0;
      prev = now;
      let vx = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
      let vy = (keys.has("KeyS") ? 1 : 0) - (keys.has("KeyW") ? 1 : 0);
      if (vx && vy) {
        vx *= Math.SQRT1_2;
        vy *= Math.SQRT1_2;
      }
      if ((vx || vy) && dt > 0) {
        const speed = shift ? 1400 : 800;
        map.panBy([vx * speed * dt, vy * speed * dt], { animate: false });
      }
      if (keys.size) raf = requestAnimationFrame(step);
      else {
        raf = 0;
        prev = 0;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (TYPING.has(t.tagName) || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      shift = e.shiftKey;
      if (e.code !== "KeyW" && e.code !== "KeyA" && e.code !== "KeyS" && e.code !== "KeyD") return;
      keys.add(e.code);
      if (!raf) raf = requestAnimationFrame(step);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      shift = e.shiftKey;
      keys.delete(e.code);
    };

    const clearKeys = () => {
      keys.clear();
      shift = false;
    };

    let panning = false;
    let lx = 0;
    let ly = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      panning = true;
      lx = e.clientX;
      ly = e.clientY;
      el.style.cursor = "grabbing";
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!panning) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      map.panBy([-dx, -dy], { animate: false });
    };

    const stopPan = () => {
      if (!panning) return;
      panning = false;
      el.style.cursor = "";
    };

    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };

    let pinch = 0;
    const onPinch = (e: Event) => {
      e.preventDefault();
      if (navigator.maxTouchPoints > 1) return;
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      if (e.type === "gesturestart") pinch = map.getZoom();
      else if (e.type === "gesturechange" && g.scale > 0)
        map.setZoomAround(
          map.mouseEventToContainerPoint(g as unknown as MouseEvent),
          Math.min(map.getMaxZoom(), Math.max(map.getMinZoom(), pinch + Math.log2(g.scale))),
          { animate: false },
        );
    };
    const PINCH = ["gesturestart", "gesturechange", "gestureend"];
    for (const type of PINCH) el.addEventListener(type, onPinch, { passive: false });

    el.addEventListener("pointerdown", onPointerDown, true);
    el.addEventListener("auxclick", onAuxClick, true);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopPan);
    window.addEventListener("pointercancel", stopPan);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearKeys);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      el.style.cursor = "";
      for (const type of PINCH) el.removeEventListener(type, onPinch);
      el.removeEventListener("pointerdown", onPointerDown, true);
      el.removeEventListener("auxclick", onAuxClick, true);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopPan);
      window.removeEventListener("pointercancel", stopPan);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearKeys);
    };
  }, [map]);
  return null;
}
