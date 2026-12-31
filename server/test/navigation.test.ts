import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { decode, type Heights } from "../../src/heights.ts";
import { gunzipSync } from "node:zlib";
import { vehiclePace, vehicleSwimSpeed } from "../../src/map/navigationProfiles.ts";
import {
  endpointIssue,
  navigate,
  routeAlternatives,
  routePosition,
  spawnOrigin,
} from "../../src/map/navigation.ts";
import { gridRef, pointFromGrid } from "../../src/map/grid.ts";
import { readMaterialGrid } from "../../src/map/navigationMaterials.ts";
import { readObstructions } from "../../src/map/navigationObstacles.ts";
import { readDepthGrid } from "../../src/map/navigationDepth.ts";
import depthMapIds from "../../src/data/navigation-depth-maps.json" with { type: "json" };
import obstacleMapIds from "../../src/data/navigation-obstacle-maps.json" with { type: "json" };
import materialMapIds from "../../src/data/navigation-material-maps.json" with { type: "json" };
import sdkLayers from "../../tools/navigation-sdk-layers.json" with { type: "json" };
import {
  alBasrahSurface,
  approximateMaterialAt,
  mappedWaterSurface,
  sdkSurface,
} from "../../src/map/navigationSurfaces.ts";

const mobility = { kmh: 36, uphill: 0.5, downhill: 0.6, start: 5 };

test("a faction vehicle starts at its base or the nearest available space", () => {
  const base = { x: 100, y: 100 };
  assert.equal(
    spawnOrigin(base, () => true),
    base,
  );
  assert.deepEqual(
    spawnOrigin(base, ({ x }) => x >= 110),
    { x: 112, y: 100 },
  );
  assert.equal(
    spawnOrigin(base, ({ x }) => x >= 150),
    undefined,
  );
});

test("grid entry resolves to the center of the requested keypad cell", () => {
  const point = pointFromGrid("e7-7-6");
  assert.ok(point);
  assert.equal(gridRef(point.x, point.y), "E7-7-6");
  assert.deepEqual(pointFromGrid("A1"), { x: 150, y: 150 });
  assert.equal(pointFromGrid("A0"), undefined);
  assert.equal(pointFromGrid("E7-0-6"), undefined);
});
const terrain = (height: (x: number, y: number) => number): Heights => ({
  w: 51,
  h: 51,
  fx: 50,
  fy: 50,
  k: 1,
  z: Uint16Array.from({ length: 51 ** 2 }, (_, i) => height(i % 51, Math.floor(i / 51))),
});

test("SDK surfaces can send wheeled vehicles around mud while tracks cross it", () => {
  const width = 90;
  const height = 60;
  const data = Buffer.alloc(8 + width * height, 2);
  data.writeFloatLE(1, 0);
  data.writeUInt16LE(width, 4);
  data.writeUInt16LE(height, 6);
  data.fill(1, 8, 8 + width * 14);
  const lookup = readMaterialGrid(Uint8Array.from(data).buffer, [
    "/Game/PhysMat_Asphalt.PhysMat_Asphalt",
    "/Game/PhysMat_Mud_deep.PhysMat_Mud_deep",
  ]);
  assert.ok(lookup);
  const heights = terrain(() => 0);
  const start = { x: 8, y: 29 };
  const finish = { x: 80, y: 29 };
  const wheels = navigate(
    heights,
    width,
    height,
    [],
    mobility,
    start,
    finish,
    undefined,
    undefined,
    lookup.rates,
  );
  const tracks = navigate(
    heights,
    width,
    height,
    [],
    { ...mobility, runningGear: 1 },
    start,
    finish,
    undefined,
    undefined,
    lookup.rates,
  );
  assert.ok(wheels && tracks);
  assert.ok(wheels.points.some((p) => p.y < 14));
  assert.ok(tracks.metres < wheels.metres);
});

test("shipped SDK surface grids contain more than one routable material", () => {
  for (const id of materialMapIds) {
    const file = (ext: string) =>
      new URL(`../../public/navigation/${id}-materials.${ext}`, import.meta.url);
    const data = readFileSync(file("bin"));
    const lookup = readMaterialGrid(
      Uint8Array.from(data).buffer,
      JSON.parse(readFileSync(file("json"), "utf8")),
    );
    assert.ok(lookup, id);
    const step = data.readFloatLE(0);
    const cols = data.readUInt16LE(4);
    const materials = new Set(
      data
        .subarray(8)
        .reduce((samples, code, index) => {
          if (samples.has(code)) return samples;
          const x = ((index % cols) + 0.5) * step;
          const y = (Math.floor(index / cols) + 0.5) * step;
          samples.set(code, lookup.rates({ x, y }));
          return samples;
        }, new Map<number, ReturnType<typeof lookup.rates>>())
        .values(),
    );
    materials.delete(undefined);
    assert.ok(materials.size > 1, id);
  }
});

test("SDK water can be recognized independently of speed coefficients", () => {
  const data = Buffer.alloc(10);
  data.writeFloatLE(5, 0);
  data.writeUInt16LE(2, 4);
  data.writeUInt16LE(1, 6);
  data.set([1, 2], 8);
  const grid = readMaterialGrid(Uint8Array.from(data).buffer, ["PhysMat_Sand", "PhysMat_Water"]);
  assert.ok(grid);
  assert.ok(grid.rates({ x: 2, y: 2 }));
  assert.ok(grid.isWater({ x: 7, y: 2 }));
  assert.equal(grid.isWater({ x: 2, y: 2 }), false);
  assert.equal(grid.isWater({ x: 12, y: 2 }), false);
});

test("a vehicle cannot follow a dry centerline too narrow for its wheels", () => {
  const heights = terrain(() => 0);
  const start = { x: 10, y: 12 };
  const finish = { x: 40, y: 12 };
  const surface = ({ y }: { y: number }) => (Math.abs(y - 12) < 1 ? "ground" : "water");
  assert.ok(navigate(heights, 50, 50, [], mobility, start, finish, surface));
  assert.equal(
    navigate(heights, 50, 50, [], { ...mobility, clearance: 1.4 }, start, finish, surface),
    null,
  );
});

test("Al Basrah estimates different speeds for a road, a field and open sand", () => {
  const at = approximateMaterialAt("albasrah", 4000, 4000);
  assert.ok(at);
  const road = at({ x: 488 * 4, y: 400 * 4 });
  const field = at({ x: 405 * 4, y: 505 * 4 });
  const sand = at({ x: 100 * 4, y: 360 * 4 });
  assert.ok(road && field && sand);
  assert.ok(road[0] > field[0] && field[0] > sand[0]);
});

test("Al Basrah uses surveyed runway dirt and paved terminal roads", () => {
  const materials = approximateMaterialAt("albasrah", 4000, 4000);
  const surface = alBasrahSurface(4000, 4000);
  assert.equal(materials?.({ x: 1150, y: 1180 })?.[0], 0.63);
  assert.equal(materials?.({ x: 1250, y: 1270 })?.[0], 0.63);
  assert.equal(materials?.({ x: 1560, y: 1520 })?.[0], 1);
  assert.equal(surface({ x: 1560, y: 1520 }), "road");
});

test("Al Basrah uses the surveyed gravel crossing and blocks adjacent canal water", () => {
  const surface = alBasrahSurface(4000, 4000);
  const materials = approximateMaterialAt("albasrah", 4000, 4000);
  const crossing = { x: 1567, y: 2048 };
  assert.equal(surface(crossing), "ground");
  assert.equal(materials?.(crossing)?.[0], 0.83);
  assert.equal(surface({ x: 1564, y: 2048 }), "water");
  assert.equal(surface({ x: 1567, y: 2057 }), "water");
});

test("Al Basrah FV510 detours around the western canal and can use the road crossing", () => {
  const raw = readFileSync(new URL("../../public/navigation/albasrah-depth.bin", import.meta.url));
  const depth = readDepthGrid(Uint8Array.from(raw).buffer);
  assert.ok(depth);
  const surface = alBasrahSurface(4000, 4000, depth);
  const point = (x: number, y: number) => ({ x: x * 4, y: y * 4 });
  assert.equal(surface(point(466, 473)), "water");
  assert.equal(surface(point(492, 421)), "bridge");
  const fv510 = {
    ...mobility,
    uphill: 0.6,
    downhill: 0.75,
    fordingDepth: 0.85,
    runningGear: 1,
  } as const;
  const heights = terrain(() => 0);
  const materials = approximateMaterialAt("albasrah", 4000, 4000);
  const route = navigate(
    heights,
    4000,
    4000,
    [],
    fv510,
    point(460, 457),
    point(471, 486),
    surface,
    undefined,
    materials,
  );
  assert.ok(route && route.metres > 200);
  assert.ok(route.points.some((p) => surface(p) === "bridge"));
  const crossing = navigate(
    heights,
    4000,
    4000,
    [],
    fv510,
    point(491, 402),
    point(492, 436),
    surface,
    undefined,
    materials,
  );
  assert.ok(crossing && crossing.metres < 150);
});

test("Al Basrah FV510 stays on the west bank via the highway bridge", () => {
  const raw = readFileSync(new URL("../../public/navigation/albasrah-depth.bin", import.meta.url));
  const depth = readDepthGrid(Uint8Array.from(raw).buffer);
  assert.ok(depth);
  const surface = alBasrahSurface(4000, 4000, depth);
  const point = (x: number, y: number) => ({ x: x * 4, y: y * 4 });
  assert.equal(surface(point(604, 404)), "bridge");
  assert.equal(surface(point(596, 406)), "water");
  const fv510 = {
    ...mobility,
    uphill: 0.6,
    downhill: 0.75,
    clearance: 1.65,
    fordingDepth: 0.85,
    runningGear: 1,
  } as const;
  const route = navigate(
    terrain(() => 0),
    4000,
    4000,
    [],
    fv510,
    point(614, 448),
    point(580, 146),
    surface,
    undefined,
    approximateMaterialAt("albasrah", 4000, 4000),
  );
  assert.ok(route && route.metres < 1500);
  assert.ok(route.points.every(({ x }) => x <= 625 * 4));
  assert.ok(route.points.some((p) => p.y > 396 * 4 && p.y < 415 * 4 && surface(p) === "bridge"));
});

test("Al Basrah's southern channels block direct routes and keep the road crossing open", () => {
  const surface = alBasrahSurface(4000, 4000);
  assert.equal(surface({ x: 550 * 4, y: 765 * 4 }), "water");
  assert.equal(surface({ x: 604 * 4, y: 745 * 4 }), "water");
  assert.equal(surface({ x: 554 * 4, y: 692 * 4 }), "bridge");
});

test("mapped rivers block distinct channels and preserve mapped crossings", () => {
  const surface = (id: string, x: number, y: number) =>
    mappedWaterSurface(id, 1000, 1000)?.({ x, y });
  assert.equal(surface("narva", 786, 320), "water");
  assert.equal(surface("narva", 751, 421), "bridge");
  assert.equal(surface("gorodok", 601, 576), "water");
  assert.equal(surface("oskil_river", 366, 712), "water");
  assert.equal(surface("oskil_river", 521, 632), "bridge");
});

test("Pacific Proving Grounds mask separates the islands from the open ocean", () => {
  const file = new URL("../../public/navigation/pacificprovinggrounds-water.bin", import.meta.url);
  const sample = readDepthGrid(Uint8Array.from(readFileSync(file)).buffer);
  assert.ok(sample);
  assert.equal(sample({ x: (170 * 4032) / 650, y: (470 * 4032) / 650 })?.depth, 0);
  assert.ok((sample({ x: 2000, y: 1200 })?.depth ?? 0) > 3);
});

test("vehicle detours around a building with a thin fence", () => {
  const obstacles = readObstructions(
    [
      ["solid", [20, 15], [40, 15], [40, 25], [20, 25]],
      ["fence", [40, 21.3], [50, 21.3], [50, 21.55], [40, 21.55]],
    ],
    1.4,
  );
  assert.ok(obstacles);
  const heights = terrain(() => 0);
  const start = { x: 10, y: 20 };
  const finish = { x: 60, y: 20 };
  assert.ok(obstacles(start, finish));
  assert.ok(obstacles({ x: 45, y: 16 }, { x: 45, y: 26 }));
  const route = navigate(heights, 100, 100, [], mobility, start, finish, undefined, obstacles);
  assert.ok(route && route.metres > 50);
  for (let i = 1; i < route.points.length; i++) {
    assert.equal(obstacles(route.points[i - 1], route.points[i]), false);
  }
  assert.equal(
    navigate(heights, 100, 100, [], mobility, start, { x: 25, y: 20 }, undefined, obstacles),
    null,
  );
});

test("a motorcycle fits between nearby obstacles where a tank cannot", () => {
  const data = [
    ["fence", [12, 12], [52, 12], [52, 13], [12, 13]],
    ["fence", [12, 15], [52, 15], [52, 16], [12, 16]],
  ];
  const start = { x: 10, y: 14 };
  const finish = { x: 54, y: 14 };
  assert.equal(readObstructions(data, 0.55)?.(start, finish), false);
  assert.equal(readObstructions(data, 1.85)?.(start, finish), true);
});

test("infantry may cross a fence but still avoids a solid footprint", () => {
  const data = [
    ["fence", [10, 10], [20, 10], [20, 11], [10, 11]],
    ["solid", [10, 20], [20, 20], [20, 25], [10, 25]],
  ];
  const vehicle = readObstructions(data, 1.4);
  const infantry = readObstructions(data, 0.3, false);
  assert.ok(vehicle && infantry);
  assert.ok(vehicle({ x: 15, y: 8 }, { x: 15, y: 14 }));
  assert.equal(infantry({ x: 15, y: 8 }, { x: 15, y: 14 }), false);
  assert.ok(infantry({ x: 15, y: 17 }, { x: 15, y: 28 }));
});

test("every advertised vehicle obstacle map has valid SDK footprints", () => {
  for (const id of obstacleMapIds) {
    const file = new URL(`../../public/navigation/${id}-obstacles.json`, import.meta.url);
    const data: ["solid" | "fence", ...[number, number][]][] = JSON.parse(
      readFileSync(file, "utf8"),
    );
    const blocked = readObstructions(data, 1.4);
    const bounds = sdkLayers[id as keyof typeof sdkLayers];
    assert.ok(blocked && bounds, id);
    const width = Number(bounds[0]);
    const height = Number(bounds[1]);
    for (const kind of ["solid", "fence"]) {
      const sample = data.find(
        ([type, ...corners]) =>
          type === kind && corners.every(([x, y]) => x >= 0 && y >= 0 && x <= width && y <= height),
      );
      assert.ok(sample, id);
      const [, ...corners] = sample;
      const point = {
        x: corners.reduce((sum, [x]) => sum + x, 0) / corners.length,
        y: corners.reduce((sum, [, y]) => sum + y, 0) / corners.length,
      };
      assert.ok(blocked(point, point), id);
    }
  }
});

test("Al Basrah truck route avoids a building on the airfield", () => {
  const file = (name: string) => new URL(`../../public/${name}`, import.meta.url);
  const heights = terrain(() => 0);
  const depth = readDepthGrid(
    Uint8Array.from(readFileSync(file("navigation/albasrah-depth.bin"))).buffer,
  );
  const obstacles = readObstructions(
    JSON.parse(readFileSync(file("navigation/albasrah-obstacles.json"), "utf8")),
    1.4,
  );
  assert.ok(depth && obstacles);
  const start = { x: 691.87, y: 1522.09 };
  const finish = { x: 751.87, y: 1522.09 };
  const truck = {
    kmh: 45,
    uphill: 0.4,
    downhill: 0.55,
    start: 15,
    offRoad: 0.62,
    fordingDepth: 0.55,
  };
  const surface = alBasrahSurface(4000, 4000, depth);
  const crossesObstacle = (points: { x: number; y: number }[]) =>
    points.some((point, i) => i > 0 && obstacles(points[i - 1], point));
  const unchecked = navigate(heights, 4000, 4000, [], truck, start, finish, surface);
  const checked = navigate(heights, 4000, 4000, [], truck, start, finish, surface, obstacles);
  assert.ok(unchecked && crossesObstacle(unchecked.points));
  assert.ok(checked && !crossesObstacle(checked.points));
});

test("every advertised navigation depth grid is shipped and contains wet and dry terrain", () => {
  for (const id of depthMapIds) {
    const file = new URL(`../../public/navigation/${id}-depth.bin`, import.meta.url);
    const data = readFileSync(file);
    assert.ok(readDepthGrid(Uint8Array.from(data).buffer), id);
    let dry = 0;
    let wet = 0;
    for (let i = 20; i < data.length; i += 2) {
      const depth = data.readInt16LE(i);
      if (depth <= 0) dry++;
      else if (depth < 32767) wet++;
    }
    assert.ok(dry > 32 && wet > 32, id);
  }
});

test("Al Basrah SDK elevations distinguish a ford, an island and the deep channel", () => {
  const file = new URL("../../public/navigation/albasrah-depth.bin", import.meta.url);
  const depth = readDepthGrid(Uint8Array.from(readFileSync(file)).buffer);
  assert.ok(depth);
  const surface = alBasrahSurface(4000, 4000, depth);
  const ford = surface({ x: 685 * 4, y: 295 * 4 });
  const island = surface({ x: 680 * 4, y: 290 * 4 });
  const channel = surface({ x: 680 * 4, y: 220 * 4 });
  assert.ok(typeof ford === "object" && ford.depth > 0 && ford.depth <= 0.55);
  assert.ok(typeof island === "object" && island.depth === 0);
  assert.ok(typeof channel === "object" && channel.depth > 3);
  assert.equal(surface({ x: 650 * 4, y: 443 * 4 }), "bridge");
});

test("Harju keeps dry terrain passable and blocks the bay for a land vehicle", () => {
  const file = new URL("../../public/navigation/harju-depth.bin", import.meta.url);
  const depth = readDepthGrid(Uint8Array.from(readFileSync(file)).buffer);
  assert.ok(depth);
  const surface = (point: { x: number; y: number }) => depth(point) ?? "water";
  const dry = { x: 1971, y: 1165 };
  const bay = { x: 2016, y: 2778 };
  assert.equal(depth(dry)?.depth, 0);
  assert.ok((depth(bay)?.depth ?? 0) > 10);
  assert.ok(
    navigate(
      terrain(() => 0),
      4032,
      4032,
      [],
      mobility,
      dry,
      { x: 2040, y: 1200 },
      surface,
    ),
  );
  assert.equal(
    navigate(
      terrain(() => 0),
      4032,
      4032,
      [],
      mobility,
      dry,
      bay,
      surface,
    ),
    null,
  );
});

test("Tallil and Mutaha use SDK depth at the river and keep nearby terrain dry", () => {
  for (const [id, size, river, land] of [
    ["tallil_outskirts", 4680, [281, 160], [100, 200]],
    ["mutaha", 2755, [194, 130], [300, 300]],
  ] as const) {
    const file = new URL(`../../public/navigation/${id}-depth.bin`, import.meta.url);
    const depth = readDepthGrid(Uint8Array.from(readFileSync(file)).buffer);
    assert.ok(depth);
    const surface = sdkSurface(id, size, size, depth);
    const at = ([x, y]: readonly [number, number]) =>
      surface({ x: (x * size) / 450, y: (y * size) / 450 });
    const water = at(river);
    assert.ok(typeof water === "object" && water.depth > 0.6 && water.depth < 1, id);
    const dry = at(land);
    assert.ok(dry === "ground" || (typeof dry === "object" && dry.depth === 0), id);
  }
});

test("Kokan uses SDK river depth without flooding terrain outside the river", () => {
  const file = new URL("../../public/navigation/kokan-depth.bin", import.meta.url);
  const depth = readDepthGrid(Uint8Array.from(readFileSync(file)).buffer);
  assert.ok(depth);
  const surface = sdkSurface("kokan", 2496, 2496, depth);
  const ford = surface({ x: 690 * 2.496, y: 640 * 2.496 });
  assert.ok(typeof ford === "object" && ford.depth > 0 && ford.depth < 0.25);
  assert.equal(surface({ x: 890 * 2.496, y: 230 * 2.496 }), "ground");
});

test("SDK depth samples preserve islands above the river surface", () => {
  const buffer = new ArrayBuffer(28);
  const view = new DataView(buffer);
  view.setFloat32(8, 4, true);
  view.setUint16(12, 2, true);
  view.setUint16(14, 2, true);
  view.setFloat32(16, 2, true);
  [-100, 100, -100, 100].forEach((value, i) => view.setInt16(20 + i * 2, value, true));
  const sample = readDepthGrid(buffer);
  assert.deepEqual(sample?.({ x: 0, y: 1 }), { depth: 0, elevation: 3 });
  assert.deepEqual(sample?.({ x: 3, y: 1 }), { depth: 0.5, elevation: 1.5 });
  assert.equal(sample?.({ x: 5, y: 1 }), undefined);
  view.setInt16(26, 32767, true);
  assert.equal(sample?.({ x: 3, y: 1 }), undefined);
});

test(
  "Harju routes tracked vehicles across the road bridge instead of the shallow SDK riverbed",
  { skip: !existsSync("public/heights/harju.bin") },
  () => {
    const size = 4032;
    const depth = readDepthGrid(
      Uint8Array.from(readFileSync("public/navigation/harju-depth.bin")).buffer,
    );
    assert.ok(depth);
    const base = sdkSurface("harju", size, size, depth);
    const crossings = mappedWaterSurface("harju", size, size);
    const surface = (point: { x: number; y: number }) => crossings?.(point) ?? base(point);
    const raw = readFileSync("public/heights/harju.bin");
    const heights = decode(raw[0] === 31 ? gunzipSync(raw) : raw, 1);
    assert.ok(heights);
    const obstacles = readObstructions(
      JSON.parse(readFileSync("public/navigation/harju-obstacles.json", "utf8")),
      1,
      true,
    );
    const vehicle = { ...mobility, fordingDepth: 0.85, clearance: 1 };
    const river = { x: 1901, y: 1282 };
    assert.ok(depth(river)!.depth > 0 && depth(river)!.depth < vehicle.fordingDepth);
    assert.equal(endpointIssue(river, vehicle, surface), "water");
    assert.equal(endpointIssue(river, { ...vehicle, swimKmh: 13 }, surface), undefined);
    assert.equal(surface({ x: 1913, y: 1257 }), "bridge");
    const route = navigate(
      heights,
      size,
      size,
      [
        [1820, 1180],
        [1995, 1180],
        [1995, 1330],
        [1820, 1330],
      ],
      vehicle,
      { x: 1873, y: 1220 },
      { x: 1952, y: 1294 },
      surface,
      obstacles,
    );
    assert.ok(route?.points.some((point) => surface(point) === "bridge"));
  },
);

test("Al Basrah's main river is blocked and its road bridges are passable", () => {
  const surface = alBasrahSurface(4000, 4000);
  assert.equal(surface({ x: 680 * 4, y: 244 * 4 }), "water");
  assert.equal(surface({ x: 650 * 4, y: 443 * 4 }), "bridge");
  assert.equal(surface({ x: 748 * 4, y: 742 * 4 }), "bridge");
  assert.equal(surface({ x: 322 * 4, y: 193 * 4 }), "road");
});

test("driving time includes acceleration once and scales it for a short move", () => {
  const driving = { ...mobility, start: 0, acceleration: 6 };
  const start = { x: 10, y: 30 };
  const heights = terrain(() => 0);
  const plan = (x: number) => navigate(heights, 100, 100, [], driving, start, { x, y: 30 });
  assert.equal(plan(10)?.seconds, 0);
  assert.equal(Math.round(plan(30)?.seconds ?? NaN), 5);
  assert.equal(Math.round(plan(90)?.seconds ?? NaN), 11);
});

test("SDK vehicle pace uses the model's gearing and keeps the class fallback", () => {
  const pmv = vehiclePace("PMV Mag58", 67, 3);
  assert.ok(Math.abs(pmv.kmh - 70.14) < 0.001);
  assert.equal(pmv.shifts?.seconds, 0.2);
  assert.deepEqual(vehiclePace("PMV RWS M2", 67, 3), pmv);
  assert.deepEqual(vehiclePace("unlisted model", 47, 6), {
    kmh: 47,
    acceleration: 6,
    shifts: undefined,
  });
});

test("gear shifts are counted only below the attainable launch speed", () => {
  const driving = { ...mobility, start: 0, acceleration: 4 };
  const course = (shifts?: { seconds: number; thresholds: number[] }) =>
    navigate(
      terrain(() => 0),
      100,
      100,
      [],
      { ...driving, shifts },
      { x: 10, y: 30 },
      { x: 90, y: 30 },
    );
  const shifted = course({ seconds: 0.5, thresholds: [15, 25, 50] });
  assert.equal((shifted?.seconds ?? 0) - (course()?.seconds ?? 0), 1);
});

test("routing crosses water only via a bridge", () => {
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    mobility,
    { x: 20, y: 30 },
    { x: 80, y: 30 },
    ({ x, y }) => (x >= 42 && x <= 58 ? (Math.abs(y - 60) <= 3 ? "bridge" : "water") : "ground"),
  );
  assert.ok(route);
  const crossing = route.points.filter(({ x }) => x >= 42 && x <= 58);
  assert.ok(crossing.length && crossing.every(({ y }) => Math.abs(y - 60) <= 3));
});

test("routing finds a narrow bridge between lines of the coarse search grid", () => {
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    mobility,
    { x: 20, y: 24 },
    { x: 80, y: 24 },
    ({ x, y }) => (x >= 42 && x <= 58 ? (Math.abs(y - 44) < 1 ? "bridge" : "water") : "ground"),
  );
  assert.ok(route?.points.some(({ x, y }) => x >= 42 && x <= 58 && y === 44));
});

test("a longer road wins when its travel time is lower", () => {
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    { ...mobility, offRoad: 0.5 },
    { x: 10, y: 40 },
    { x: 90, y: 40 },
    ({ y }) => (Math.abs(y - 30) <= 3 ? "road" : "ground"),
  );
  assert.ok(route);
  assert.ok(route.metres > 80);
  assert.ok(route.seconds < 21);
});

test("fording uses depth and banks between islands", () => {
  const river = ({ x, y }: { x: number; y: number }) => {
    if (x < 32 || x > 68) return "ground";
    const depth = Math.abs(x - 50) < 4 ? 0 : Math.abs(y - 60) < 5 ? 0.4 : 2;
    return { depth, elevation: -depth };
  };
  const start = { x: 20, y: 30 };
  const finish = { x: 80, y: 30 };
  assert.equal(
    navigate(
      terrain(() => 0),
      100,
      100,
      [],
      mobility,
      start,
      finish,
      river,
    ),
    null,
  );
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    { ...mobility, fordingDepth: 0.5 },
    start,
    finish,
    river,
  );
  assert.ok(route);
  const wading = route.points.filter((point) => {
    const surface = river(point);
    return typeof surface === "object" && surface.depth > 0;
  });
  assert.ok(wading.length && wading.every(({ y }) => Math.abs(y - 60) < 5));
});

test("navigation preserves endpoints and estimates flat travel time", () => {
  const start = { x: 7, y: 30 };
  const finish = { x: 86, y: 30 };
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    mobility,
    start,
    finish,
  );
  assert.ok(route);
  assert.deepEqual(route.points[0], start);
  assert.deepEqual(route.points.at(-1), finish);
  assert.equal(route.metres, 79);
  assert.deepEqual(routePosition(route, 4), start);
  assert.ok(Math.abs(routePosition(route, 8).x - 37) < 1e-8);
  assert.deepEqual(routePosition(route, 15), finish);
  assert.ok(Math.abs(route.seconds - 12.9) < 1e-8);
});

test("navigation goes around a steep ridge", () => {
  const heights = terrain((x, y) => (x >= 22 && x <= 27 && y < 30 ? 50 : 0));
  const route = navigate(heights, 100, 100, [], mobility, { x: 20, y: 30 }, { x: 80, y: 30 });
  assert.ok(route);
  assert.ok(route.points.some(({ y }) => y >= 60));
  assert.ok(route.metres > 60);
});

test("navigation rejects endpoints outside the layer boundary", () => {
  const border: [number, number][] = [
    [0, 0],
    [60, 0],
    [60, 100],
    [0, 100],
  ];
  assert.equal(
    navigate(
      terrain(() => 0),
      100,
      100,
      border,
      mobility,
      { x: 20, y: 20 },
      { x: 80, y: 20 },
    ),
    null,
  );
});

test("helicopters plan a direct flight across terrain", () => {
  const start = { x: 10, y: 30 };
  const finish = { x: 90, y: 30 };
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    { ...mobility, mode: "air" },
    start,
    finish,
    () => "water",
    () => true,
  );
  assert.deepEqual(route, { points: [start, finish], metres: 80, seconds: 8 });
  assert.equal(routePosition(route, 4).x, (start.x + finish.x) / 2);
});

test("boats navigate around islands and reject destinations on land", () => {
  const boat = { ...mobility, mode: "water" } as const;
  const start = { x: 10, y: 50 };
  const finish = { x: 90, y: 50 };
  const surface = ({ x, y }: { x: number; y: number }) =>
    x >= 42 && x <= 58 && y >= 35 && y <= 65 ? "ground" : "water";
  const route = navigate(
    terrain(() => 0),
    100,
    100,
    [],
    boat,
    start,
    finish,
    surface,
  );
  assert.ok(route && route.metres > 80);
  assert.ok(route.points.every((point) => surface(point) === "water"));
  assert.equal(endpointIssue({ x: 50, y: 50 }, boat, surface), "land");
});

test("distinct route alternatives preserve the endpoints and avoid barriers", () => {
  const start = { x: 20, y: 100 };
  const finish = { x: 180, y: 100 };
  const surface = ({ x, y }: { x: number; y: number }) =>
    x >= 88 && x <= 112 && y >= 70 && y <= 130 ? "water" : "ground";
  const args: Parameters<typeof navigate> = [
    terrain(() => 0),
    200,
    200,
    [],
    mobility,
    start,
    finish,
    surface,
  ];
  const primary = navigate(...args);
  assert.ok(primary);
  const routes = routeAlternatives(primary, ...args);
  assert.ok(routes.length > 0);
  assert.ok(routes.every(({ points }) => points[0] === start && points.at(-1) === finish));
  assert.ok(
    routes.some(({ points }) =>
      points.some(
        ({ x, y }) =>
          x >= 88 && x <= 112 && (primary.points.some((p) => p.y < 70) ? y > 130 : y < 70),
      ),
    ),
  );
});

test("amphibious vehicles can swim across deep water between driveable shores", () => {
  const amphibious = { ...mobility, start: 0, swimKmh: vehicleSwimSpeed("AAVP-7A1") };
  const depths = ({ x }: { x: number }) =>
    x >= 32 && x <= 68 ? { depth: 4, elevation: -4 } : ("ground" as const);
  const start = { x: 8, y: 20 };
  const finish = { x: 92, y: 20 };
  const path = (profile = amphibious, end = finish) =>
    navigate(
      terrain(() => 0),
      100,
      40,
      [],
      profile,
      start,
      end,
      depths,
    );
  assert.equal(vehicleSwimSpeed("LAV 6"), undefined);
  assert.equal(endpointIssue({ x: 48, y: 20 }, amphibious, depths), undefined);
  assert.equal(path({ ...amphibious, swimKmh: undefined }), null);
  const route = path();
  assert.ok(route);
  assert.ok(route.seconds >= 12);
  assert.ok(path(amphibious, { x: 48, y: 20 }));
  const wall = (a: { x: number }, b: { x: number }) => a.x < 32 && b.x >= 32;
  assert.equal(
    navigate(
      terrain(() => 0),
      100,
      40,
      [],
      amphibious,
      start,
      finish,
      depths,
      wall,
    ),
    null,
  );
});
