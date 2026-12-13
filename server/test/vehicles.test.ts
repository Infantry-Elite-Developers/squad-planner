import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

type Deck = { vehicles: { name: string; icon: string; tickets: number }[] };
type Unit = Deck & { id: string; def?: Deck };

const root = new URL("../../", import.meta.url);
const read = (f: string) => readFileSync(new URL(f, root), "utf8");
const units = JSON.parse(read("src/data/units.json")) as Unit[];
const vehicles = units.flatMap((u) => [...u.vehicles, ...(u.def?.vehicles ?? [])]);
const icons = [...new Set(vehicles.map((v) => v.icon))].sort();
const iconOf = (name: string) => [
  ...new Set(vehicles.filter((v) => v.name === name).map((v) => v.icon)),
];
const markers = new URL("public/markers/", root);

test("deck vehicles keep the icon the game draws for them", () => {
  assert.deepEqual(iconOf("KrAZ-6322 BM-21 Grad"), ["T_map_truck_artillery"]);
  assert.deepEqual(iconOf("M1151 CROWS M2"), ["map_jeep_turret"]);
  assert.deepEqual(iconOf("BTR-D Kord"), ["map_trackedjeep"]);
  assert.deepEqual(iconOf("Sprut-SDM1"), ["T_map_mgs"]);
  assert.deepEqual(iconOf("Loach Scout"), ["T_map_helicopter_scout"]);
});

test("every deck vehicle icon can be placed on the map", () => {
  const known = new Set([...read("src/objects.ts").matchAll(/^ {4}(\w+): "/gm)].map((m) => m[1]));
  assert.deepEqual(
    icons.filter((i) => !known.has(i)),
    [],
  );
});

test(
  "every deck vehicle icon has a marker for each side",
  { skip: !existsSync(markers) && "markers.zip is not unpacked" },
  () => {
    const missing = ["default", "blue", "green", "red", "orange"].flatMap((side) =>
      icons
        .filter((i) => !existsSync(new URL(`${side}/vehicles/${i}.svg`, markers)))
        .map((i) => `${side}/${i}`),
    );
    assert.deepEqual(missing, []);
  },
);

test("decks follow the current patch", () => {
  const unit = (id: string) => units.find((u) => u.id === id)!;
  const tickets = (name: string) => [
    ...new Set(vehicles.filter((v) => v.name === name).map((v) => v.tickets)),
  ];
  assert.ok(unit("BAF_CombinedArms").vehicles.some((v) => v.name === "FV510 Milan"));
  assert.ok(!unit("BAF_CombinedArms").vehicles.some((v) => v.name === "FV510"));
  assert.deepEqual(tickets("T-62"), [12]);
  assert.deepEqual(tickets("BMP-1"), [6]);
  assert.deepEqual(tickets("M1064A3 M121"), [10]);
  assert.deepEqual(tickets("Technical UB-32"), [3]);
});
