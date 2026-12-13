import { tr } from "./i18n";
export type Side = "blue" | "green" | "red" | "orange";
export type Group = "deployables" | "infantry" | "vehicles";
export type ObjectInfo = { id: string; name: string; group: Group };
export type Placed = {
  id: string;
  type: string;
  side: Side;
  x: number;
  y: number;
  angle: number;
  g?: number;
  name?: string;
};

export const SIDES: { id: Side; name: string; color: string }[] = [
  { id: "blue", name: tr("Свои"), color: "#1e9ce6" },
  { id: "green", name: tr("Отряд"), color: "#3db04a" },
  { id: "red", name: tr("Противник"), color: "#e3343b" },
  { id: "orange", name: tr("Другие"), color: "#f5a20a" },
];

export const GROUPS: { id: Group; name: string }[] = [
  { id: "deployables", name: tr("Постройки") },
  { id: "infantry", name: tr("Пехота") },
  { id: "vehicles", name: tr("Техника") },
];

const list = (group: Group, items: Record<string, string>) =>
  Object.entries(items).map(([id, name]) => ({ id, name: tr(name), group }));

export const OBJECTS: ObjectInfo[] = [
  ...list("deployables", {
    deployable_fob: "FOB (радио)",
    deployable_hab: "HAB",
    deployable_hab_activated: "HAB активный",
    rallypoint: "Rally",
    deployable_ammocrate: "Ящик с БК",
    deployable_repairstation: "Ремонтная станция",
    deployable_HMG: "Пулемёт",
    deployable_GMG: "АГС",
    deployable_anti_tank: "ПТУР",
    deployable_anti_tank_gun: "ПТ-пушка",
    deployable_mortars: "Миномёт",
    deployable_AntiAirGun: "ЗУ",
    deployable_hellcannon: "Hell Cannon",
    deployable_ub32rockets: "UB-32",
    deployable_helipad: "Вертолётная площадка",
    map_mine: "Мина",
  }),
  ...list("infantry", {
    map_genericinfantry: "Пехота",
    map_infmg: "Пулемётчик",
    map_lat: "LAT (лёгкий ПТ)",
    map_hat: "HAT (тяжёлый ПТ)",
    map_marksmansniper: "Снайпер",
    map_infantiair: "ПЗРК",
  }),
  ...list("vehicles", {
    map_motorcycle: "Мотоцикл",
    map_jeep: "Джип",
    map_jeep_turret: "МРАП с турелью",
    map_jeep_transport: "Джип транспорт",
    map_jeep_logistics: "Джип логистика",
    map_jeep_antitank: "Джип ПТ",
    T_map_jeep_antiair: "МРАП ПВО",
    map_jeep_artillery: "Джип артиллерия",
    map_truck_transport: "Грузовик транспорт",
    map_truck_transport_armed: "Грузовик вооружённый",
    map_truck_logistics: "Грузовик логистика",
    map_truck_antiair: "Грузовик ПВО",
    T_map_truck_artillery: "Грузовик артиллерия",
    map_apc: "БТР",
    T_map_apc_open_turret: "БТР с открытой турелью",
    map_ifv: "БМП колёсная",
    T_map_wheeledrecon: "Колёсная разведка",
    map_trackedapc: "БТР гусеничный",
    map_trackedjeep: "Гусеничный БТР с турелью",
    T_map_trackedapc_noturret: "Гусеничный БТР без башни",
    map_trackedifv: "БМП",
    T_map_trackedrecon: "Гусеничная разведка",
    map_trackedheavyifv: "Тяжёлая БМП",
    T_map_mgs: "Лёгкий танк",
    map_tank: "Танк",
    map_antiair: "ПВО",
    T_map_trackedapc_artillery: "Гусеничная артиллерия",
    T_map_trackedapc_logistics: "Гусеничная логистика",
    T_map_trackedapc_msv: "Гусеничный MSV",
    map_transporthelo: "Транспортный вертолёт",
    map_attackhelo: "Ударный вертолёт",
    T_map_helicopter_lightcas: "Лёгкий ударный вертолёт",
    T_map_helicopter_scout: "Разведывательный вертолёт",
    map_jet_a10: "Штурмовик",
    map_handhelddrone: "Дрон",
    T_map_boat_logistics: "Лодка логистика",
    T_map_boat_openturret: "Лодка с пулемётом",
  }),
];
const NON_SPEARHEAD_VEHICLES = new Set([
  "map_transporthelo",
  "map_attackhelo",
  "T_map_helicopter_lightcas",
  "T_map_helicopter_scout",
  "map_jet_a10",
  "map_handhelddrone",
  "T_map_boat_logistics",
  "T_map_boat_openturret",
  "map_truck_logistics",
  "map_jeep_logistics",
  "map_motorcycle",
  "map_jeep_artillery",
  "T_map_truck_artillery",
  "T_map_trackedapc_artillery",
  "T_map_trackedapc_logistics",
  "map_truck_transport",
  "map_jeep_transport",
]);

export const isGroundVehicle = (type: string) =>
  objectInfo(type).group === "vehicles" && !NON_SPEARHEAD_VEHICLES.has(type);
const BY_ID = new Map(OBJECTS.map((o) => [o.id, o]));

export const objectInfo = (id: string) => BY_ID.get(id)!;
export const objName = (o: Placed) => o.name ?? objectInfo(o.type).name;
export const sideInfo = (id: Side) => SIDES.find((s) => s.id === id)!;
export const iconUrl = (type: string, side: Side) =>
  `/markers/${side}/${objectInfo(type).group}/${type}.svg`;

export const MIXED_COLOR = "#e8e8e8";
export const SQUAD_COLORS = [
  "#ffd24a",
  "#3db04a",
  "#b06cf0",
  "#ff8a3d",
  "#2fd3c6",
  "#ff5fa2",
  "#a3e635",
  "#f5f5f5",
  "#8d6e63",
];
export const squadColor = (n: number, custom: Record<number, string>) =>
  custom[n] ?? SQUAD_COLORS[(n - 1) % SQUAD_COLORS.length];
export const groupColor = (members: Placed[]) =>
  members.every((m) => m.side === members[0].side) ? sideInfo(members[0].side).color : MIXED_COLOR;

type Grouped = { g?: number };

export function tidyGroups<T extends Grouped>(
  list: T[],
  other: Grouped[] = [],
  keep: Set<number> = new Set(),
) {
  const enemy = (o: Grouped) => (o as { side?: string }).side === "red";
  const n = new Map<number, number>();
  for (const o of [...list, ...other])
    if (o.g && enemy(o) === o.g < 0) n.set(o.g, (n.get(o.g) ?? 0) + 1);
  const lone = (o: T) =>
    !!o.g && (enemy(o) !== o.g < 0 || (!keep.has(o.g) && (n.get(o.g) ?? 0) < 2));
  return list.some(lone) ? list.map((o) => (lone(o) ? { ...o, g: undefined } : o)) : list;
}
