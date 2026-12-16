import { Fragment, useEffect, useState } from "react";
import { Polyline } from "react-leaflet";
import type { Awareness } from "y-protocols/awareness";
import type { Stroke } from "../drawings";
import { toLatLng } from "../map/coords";

type Live = Stroke & { ph: string };

const ok = (s: unknown): s is Live => {
  const v = s as Live | null;
  return (
    !!v &&
    typeof v.color === "string" &&
    typeof v.width === "number" &&
    v.width > 0 &&
    v.width <= 40 &&
    Array.isArray(v.pts) &&
    v.pts.length > 1 &&
    v.pts.length <= 5000 &&
    v.pts.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))
  );
};

const line = (width: number) => ({ lineCap: "round", lineJoin: "round", weight: width }) as const;

export default function Strokes({ aw, ph }: { aw: Awareness; ph: string }) {
  const [list, setList] = useState<[number, Live][]>([]);
  useEffect(() => {
    let key = "";
    const read = () => {
      const next: [number, Live][] = [];
      aw.getStates().forEach((st, id) => {
        if (id !== aw.clientID && ok(st.stroke)) next.push([id, st.stroke]);
      });
      const k = JSON.stringify(next);
      if (k === key) return;
      key = k;
      setList(next);
    };
    aw.on("change", read);
    read();
    return () => aw.off("change", read);
  }, [aw]);
  return list
    .filter(([, s]) => s.ph === ph)
    .map(([id, s]) => {
      const at = s.pts.map((p) => toLatLng(p.x, p.y));
      return (
        <Fragment key={id}>
          <Polyline
            positions={at}
            interactive={false}
            pathOptions={{ ...line(s.width + 2.5), color: "#000", opacity: 0.35 }}
          />
          <Polyline
            positions={at}
            interactive={false}
            pathOptions={{ ...line(s.width), color: s.color, opacity: 0.95 }}
          />
        </Fragment>
      );
    });
}
