import { divIcon, marker, type LeafletMouseEvent, type Marker } from "leaflet";
import { useEffect } from "react";
import { useMap } from "react-leaflet";
import type { Awareness } from "y-protocols/awareness";
import { color } from "../live";
import { toLatLng } from "../map/coords";

type Cursor = { x: number; y: number };
type User = { id: string; name: string };

function icon(u: User) {
  const el = document.createElement("div");
  el.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M4 3l16 7-7 2-2 7z" stroke="#0c0e11" stroke-width="1.5" stroke-linejoin="round"/></svg><span></span>';
  el.querySelector("path")!.setAttribute("fill", color(u.id));
  const tag = el.querySelector("span")!;
  tag.textContent = u.name;
  tag.style.background = color(u.id);
  return divIcon({ className: "peer-cursor", html: el, iconSize: [0, 0], iconAnchor: [3, 3] });
}

export default function Cursors({ aw }: { aw: Awareness }) {
  const map = useMap();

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
        const key = `${u.id}\n${u.name}`;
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
