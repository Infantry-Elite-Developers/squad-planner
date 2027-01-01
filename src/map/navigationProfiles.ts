import sdk from "../data/navigation-sdk.json" with { type: "json" };
import sdkShifts from "../data/navigation-sdk-shifts.json" with { type: "json" };
import sdkDimensions from "../data/navigation-vehicle-dimensions.json" with { type: "json" };

const dimensions: Partial<Record<string, { width: number; source: string }>> =
  sdkDimensions.vehicles;

const configs: Record<string, number> = Object.fromEntries(
  Object.entries(sdk).map(([path, speed]) => [path.split("/").at(-1), speed]),
);

const models: Record<string, string> = {
  "ACV-15 MG3": "BP_ACV15_VehicleConfig_Tracked",
  "ACV-15 M2": "BP_ACV15_VehicleConfig_Tracked",
  "ACV-15 25mm": "BP_ACV15_VehicleConfig_Tracked",
  "PMV Mag58": "BP_PMV_VehicleConfig",
  "PMV RWS M2": "BP_PMV_VehicleConfig",
  "M1151 TOW": "BP_M1151_VehicleConfig",
  "M1151 M2": "BP_M1151_VehicleConfig",
  "M1151 M240": "BP_M1151_VehicleConfig",
  "M1151 Mk19": "BP_M1151_VehicleConfig",
  "M1151 CROWS M2": "BP_M1151_VehicleConfig",
  "Quad Bike": "BP_Quadbike_VehicleConfig",
  "Minsk 400": "BP_minsk_VehicleConfig",
  "FV510 Milan": "BP_FV510_VehicleConfig_Tracked",
  FV107: "BP_FV107_VehicleConfigTracked",
  FV4034: "BP_FV4034_VehicleConfig_Tracked",
  "LAV 6": "BP_LAV6_VehicleConfig",
  "LAV-25": "BP_LAV25_VehicleConfig",
  "Leopard 2A6M CAN": "BP_Leopard2A6_VehicleConfig_Tracked",
  "BMD-1M": "BP_BMD1M_VehicleConfig_Tracked",
  "BMD-4M": "BP_BMD4M_VehicleConfig_Tracked",
  "BTR-D": "BP_BTR-D_Transport_VehicleConfig_Tracked",
  "BRDM-2": "BP_BRDM-2_VehicleConfig",
  M1117: "BP_BP_M1117_VehicleConfig",
  Coyote: "BP_LAV2Coyote_VehicleConfig",
  TAPV: "BP_TAPV_VehicleConfig",
  M60T: "BP_M60T_VehicleConfig_Tracked",
  "T-62": "BP_T62_VehicleConfigTracked",
  ZBD04A: "BP_ZBD04A_VehicleConfig_Tracked",
  ZBD05: "BP_ZBD05_VehicleConfig_Tracked",
  ASLAV: "BP_ASLAV_VehicleConfig",
  "AAVP-7A1": "BP_AAVP7A1_VehicleConfigTracked",
  "BMP-1": "BP_BMP1_VehicleConfigTracked",
  "BMP-3M": "BP_BMP3M_VehicleConfigTracked",
  "BTR-4": "BP_BTR4_VehicleConfig",
  "BTR-80": "BP_BTR80_VehicleConfig",
  "BTR-MDM": "BP_BTRMDM_VehicleConfig_Tracked",
  FV510: "BP_FV510_VehicleConfig_Tracked",
  M1A2: "BP_M1A2_VehicleConfig_Tracked",
  M2A3: "BP_BFV_VehicleConfig_Tracked",
  "M939 Logistics": "M939Truck_VehicleConfig",
  "M939 Transport": "M939Truck_VehicleConfig",
  "M1126 CROWS M2": "BP_M1126_VehicleConfig",
  "M1126 CROWS M240": "BP_M1126_VehicleConfig",
  "M1128 MGS": "BP_M1128_VehicleConfig",
  "T-72B3": "BP_T72_VehicleConfigTracked",
  "T-90A": "BP_T90A_VehicleConfig_Tracked",
  "Ural-4320 Logistics": "BP_Ural_4320_VehicleConfig",
  "Ural-4320 Transport": "BP_Ural_4320_VehicleConfig",
  ZBL08: "BP_ZBL08_VehicleConfig",
};

const waterSpeeds = new Map([
  ["AAVC-7A1 Logistics", 13],
  ["AAVP-7A1", 13],
  ["LAV-25", 10],
  ["ASLAV", 10],
  ["ZBD05", 30],
  ["ZTD05", 30],
  ["BTR-80", 10],
  ["BTR-82A", 10],
  ["BRDM-2", 9],
  ["BTR-D", 10],
  ["BTR-DG Logistics", 10],
  ["BTR-D Kord", 10],
  ["BTR-D AGS-17", 10],
]);

const shifts: Record<string, { seconds: number; thresholds: number[] }> = sdkShifts;

export function vehiclePace(vehicle: string, fallbackKmh: number, acceleration: number) {
  const name = models[vehicle];
  const limit = configs[name];
  return { kmh: limit ? limit * 0.7 : fallbackKmh, acceleration, shifts: shifts[name] };
}

export function vehicleSwimSpeed(vehicle: string): number | undefined {
  return waterSpeeds.get(vehicle);
}

export function vehicleClearance(vehicle: string, fallback?: number): number | undefined {
  const body = dimensions[vehicle];
  return body?.source === "collision" ? body.width / 2 : fallback;
}
