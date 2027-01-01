import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { collisionDimensions } from "./navigation-vehicle-collision.ts";

const extra = new Map([
  ["KrAZ-6322 Transport", "Kraz-6322/Meshes/SKPHYS_Kraz_Rigged"],
  ["KrAZ-6322 Logistics", "Kraz-6322/Meshes/SKPHYS_Kraz_Rigged"],
  ["MTLB Logistics", "MTLB/Meshes/SKPHYS_MTLB"],
  ["MTLB 6MA UB-32", "MTLB/Meshes/SKPHYS_MTLB"],
  ["MT-LBM 6MA", "MTLB/Meshes/SKPHYS_MTLB"],
  ["MSVS Transport", "CAF_Utility_Truck/Meshes/msvs_body_Physics"],
  ["Ural-4320 Transport", "Ural4320/Meshes/Ural_4320_PhysicsAsset"],
  ["Ural-4320 Logistics", "Ural4320/Meshes/Ural_4320_PhysicsAsset"],
  ["Logistics Pickup Truck", "Technical4Seater/Meshes/SKPHYS_Technical_4_Seater"],
  ["M1151 Technical DSHK", "M1151/Meshes/SKPHYS_M1151"],
  ["CTM131 Logistics", "CTM131_Truck/Meshes/MV3_Body_PhysicsAsset"],
  ["CTM131 QJY88", "CTM131_Truck/Meshes/MV3_Body_PhysicsAsset"],
  ["CTM131 QJZ89", "CTM131_Truck/Meshes/MV3_Body_PhysicsAsset"],
  ["CTM131 Transport QJY88", "CTM131_Truck/Meshes/MV3_Body_PhysicsAsset"],
  ["CTM131 Transport QJZ89", "CTM131_Truck/Meshes/MV3_Body_PhysicsAsset"],
  ["CSK131 HJ8", "CSK131/Meshes/CSK_Body_PhysicsAsset"],
  ["ZSD05", "ZBD05/Mesh/ZBD2000_Chassis_PhysicsAsset"],
  ["ZSL10", "ZBL08/Meshes/ZBL08_Body_PhysicsAsset"],
  ["BMC-185 Transport", "BMC_185_Truck/Meshes/SKPHYS_BMC-185-09C"],
  ["M1126 CROWS M240", "M1126/Meshes/SKPHYS_M1126_Body_altcol"],
  ["BTR-DG Logistics", "BTR-D/mesh/BTRD_PhysicsAsset"],
  ["FV510 Milan", "FV510/meshes/FV510_PhysicsAsset"],
  ["Technical M2", "Technical2Seater/Meshes/SKPHYS_Technical_2Seater"],
]);

export type Dimensions = { length: number; width: number; height: number };
export type Measurement = Dimensions & { blueprint: string; physics: string };

const vehiclePath = /\/Game\/Vehicles\/[A-Za-z0-9_/-]+/g;
const blueprint = /\/BP_/i;
const auxiliary = /\/Weapons\/|\/Turrets\/|\/Wrecks?\/|\/Anim|Config/i;
const meshPath = /\/(Meshes|Mesh|Models|SkeletalMesh)\//i;
const auxiliaryMesh =
  /turret|gun|weapon|wreck|engine|ammo|viewblock|camonet|collision|_col|skeleton|phantom/i;

export function sdkVehicleDimensions(
  content: string,
  exported: Record<string, Measurement[]>,
  names: Map<string, string>,
  catalog: Set<string>,
) {
  const known = new Map(
    Object.values(exported)
      .flat()
      .map(({ blueprint, physics }) => [blueprint, physics.split(".")[0]]),
  );
  const located = new Map<string, string>();
  const guess = (path: string) => {
    const file = join(content, path.replace(/^\/Game\//, "") + ".uasset");
    if (existsSync(file)) return file;
  };
  const assets = new Map<string, string[]>();
  const links = (path: string) => {
    let list = assets.get(path);
    if (!list) {
      const file = guess(path);
      list = file ? [...new Set(readFileSync(file).toString("latin1").match(vehiclePath))] : [];
      assets.set(path, list);
    }
    return list;
  };
  const dimensions = new Map<string, Dimensions | undefined>();
  const measure = (path: string) => {
    if (!dimensions.has(path)) {
      const file = guess(path);
      dimensions.set(path, file ? collisionDimensions(file) : undefined);
    }
    return dimensions.get(path);
  };

  function locateHull(path: string, seen = new Set<string>()): string[] {
    if (seen.has(path)) return [];
    seen.add(path);
    const sdk = known.get(path);
    if (sdk && measure(sdk)) return [sdk];
    const referenced = links(path);
    const meshes = referenced.filter(
      (asset) => meshPath.test(asset) && !auxiliaryMesh.test(asset.split("/").at(-1)!),
    );
    const physical = meshes.flatMap((mesh) =>
      links(mesh).filter(
        (asset) => /phys/i.test(asset.split("/").at(-1)!) && Boolean(measure(asset)),
      ),
    );
    if (physical.length) return [...new Set(physical)];
    return referenced
      .filter(
        (asset) =>
          blueprint.test(asset) &&
          !auxiliary.test(asset) &&
          asset.split("/").length < 7 &&
          !/generic|turret|weapon|wreck|engine|animation/i.test(asset),
      )
      .flatMap((base) => locateHull(base, seen));
  }

  const root = join(content, "Settings", "Vehicle");
  const normalize = (name: string, faction: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .replace(new RegExp(`^(?:${faction.toLowerCase()})+`), "");
  const settings = new Set<string>();
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!file.endsWith(".uasset")) continue;
    const asset = "/Game/Settings/Vehicle/" + file.replaceAll("\\", "/").slice(0, -7);
    settings.add(asset);
    const slash = asset.lastIndexOf("/");
    const folder = asset.slice(0, slash);
    const key = folder + "/" + normalize(asset.slice(slash + 1), folder.split("/").at(-1)!);
    located.set(key, located.has(key) ? "" : asset);
  }
  const collected = new Map<string, Set<string>>();
  const samples = new Map<string, Measurement[]>();
  for (const [path, name] of names) {
    if (!catalog.has(name)) continue;
    const slash = path.lastIndexOf("/");
    const folder = path.slice(0, slash);
    const key = folder + "/" + normalize(path.slice(slash + 1), folder.split("/").at(-1)!);
    const actual = settings.has(path) ? path : located.get(key) || path;
    const hulls = collected.get(name) ?? new Set<string>();
    const fromEditor = exported[actual] ?? [];
    for (const measurement of fromEditor) {
      const collision = measurement.physics.split(".")[0];
      if (measure(collision)) hulls.add(collision);
    }
    for (const asset of links(actual).filter((candidate) => blueprint.test(candidate))) {
      for (const hull of locateHull(asset)) hulls.add(hull);
    }
    collected.set(name, hulls);
    samples.set(name, [...(samples.get(name) ?? []), ...fromEditor]);
  }
  const result = new Map<string, Dimensions & { source: "collision" | "mesh" }>();
  for (const name of catalog) {
    const assets = collected.get(name) ?? new Set<string>();
    const fallback = extra.get(name);
    if (!assets.size && fallback) assets.add("/Game/Vehicles/" + fallback);
    const collision = [...assets].flatMap((asset) => measure(asset) ?? []);
    const mesh = (samples.get(name) ?? []).filter(
      ({ width, height, length }) =>
        width >= 0.4 && width <= 5 && height >= 0.25 && length >= width && length <= 16,
    );
    const values = collision.length ? collision : mesh;
    if (!values.length) continue;
    result.set(name, {
      length: Math.max(...values.map(({ length }) => length)),
      width: Math.max(...values.map(({ width }) => width)),
      height: Math.max(...values.map(({ height }) => height)),
      source: collision.length ? "collision" : "mesh",
    });
  }
  return result;
}
