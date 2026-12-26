import sdk from "../data/navigation-sdk.json";

const configs: Record<string, number> = Object.fromEntries(
  Object.entries(sdk).map(([path, speed]) => [path.split("/").at(-1), speed]),
);

const models: Record<string, string> = {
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

export const speedLimit = (vehicle: string): number | undefined => configs[models[vehicle]];
