import assert from "node:assert/strict";
import { test } from "node:test";
import { line, settle, spearhead } from "../../src/formations.ts";

const unit = (id: string, type: string, x: number, y: number, angle = 0) => ({
  id,
  type,
  x,
  y,
  angle,
});
const round = (list: { id: string; x: number; y: number }[]) =>
  list.map((p) => [p.id, Math.round(p.x * 100) / 100 + 0, Math.round(p.y * 100) / 100 + 0]);

test("infantry lines up by position with a gap and can bend the line", () => {
  const inf = [
    unit("c", "map_infantry", 30, 0),
    unit("a", "map_infantry", 10, 0),
    unit("b", "map_infantry", 20, 0),
  ];
  assert.deepEqual(round(line(inf, 9, 0, 1)), [
    ["a", 0, 0],
    ["b", 10, 0],
    ["c", 20, 0],
  ]);
  assert.deepEqual(round(line(inf, 9, 2, 1)), [
    ["a", 0, 0],
    ["b", 10, 0],
    ["c", 10, 10],
  ]);
});

test("the spearhead keeps armor in the middle and infantry behind it", () => {
  const veh = [
    unit("truck", "map_truck_logistics", 0, 0),
    unit("tank", "map_tank", 50, 0),
    unit("ifv", "map_ifv", 90, 0),
  ];
  const inf = [unit("man", "map_infantry", 0, 40)];
  assert.deepEqual(round(spearhead(veh, inf, 20, true)), [
    ["truck", 0, 0],
    ["tank", 23.15, 0],
    ["ifv", 46.5, 0],
    ["man", 0, 13.5],
  ]);
  assert.deepEqual(
    spearhead(veh, inf, 20, false)
      .slice(0, 3)
      .map((p) => p.id),
    ["truck", "tank", "ifv"],
  );
  const mixed = [veh[1], { ...veh[0], x: 70 }, veh[2]];
  const order = (byClass: boolean) => spearhead(mixed, [], 20, byClass).map((p) => p.id);
  assert.deepEqual(order(true), ["truck", "tank", "ifv"]);
  assert.deepEqual(order(false), ["tank", "truck", "ifv"]);
});

test("a formation stays around its units and never leaves the map", () => {
  const units = [unit("a", "map_infantry", 0, 50), unit("b", "map_infantry", 10, 50)];
  assert.deepEqual(round(settle(units, line(units, 19, 0, 1), 200, 100)), [
    ["a", 0, 50],
    ["b", 20, 50],
  ]);
});
