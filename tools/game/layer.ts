import { field, type Json, type Raw, type Ref, type Thing } from "./raw.ts";
import { aim, angles, move, place, type Vec } from "./place.ts";

const SHAPES = ["SphereComponent", "BoxComponent", "CapsuleComponent"];
const TYPES: Record<string, string> = {
  AAS: "AAS Graph",
  RAAS: "RAASLane Graph",
  Invasion: "Invasion Graph",
  "Territory Control": "TC Hex Zone",
  Destruction: "Destruction",
};

const HEX = 50;
const NATO = "Alpha Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett".split(" ");
const WAYS = 12;
const DUMMY = "DummyPresetCollision";
const CURVES: Record<string, string> = { CurveUser: "CurveCustomTangent", CurveAuto: "Curve" };

const curveType = (mode: string) => {
  const name = String(mode).split("CIM_").pop()!;
  return CURVES[name] ?? name;
};
const at = (v: Vec) => ({ location_x: v.x, location_y: v.y, location_z: v.z });

export function layer(raw: Raw, path: string) {
  const all = raw.pkg(path);
  const parts = new Map<number, Thing[]>();
  for (const t of all) {
    const up = raw.get(t.Outer);
    if (up) parts.set(up.index, [...(parts.get(up.index) ?? []), t]);
  }
  const ofType = (re: RegExp) => all.filter((t) => re.test(t.Type));
  const root = (t: Thing) => raw.get(raw.prop(t, "RootComponent"));

  function shape(c: Thing) {
    const p = place(raw, c);
    const turn = angles(p.turn);
    const s = { x: Math.abs(p.scale.x), y: Math.abs(p.scale.y), z: Math.abs(p.scale.z) };
    const spun = { rotation_x: turn.roll, rotation_y: turn.pitch, rotation_z: turn.yaw };
    const base = { objectName: c.Name, ...at(p.at) };
    if (c.Type === "SphereComponent") {
      const r = (raw.prop(c, "SphereRadius") ?? 32) * Math.min(s.x, s.y, s.z);
      return {
        ...base,
        isSphere: true,
        sphereRadius: String(r),
        isBox: false,
        isCapsule: false,
        boxExtent: { extent_x: r, extent_y: r, extent_z: r, ...spun },
      };
    }
    if (c.Type === "BoxComponent") {
      const e = raw.prop(c, "BoxExtent") ?? { X: 32, Y: 32, Z: 32 };
      return {
        ...base,
        isSphere: false,
        sphereRadius: String(Math.hypot(e.X * s.x, e.Y * s.y, e.Z * s.z)),
        isBox: true,
        isCapsule: false,
        boxExtent: {
          extent_x: e.X,
          extent_y: e.Y,
          extent_z: e.Z,
          ...spun,
          scaling_x: s.x,
          scaling_y: s.y,
          scaling_z: s.z,
        },
      };
    }
    const r = (raw.prop(c, "CapsuleRadius") ?? 22) * Math.max(s.x, s.y);
    const len = Math.max((raw.prop(c, "CapsuleHalfHeight") ?? 44) * s.z, r);
    const plain = { ...p, scale: { x: 1, y: 1, z: 1 } };
    const axes = [
      aim(plain, { x: r, y: 0, z: 0 }),
      aim(plain, { x: 0, y: r, z: 0 }),
      aim(plain, { x: 0, y: 0, z: len }),
    ];
    const span = (k: keyof Vec) => axes.reduce((n, a) => n + Math.abs(a[k]), 0);
    return {
      ...base,
      isSphere: false,
      sphereRadius: String(len),
      isBox: false,
      isCapsule: true,
      capsuleRadius: String(r),
      capsuleLength: String(len),
      boxExtent: { extent_x: span("x"), extent_y: span("y"), extent_z: span("z"), ...spun },
    };
  }

  const shapes = (t: Thing) =>
    (parts.get(t.index) ?? [])
      .filter((c) => SHAPES.includes(c.Type) && c.Name !== DUMMY)
      .map(shape);

  function point(t: Thing) {
    const zone = (parts.get(t.index) ?? []).find((c) => c.Type.startsWith("SQCaptureZone"));
    const label = raw.prop(zone ?? null, "FlagName");
    return {
      name: (label?.SourceString ?? label?.CultureInvariantString ?? "Main") as string,
      objectName: t.Name,
      objectDisplayName: t.Name,
      ...at(place(raw, root(t)).at),
      objects: shapes(t),
      team: raw.prop(zone ?? null, "InitialTeam") as number | undefined,
    };
  }

  const settings = ofType(/^(SQ)?.*WorldSettings/)[0] ?? null;
  const corner = (name: string) => {
    const t = raw.get(raw.prop(settings, name));
    return t ? at(place(raw, root(t)).at) : undefined;
  };
  const corners = [corner("MapTextureCornerZero"), corner("MapTextureCornerOne")];

  const mains = ofType(/^BP_CaptureZoneMain_C$/).map((t) => ({ t, p: point(t) }));
  const mainKey = (t: Thing) => {
    const team = String(point(t).team ?? "") || /Team ?(\d)/i.exec(t.Name)?.[1];
    return team === "1" ? "00-Team1 Main" : "Z-Team2 Main";
  };
  const isMain = (t: Thing) => t.Type === "BP_CaptureZoneMain_C";
  const key = (t: Thing) => (isMain(t) ? mainKey(t) : t.Name);

  const members = new Map<number, Thing[]>();
  for (const t of ofType(/^BP_CaptureZone(Invasion)?_C$/)) {
    const up = raw.get(root(t)?.Properties?.AttachParent);
    const owner = up && raw.get(up.Outer);
    if (owner && owner.index !== t.index)
      members.set(owner.index, [...(members.get(owner.index) ?? []), t]);
  }
  const node = (t: Thing, pointPosition: number) => {
    if (t.Type !== "BP_CaptureZoneCluster_C") return { ...point(t), pointPosition };
    return { name: t.Name, pointPosition, points: (members.get(t.index) ?? []).map(point) };
  };

  type Link = { NodeA: Ref; NodeB: Ref };
  function chain(links: Link[]) {
    const pairs = links
      .map((l) => [raw.get(l.NodeA), raw.get(l.NodeB)])
      .filter((p): p is [Thing, Thing] => !!p[0] && !!p[1]);
    const next = new Map<number, Thing[]>();
    for (const [a, b] of pairs) next.set(a.index, [...(next.get(a.index) ?? []), b]);
    const start = pairs.map((p) => p[0]).find((t) => isMain(t) && mainKey(t).startsWith("00"));
    const steps = new Map<number, { t: Thing; pos: number }>();
    const walk = (t: Thing, pos: number) => {
      if (steps.has(t.index)) return;
      steps.set(t.index, { t, pos });
      for (const n of next.get(t.index) ?? []) walk(n, pos + 1);
    };
    if (start) walk(start, 1);
    const nodes = new Set(pairs.flat().map((t) => t.index));
    const ways = new Map<string, string[]>();
    const trace = (t: Thing, way: Thing[]) => {
      if (way.includes(t) || ways.size > WAYS) return;
      if (isMain(t) && way.length) {
        const list = way.slice(1).map(key);
        ways.set(list.join(), list);
        return;
      }
      for (const n of next.get(t.index) ?? []) trace(n, [...way, t]);
    };
    if (start) trace(start, []);
    return { order: [...steps.values()], ways: [...ways.values()], lost: nodes.size - steps.size };
  }

  const objectives: Json = {};
  type Step = { t: Thing; pos: number };
  const put = (order: Step[]) =>
    order.forEach(({ t, pos }) => {
      objectives[key(t)] ??= node(t, pos);
    });
  const names = (order: Step[]) => order.map((s) => key(s.t));
  const problems: string[] = [];
  const capturePoints: Json = {};

  const lanes = ofType(/^SQRAASLaneInitializer_C$/)[0];
  const aas = ofType(/^SQGraphAASInitializerComponent$/)[0];
  const invasion = ofType(/^SQGraphRAASInitializerComponent$/)[0];
  const hexes = ofType(/^TC_HexZone_C$/);
  const director = ofType(/^BP_DestructionPhaseDirector_C$/)[0];

  if (hexes.length) {
    capturePoints.type = TYPES["Territory Control"];
    capturePoints.points = { objectives: mains.map((m) => m.p) };
    capturePoints.hexs = {
      hexs: hexes.map((t) => {
        const mesh = raw.get(raw.prop(t, "Hex"));
        const zone = raw.get(raw.prop(t, "SQCaptureZoneTC"));
        const p = place(raw, mesh);
        return {
          name: t.Name,
          hexNum: raw.prop(t, "Hex Num") ?? 0,
          initialTeam: String(raw.prop(zone, "InitialTeam") ?? 0),
          ...at(p.at),
          boxExtent: { location_x: p.scale.x * HEX, location_y: p.scale.y * HEX },
        };
      }),
    };
  } else if (director) {
    capturePoints.type = TYPES.Destruction;
    capturePoints.points = { objectives: mains.map((m) => m.p) };
    capturePoints.destructionObject = {
      phases: (raw.prop(director, "Phases setup") as Json[]).map((phase, i) => ({
        PhaseNumber: i,
        phaseObjectives: (field(phase, "Phaseobjectives") as Ref[]).map((ref) => {
          const area = raw.get(ref);
          const border = raw.get(raw.prop(area, "ObjectiveAreaBorder"));
          const line = (parts.get(border?.index ?? -1) ?? []).find(
            (c) => c.Type === "SplineComponent",
          );
          return {
            numberOfCaches: raw.prop(area, "Number of caches"),
            splinePoints: curve(line).map((p) => at(p.at)),
          };
        }),
      })),
    };
    capturePoints.objectiveSpawnLocations = ofType(/^BP_ObjectiveSpawnLocation_C$/).map((t) =>
      at(place(raw, root(t)).at),
    );
  } else if (lanes) {
    capturePoints.type = TYPES.RAAS;
    const laneObjects: Json = {};
    const list = raw.prop(lanes, "AAS Lanes") as Json[];
    const taken = new Set(list.map((l) => field(l, "LaneName") as string));
    for (const lane of list) {
      let name = field(lane, "LaneName") as string;
      const { order, lost } = chain(field(lane, "AASLaneLinks") as Link[]);
      const pointsOrder = names(order);
      const twin = Object.values(laneObjects).find(
        (l) => l.pointsOrder.join() === pointsOrder.join(),
      );
      if (twin) {
        twin.weight = (twin.weight ?? 1) + 1;
        continue;
      }
      if (laneObjects[name]) {
        name = NATO.find((n) => !taken.has(n)) ?? `${name} 2`;
        taken.add(name);
      }
      if (lost) problems.push(`линия ${name}: ${lost} точек не на линии`);
      put(order);
      laneObjects[name] = { name, pointsOrder };
    }
    capturePoints.lanes = { listOfLanes: Object.keys(laneObjects), laneObjects };
  } else if (invasion && /_RAAS_/.test(path)) {
    capturePoints.type = TYPES.RAAS;
    const { order, lost } = chain(raw.prop(invasion, "DesignOutgoingLinks") as Link[]);
    if (lost) problems.push(`${lost} точек не на линии`);
    put(order);
    capturePoints.lanes = {
      listOfLanes: ["A"],
      laneObjects: { A: { name: "A", pointsOrder: names(order) } },
    };
  } else if (aas ?? invasion) {
    capturePoints.type = aas ? TYPES.AAS : TYPES.Invasion;
    const { order, ways, lost } = chain(raw.prop(aas ?? invasion, "DesignOutgoingLinks") as Link[]);
    if (lost) problems.push(`${lost} точек не на линии`);
    if (!ways.length || ways.length > WAYS) problems.push(`веток ${ways.length}`);
    put(order);
    capturePoints[aas ? "points" : "clusters"] = { pointsOrder: names(order) };
    capturePoints.ways = ways;
  } else problems.push("нет схемы точек");

  function curve(c: Thing | null | undefined) {
    if (!c) return [];
    const p = place(raw, c);
    const points = (raw.prop(c, "SplineCurves")?.Position?.Points ?? []) as Json[];
    const v = (o: Json) => ({ x: o.X, y: o.Y, z: o.Z });
    return points.map((k) => ({
      at: move(p, v(k.OutVal)),
      arrive: aim(p, v(k.ArriveTangent)),
      leave: aim(p, v(k.LeaveTangent)),
      type: curveType(k.InterpMode),
    }));
  }

  const boundary = ofType(/^SQMapBoundary/)[0];
  const ring = raw.get(raw.prop(boundary ?? null, "XYBoundary"));
  const line =
    ring?.Type === "SplineComponent"
      ? ring
      : (parts.get((ring ?? boundary)?.index ?? -1) ?? []).find(
          (c) => c.Type === "SplineComponent",
        );
  const border = curve(line).map((k, point) => ({
    point,
    ...at(k.at),
    arriveTangent_x: k.arrive.x,
    arriveTangent_y: k.arrive.y,
    leaveTangent_x: k.leave.x,
    leaveTangent_y: k.leave.y,
    type: k.type,
  }));

  const protectionZones = ofType(/^Gameplay_TeamZone_C$/).map((t) => ({
    displayName: t.Name,
    deployableLockDistance: raw.prop(t, "DeployableLockDistance") as number,
    teamid: String(raw.prop(t, "TeamId") ?? 0).replace(/\D/g, "") || "0",
    objects: shapes(t),
  }));

  return {
    mapTextureCorners: corners,
    border,
    capturePoints,
    objectives,
    mapAssets: { protectionZones },
    problems,
  };
}
