import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

type Team = { allowedFactions: string[] };

const root = new URL("../../", import.meta.url);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, root), "utf8"));
const maps = read("src/data/layers.json") as Record<string, { layers: { id: string }[] }>;
const factions = read("src/data/layer_factions.json") as Record<
  string,
  { team1: Team; team2: Team }
>;

test("every layer knows which factions each team may take", () => {
  const empty = Object.values(maps)
    .flatMap((m) => m.layers.map((l) => l.id))
    .filter(
      (id) =>
        !factions[id]?.team1.allowedFactions.length || !factions[id]?.team2.allowedFactions.length,
    );
  assert.deepEqual(empty, []);
});

test("goose bay invasion v2 attackers are chinese only", () => {
  const goose = factions.GooseBay_Invasion_v2;
  assert.deepEqual(goose.team1.allowedFactions, ["PLAAGF", "PLANMC"]);
  assert.ok(goose.team2.allowedFactions.includes("CAF"));
  assert.ok(!goose.team2.allowedFactions.includes("PLA"));
});
