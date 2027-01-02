type Unit = { id: string; type: string; x: number; y: number; angle?: number };
export type Spot = { id: string; x: number; y: number };

const HULL: Record<string, { rank: number; len: number; width: number }> = {
  map_tank: { rank: 0, len: 9, width: 3.7 },
  map_trackedheavyifv: { rank: 1, len: 7.5, width: 3.5 },
  map_trackedifv: { rank: 1, len: 7, width: 3.2 },
  map_ifv: { rank: 1, len: 7, width: 3 },
  map_trackedapc: { rank: 2, len: 7, width: 3 },
  map_apc: { rank: 2, len: 7, width: 2.8 },
  T_map_trackedapc_msv: { rank: 2, len: 7, width: 3 },
  T_map_trackedapc_artillery: { rank: 2, len: 7, width: 3 },
  map_jeep_antitank: { rank: 3, len: 4.5, width: 2.2 },
  map_jeep_artillery: { rank: 3, len: 4.5, width: 2.2 },
  map_jeep: { rank: 3, len: 4.5, width: 2.2 },
  map_jeep_transport: { rank: 3, len: 4.5, width: 2.2 },
  map_antiair: { rank: 3, len: 5, width: 2.8 },
  map_motorcycle: { rank: 3, len: 2.5, width: 1 },
  map_truck_transport_armed: { rank: 4, len: 7, width: 2.6 },
  map_truck_transport: { rank: 4, len: 7, width: 2.6 },
  map_truck_antiair: { rank: 4, len: 7, width: 2.6 },
  map_truck_logistics: { rank: 5, len: 7, width: 2.6 },
  map_jeep_logistics: { rank: 5, len: 4.5, width: 2.2 },
  T_map_trackedapc_logistics: { rank: 5, len: 7, width: 3 },
  map_jeep_turret: { rank: 3, len: 4.5, width: 2.2 },
  T_map_jeep_antiair: { rank: 3, len: 4.5, width: 2.2 },
  T_map_truck_artillery: { rank: 4, len: 7, width: 2.6 },
  T_map_apc_open_turret: { rank: 2, len: 7, width: 2.8 },
  T_map_wheeledrecon: { rank: 1, len: 7, width: 3 },
  map_trackedjeep: { rank: 2, len: 7, width: 3 },
  T_map_trackedapc_noturret: { rank: 2, len: 7, width: 3 },
  T_map_trackedrecon: { rank: 1, len: 7, width: 3.2 },
  T_map_mgs: { rank: 1, len: 7, width: 3 },
};
const hull = (type: string) => HULL[type] ?? { rank: 6, len: 6, width: 2.8 };

const FIGHTER = 1;
const INF_STEP = 5;
const INF_GAP = 10;

const mean = (list: { x: number; y: number }[]) => ({
  x: list.reduce((s, p) => s + p.x, 0) / list.length,
  y: list.reduce((s, p) => s + p.y, 0) / list.length,
});

export function line(inf: Unit[], step: number, bendAfter: number, bendDir: 1 | -1): Spot[] {
  const pitch = step + FIGHTER;
  const rad = ((inf[0].angle ?? 0) * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const vx = -uy * bendDir;
  const vy = ux * bendDir;
  const ordered = [...inf].sort((a, b) => {
    const du = a.x * ux + a.y * uy - (b.x * ux + b.y * uy);
    if (Math.abs(du) > 0.5) return du;
    return a.x * vx + a.y * vy - (b.x * vx + b.y * vy);
  });
  const bend = bendAfter >= 2 && bendAfter < ordered.length ? bendAfter : 0;
  return ordered.map(({ id }, i) => {
    if (!bend || i < bend) return { id, x: i * pitch * ux, y: i * pitch * uy };
    const k = bend - 1;
    const j = i - k;
    return {
      id,
      x: k * pitch * ux + j * pitch * vx,
      y: k * pitch * uy + j * pitch * vy,
    };
  });
}

export function spearhead(veh: Unit[], inf: Unit[], step: number, byClass: boolean): Spot[] {
  const rad = ((veh[0].angle ?? 0) * Math.PI) / 180;
  const bx = -Math.sin(rad);
  const by = Math.cos(rad);
  const rx = Math.cos(rad);
  const ry = Math.sin(rad);
  const proj = (o: Unit) => o.x * rx + o.y * ry;

  const inRow = [...veh].sort((a, b) => proj(a) - proj(b));
  const tanks: Unit[] = byClass ? [] : inRow;
  if (byClass) {
    const rank = (o: Unit) => hull(o.type).rank;
    const slots: number[] = [];
    inRow
      .map(rank)
      .sort((a, b) => a - b)
      .forEach((r, i) => (i % 2 === 1 ? slots.push(r) : slots.unshift(r)));
    const left = [...inRow];
    for (const r of slots)
      tanks.push(
        ...left.splice(
          left.findIndex((o) => rank(o) === r),
          1,
        ),
      );
  }

  let across = 0;
  const row = tanks.map((o, i) => {
    if (i > 0) across += (hull(tanks[i - 1].type).width + hull(o.type).width) / 2 + step;
    return { o, across };
  });
  const spots: Spot[] = row.map(({ o, across: a }) => ({ id: o.id, x: a * rx, y: a * ry }));

  const squads: Unit[][] = tanks.map(() => []);
  [...inf]
    .sort((a, b) => proj(a) - proj(b))
    .forEach((o, i) => squads[Math.floor((i * tanks.length) / inf.length)].push(o));

  row.forEach(({ o, across: base }, at) => {
    const squad = squads[at];
    const cols = squad.length === 4 ? 2 : Math.min(squad.length, 3);
    const tail = hull(o.type).len / 2 + INF_GAP;
    squad.forEach(({ id }, i) => {
      const back = Math.floor(i / cols);
      const wide = Math.min(cols, squad.length - back * cols);
      const side = base + ((i % cols) - (wide - 1) / 2) * INF_STEP;
      const dist = tail + back * INF_STEP;
      spots.push({ id, x: dist * bx + side * rx, y: dist * by + side * ry });
    });
  });
  return spots;
}

export function settle(units: Unit[], shape: Spot[], width: number, height: number): Spot[] {
  const from = mean(units);
  const mid = mean(shape);
  const rel = shape.map((p) => ({ id: p.id, x: p.x - mid.x, y: p.y - mid.y }));
  const xs = rel.map((p) => p.x);
  const ys = rel.map((p) => p.y);
  const cx = Math.min(Math.max(from.x, -Math.min(...xs)), width - 1 - Math.max(...xs));
  const cy = Math.min(Math.max(from.y, -Math.min(...ys)), height - 1 - Math.max(...ys));
  return rel.map((p) => ({ id: p.id, x: cx + p.x, y: cy + p.y }));
}
