import { useEffect, useMemo, useState } from "react";
import type { Awareness } from "y-protocols/awareness";
import type { Peer } from "./live";

export type Crews = Record<string, Peer[]>;

const NONE: Crews = {};

export function useCrews(aw: Awareness | null, mine: string, me: Peer | null) {
  const [crews, setCrews] = useState<Crews>(NONE);

  useEffect(() => {
    aw?.setLocalStateField("gun", mine || null);
  }, [aw, mine]);

  useEffect(() => {
    if (!aw) return;
    let seen = "";
    const sync = () => {
      const out: Crews = {};
      aw.getStates().forEach((st, id) => {
        const g = st.gun;
        const u = st.user as Peer | undefined;
        if (id === aw.clientID || typeof g !== "string" || !u) return;
        const list = (out[g] ??= []);
        if (!list.some((p) => p.id === u.id))
          list.push({ id: u.id, name: u.name, avatar: u.avatar });
      });
      const key = JSON.stringify(out);
      if (key === seen) return;
      seen = key;
      setCrews(out);
    };
    sync();
    aw.on("change", sync);
    return () => aw.off("change", sync);
  }, [aw]);

  const id = me?.id;
  const name = me?.name;
  const pic = me?.avatar;
  return useMemo(() => {
    if (!aw) return NONE;
    if (!id || !mine) return crews;
    const list = crews[mine] ?? [];
    if (list.some((p) => p.id === id)) return crews;
    return { ...crews, [mine]: [{ id, name: name ?? "", avatar: pic ?? null }, ...list] };
  }, [aw, crews, mine, id, name, pic]);
}
