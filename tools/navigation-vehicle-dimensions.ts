import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import units from "../src/data/units.json" with { type: "json" };
import { sdkVehicleDimensions, type Measurement } from "./navigation-vehicle-collisions.ts";

const [sdk, measurements] = process.argv.slice(2);
if (!sdk || !measurements) {
  console.error(
    "usage: node tools/navigation-vehicle-dimensions.ts <SDK Squad folder> <measurements.json>",
  );
  process.exit(1);
}

const exported = JSON.parse(readFileSync(measurements, "utf8")) as Record<string, Measurement[]>;
const content = join(sdk, "Content");
const folder = join(content, "Settings", "Vehicle");
const version = readFileSync(join(sdk, "version.txt"), "utf8").trim();
const catalog = new Set(
  units.flatMap(({ vehicles, def }) =>
    [...vehicles, ...(def?.vehicles ?? [])].map(({ name }) => name),
  ),
);
const tableKey =
  /\/Game\/Settings\/Vehicle\/([\w/-]+\/DT_VehicleTable_[\w-]+)\.[\w-]+\.([\w-]+)\.DisplayName_[\w]+/g;
const names = new Map<string, string>();

for (const file of readdirSync(folder, { recursive: true, encoding: "utf8" })) {
  if (!/(?:^|[\\/])DT_VehicleTable_.*\.uasset$/.test(file)) continue;
  const data = readFileSync(join(folder, file));
  const table = data.toString("latin1");
  for (const match of table.matchAll(tableKey)) {
    const [, tablePath, row] = match;
    const directory = tablePath.slice(0, tablePath.lastIndexOf("/"));
    const namespaceStart = match.index - 4;
    const localizationKey = namespaceStart - 33;
    if (localizationKey < 16 || data.readInt32LE(localizationKey - 4) !== 33) continue;
    if (!/^[0-9A-F]{32}\0$/.test(table.slice(localizationKey, namespaceStart))) continue;
    const end = localizationKey - 12;
    for (let start = Math.max(0, end - 220); start < end - 4; start++) {
      const size = data.readInt32LE(start);
      const length = size < 0 ? -2 * size : size;
      if (length < 2 || start + 4 + length !== end) continue;
      const name = data.subarray(start + 4, end).toString(size < 0 ? "utf16le" : "utf8");
      if (!name.endsWith("\0") || !catalog.has(name.slice(0, -1))) continue;
      names.set(`/Game/Settings/Vehicle/${directory}/${row}`, name.slice(0, -1));
      break;
    }
  }
}

const vehicles = sdkVehicleDimensions(content, exported, names, catalog);
if (!vehicles.size) throw new Error("No SDK vehicles matched the planner catalog");
const entries = [...vehicles].sort(([a], [b]) => a.localeCompare(b, "en"));
writeFileSync(
  new URL("../src/data/navigation-vehicle-dimensions.json", import.meta.url),
  JSON.stringify({ sdk: version, vehicles: Object.fromEntries(entries) }, null, 2) + "\n",
);
console.log(`${vehicles.size} vehicles matched the planner catalog`);
