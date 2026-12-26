import assert from "node:assert/strict";
import { test } from "node:test";
import { changes, mapOf, newcomers, type Folder, type Layer } from "../../tools/game/changes.ts";

const layer = (Name: string, at = 0, assets = ["A-10"], seats = 3): Layer & { at: number } => ({
  Name,
  at,
  teamConfigs: { team1: "USA" },
  units: {
    team1Units: [
      {
        unitObjectName: "USA_Armored",
        factionID: "USA",
        commanderAssets: assets.map((displayName) => ({ displayName })),
        seats,
      } as Layer["units"]["team1Units"][number],
    ],
    team2Units: [],
  },
});
const folder = (...list: Layer[]): Folder => new Map(list.map((l) => [l.Name, l]));

test("an unchanged game leaves nothing to update", () => {
  const c = changes(folder(layer("Narva_AAS_v1")), folder(layer("Narva_AAS_v1")));
  assert.deepEqual(
    Object.values(c).flatMap((v) => (Array.isArray(v) ? v : Object.values(v).flat())),
    [],
  );
});

test("only the layers that moved are rebuilt, a new deck or ability does not touch them", () => {
  const before = folder(layer("Narva_AAS_v1"), layer("Kohat_AAS_v1"), layer("Chora_AAS_v1"));
  const after = folder(
    layer("Narva_AAS_v1", 5, ["F-16"], 4),
    layer("Kohat_AAS_v1", 0, ["F-16"], 4),
    layer("Kohat_AAS_v2", 0, ["F-16"], 4),
  );
  const c = changes(before, after);
  assert.deepEqual(c.ground, ["Narva_AAS_v1"]);
  assert.deepEqual(c.added, ["Kohat_AAS_v2"]);
  assert.deepEqual(c.gone, ["Chora_AAS_v1"]);
  assert.deepEqual(c.units.changed, ["USA_Armored"]);
  assert.deepEqual(c.abilities, ["USA"]);
});

test("a new layer finds its map, a new map does not", () => {
  const maps = { oskil_river: { layers: [{ id: "OskilRiver_AAS_v1" }] } };
  assert.equal(mapOf("OskilRiver_TC_v1", maps), "oskil_river");
  assert.equal(mapOf("Kyiv_AAS_v1", maps), undefined);
});

test("a vehicle and an icon the site has not seen are named", () => {
  const deck = (...vehicles: [string, string][]) => ({
    vehicles: vehicles.map(([name, icon]) => ({ name, icon })),
  });
  const before = [deck(["M1A1", "map_tank"])];
  assert.deepEqual(newcomers(before, [deck(["M1A1", "map_tank"])]), { names: [], icons: [] });
  assert.deepEqual(
    newcomers(before, [
      deck(["M1A1", "map_tank"]),
      deck(["M10", "map_tank"], ["Drone", "map_drone"]),
    ]),
    { names: ["Drone", "M10"], icons: ["map_drone"] },
  );
});
