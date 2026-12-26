type Unit = {
  unitObjectName: string;
  factionID: string;
  commanderAssets: { displayName: string }[];
};
export type Layer = {
  Name: string;
  teamConfigs: object;
  units: { team1Units: Unit[]; team2Units: Unit[] };
};
export type Folder = Map<string, Layer>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const ground = ({ teamConfigs: _t, units: _u, ...rest }: Layer) => rest;

function units(all: Folder) {
  const out = new Map<string, Unit>();
  for (const l of all.values())
    for (const u of [...l.units.team1Units, ...l.units.team2Units]) out.set(u.unitObjectName, u);
  return out;
}

function abilities(all: Folder) {
  const out = new Map<string, Set<string>>();
  for (const u of units(all).values()) {
    const set = out.get(u.factionID) ?? new Set<string>();
    for (const a of u.commanderAssets) set.add(a.displayName);
    out.set(u.factionID, set);
  }
  return new Map([...out].map(([k, v]) => [k, [...v].sort()]));
}

export function changes(before: Folder, after: Folder) {
  const [a, b] = [units(before), units(after)];
  const [x, y] = [abilities(before), abilities(after)];
  const both = [...after.keys()].filter((id) => before.has(id));
  return {
    gone: [...before.keys()].filter((id) => !after.has(id)).sort(),
    added: [...after.keys()].filter((id) => !before.has(id)).sort(),
    ground: both.filter((id) => !same(ground(before.get(id)!), ground(after.get(id)!))).sort(),
    teams: both
      .filter((id) => !same(before.get(id)!.teamConfigs, after.get(id)!.teamConfigs))
      .sort(),
    units: {
      gone: [...a.keys()].filter((id) => !b.has(id)).sort(),
      added: [...b.keys()].filter((id) => !a.has(id)).sort(),
      changed: [...b.keys()].filter((id) => a.has(id) && !same(a.get(id), b.get(id))).sort(),
    },
    abilities: [...y.keys()].filter((f) => !same(x.get(f), y.get(f))).sort(),
  };
}

export function mapOf(id: string, maps: Record<string, { layers: { id: string }[] }>) {
  const head = id.slice(0, id.indexOf("_") + 1);
  return Object.keys(maps).find((m) => maps[m].layers.some((l) => l.id.startsWith(head)));
}

export type Deck = { vehicles: { name: string; icon: string }[] };

export function newcomers(before: Deck[], after: Deck[]) {
  const fresh = (key: "name" | "icon") => {
    const known = new Set(before.flatMap((d) => d.vehicles.map((v) => v[key])));
    return [...new Set(after.flatMap((d) => d.vehicles.map((v) => v[key])))]
      .filter((x) => !known.has(x))
      .sort();
  };
  return { names: fresh("name"), icons: fresh("icon") };
}
