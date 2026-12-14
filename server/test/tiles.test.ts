import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { tileUrl } from "../../src/map/tiles.ts";

const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("tile levels are stored as map zoom, the range the map can actually zoom", () => {
  const tiles = JSON.parse(read("src/data/tiles.json")) as Record<
    string,
    { minZ: number; maxZ: number }
  >;
  const map = read("src/components/GameMap.tsx");
  const min = Number(/<MapContainer[\s\S]*?minZoom=\{(-?\d+)\}/.exec(map)![1]);
  const max = Number(/<MapContainer[\s\S]*?maxZoom=\{(-?\d+)\}/.exec(map)![1]);
  const bad = Object.entries(tiles)
    .filter(([, t]) => t.minZ < min || t.maxZ > max || t.minZ > t.maxZ)
    .map(([id, t]) => `${id}: ${t.minZ}..${t.maxZ}`);
  assert.deepEqual(bad, []);
});

test("fool's road has close zoom tiles like the other small maps", () => {
  const tiles = JSON.parse(read("src/data/tiles.json")) as Record<string, { maxZ: number }>;
  assert.ok(tiles.fools_road.maxZ >= 1);
});

test("rebuilt tiles get a new address, so a browser does not show its old copy", () => {
  const base = "/tiles/gorodok/{z}/{x}/{y}.webp";
  assert.equal(tileUrl("gorodok", { minZ: -4, maxZ: 0 }), base);
  assert.equal(tileUrl("gorodok", { minZ: -4, maxZ: 0, v: 2 }), `${base}?v=2`);
});
