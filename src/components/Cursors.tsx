import { divIcon, marker, type LeafletMouseEvent, type Marker } from "leaflet";
import { useEffect } from "react";
import { useMap } from "react-leaflet";
import type { Awareness } from "y-protocols/awareness";
import { onPreview, preview } from "../drag";
import { color } from "../live";
import { toLatLng } from "../map/coords";

type Cursor = { x: number; y: number };
type Drag = { ph: string; ids: string[]; dx: number; dy: number; rot?: number };
type User = { id: string; name: string };
type PingState = { x: number; y: number; color: string; ph: string; t: number };

function icon(u: User) {
  const el = document.createElement("div");
  el.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24"><g transform="translate(4 4) rotate(-22.5)" fill="none" stroke-linejoin="miter"><path d="M-6.5 11 0 0 6.5 11" stroke="#151413" stroke-width="4.4"/><path d="M-6.5 11 0 0 6.5 11" stroke-width="2.4"/></g></svg><span></span>';
  el.querySelector("path:last-child")!.setAttribute("stroke", color(u.id));
  const tag = el.querySelector("span")!;
  tag.textContent = u.name;
  tag.style.background = color(u.id);
  return divIcon({ className: "peer-cursor", html: el, iconSize: [0, 0], iconAnchor: [3, 3] });
}

export default function Cursors({
  aw,
  ph,
  onPing,
}: {
  aw: Awareness;
  ph: string;
  onPing: (p: { x: number; y: number }, color: string) => void;
}) {
  const map = useMap();

  useEffect(() => {
    const seen = new Map<number, number>();
    const states = aw.getStates();
    const last = (by: number) => (states.get(by)?.ping as PingState | null | undefined) ?? null;
    states.forEach((_, by) => seen.set(by, last(by)?.t ?? 0));
    const sync = ({ added, updated }: { added: number[]; updated: number[] }) => {
      for (const by of added) seen.set(by, last(by)?.t ?? 0);
      for (const by of updated) {
        const p = last(by);
        if (by === aw.clientID || !p || seen.get(by) === p.t) continue;
        seen.set(by, p.t);
        if (p.ph === ph) onPing(p, p.color);
      }
    };
    aw.on("change", sync);
    return () => aw.off("change", sync);
  }, [aw, ph, onPing]);

  useEffect(() => {
    let last = 0;
    let wait = 0;
    let next: Drag | null = null;
    const push = () => {
      wait = 0;
      last = Date.now();
      aw.setLocalStateField("drag", next);
    };
    const off = onPreview(map, ({ ids, dx, dy, rot, by }) => {
      if (by) return;
      next = ids.length ? { ph, ids, dx, dy, rot } : null;
      const gap = Date.now() - last;
      if (!ids.length || gap >= 50) {
        clearTimeout(wait);
        push();
      } else if (!wait) wait = window.setTimeout(push, 50 - gap);
    });
    return () => {
      off();
      clearTimeout(wait);
      aw.setLocalStateField("drag", null);
    };
  }, [map, aw, ph]);

  useEffect(() => {
    const seen = new Map<number, { key: string; ids: string[] }>();
    const timers = new Map<number, number>();
    const drop = (by: number, ids: string[]) =>
      timers.set(
        by,
        window.setTimeout(() => {
          timers.delete(by);
          preview(map, { ids, src: "", dx: 0, dy: 0, by });
          preview(map, { ids: [], src: "", dx: 0, dy: 0, by });
        }, 400),
      );
    const sync = () => {
      const now = new Set<number>();
      aw.getStates().forEach((st, by) => {
        const d = st.drag as Drag | null | undefined;
        if (by === aw.clientID || !d || d.ph !== ph) return;
        now.add(by);
        const key = JSON.stringify(d);
        if (seen.get(by)?.key === key) return;
        clearTimeout(timers.get(by));
        seen.set(by, { key, ids: d.ids });
        preview(map, { ids: d.ids, src: "", dx: d.dx, dy: d.dy, rot: d.rot, by });
      });
      for (const [by, s] of seen)
        if (!now.has(by)) {
          seen.delete(by);
          drop(by, s.ids);
        }
    };
    aw.on("change", sync);
    return () => {
      aw.off("change", sync);
      timers.forEach((t) => clearTimeout(t));
    };
  }, [map, aw, ph]);

  useEffect(() => {
    let last = 0;
    const move = (e: LeafletMouseEvent) => {
      const now = Date.now();
      if (now - last < 50) return;
      last = now;
      aw.setLocalStateField("cursor", { x: e.latlng.lng, y: -e.latlng.lat });
    };
    const out = () => aw.setLocalStateField("cursor", null);
    map.on("mousemove", move);
    map.on("mouseout", out);
    return () => {
      map.off("mousemove", move);
      map.off("mouseout", out);
      out();
    };
  }, [map, aw]);

  useEffect(() => {
    const marks = new Map<number, { m: Marker; key: string }>();
    const draw = () => {
      const live = new Set<number>();
      aw.getStates().forEach((st, id) => {
        const c = st.cursor as Cursor | null | undefined;
        const u = st.user as User | undefined;
        if (id === aw.clientID || !c || !u) return;
        live.add(id);
        const key = `${u.id}\n${u.name}\n${color(u.id)}`;
        let e = marks.get(id);
        if (!e || e.key !== key) {
          e?.m.remove();
          e = {
            m: marker(toLatLng(c.x, c.y), {
              icon: icon(u),
              interactive: false,
              keyboard: false,
              zIndexOffset: 2000,
            }).addTo(map),
            key,
          };
          marks.set(id, e);
        } else e.m.setLatLng(toLatLng(c.x, c.y));
      });
      for (const [id, e] of marks)
        if (!live.has(id)) {
          e.m.remove();
          marks.delete(id);
        }
    };
    aw.on("change", draw);
    draw();
    return () => {
      aw.off("change", draw);
      marks.forEach((e) => e.m.remove());
    };
  }, [map, aw]);

  return null;
}
