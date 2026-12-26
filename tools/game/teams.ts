import { field, type Json, type Raw, type Ref, type Thing } from "./raw.ts";

const MINUTE = 600000000;
const TICKETS = "/Game/Gameplay/Rulesets/KillDeathRulesetEnemyTable";
const TYPES: Record<string, string> = {
  "Infantry (Air Mobile)": "Air Assault",
  "Armored Recon (Wheeled)": "Armored Recon",
  "Mechanized (Wheeled Amphibious)": "Mechanized (Wheeled + Amphibious)",
  "Mechanized (Wheeled MGS)": "Mechanized (Wheeled + MGS)",
};
const MODES: Record<string, string> = { TerritoryControl: "TC" };

type Soft = { AssetPathName: string } | null;
type Entry = { Key: string; Value: { Faction: Soft; Types: { Key: string; Value: Soft }[] } };

const last = (soft: Soft | string | undefined) =>
  (typeof soft === "string" ? soft : soft?.AssetPathName)?.split(".").pop() ?? "";
const label = (t: Json | null | undefined) =>
  (t?.SourceString ?? t?.CultureInvariantString ?? "") as string;
const minutes = (t: Json | undefined) => Math.round(((t?.Ticks ?? 0) / MINUTE) * 100) / 100;

export class Teams {
  private raw: Raw;
  private enums = new Map<string, Map<string, string>>();
  private first = new Map<string, string>();
  private units = new Map<string, Json>();
  private seats = new Map<string, { driver: number; passenger: number }>();
  private tickets = new Map<string, number>();
  readonly problems = new Set<string>();

  constructor(raw: Raw) {
    this.raw = raw;
    for (const path of raw.paths) {
      if (!/\/(ESQ|SQE)[A-Za-z]+$/.test(path)) continue;
      const type = raw.pkg(path)[0];
      const names = type.Properties?.DisplayNameMap as Json[] | undefined;
      if (!names) continue;
      const id = path.split("/").pop()!;
      this.enums.set(id, new Map(names.map((n) => [n.Key as string, label(n.Value)])));
      const zero = Object.entries(type.Names ?? {}).find(([, v]) => v === 0);
      if (zero) this.first.set(id, zero[0]);
    }
    for (const row of Object.values(raw.pkg(TICKETS)[0].Rows ?? {}) as Json[])
      for (const tag of field(row, "VehicleTag") as string[])
        this.tickets.set(
          `${this.name(field(row, "VehicleType"))} ${this.name(tag)}`,
          field(row, "OwnerTicketLoss") as number,
        );
  }

  name(value: string | undefined, type = "") {
    const full = value ?? this.first.get(type) ?? "";
    const [kind, key] = full.split("::");
    return this.enums.get(kind)?.get(key) ?? full;
  }

  private row(data: { DataTable: Ref; RowName: string } | undefined) {
    return (this.raw.get(data?.DataTable)?.Rows?.[data!.RowName] ?? null) as Json | null;
  }

  private places(cls: string) {
    const known = this.seats.get(cls);
    if (known) return known;
    const body = this.raw.asset(cls)?.find((t) => t.Name.startsWith("Default__")) ?? null;
    if (!body) this.problems.add(`нет техники ${cls}`);
    const more = (this.raw.prop(body, "AdditionalSeatsConfig") ?? []) as Json[];
    const out = {
      driver: this.raw.prop(body, "DriverSeatConfig") ? 1 : 0,
      passenger: more.length,
    };
    this.seats.set(cls, out);
    return out;
  }

  private vehicle(slot: Thing) {
    const raw = this.raw;
    const setting = raw.get(slot.Properties?.Setting);
    if (!setting) {
      this.problems.add(`${slot.pkg}: пустая строка техники`);
      return null;
    }
    const row = this.row(raw.prop(setting, "Data"));
    const delay = raw.get(slot.Properties?.Delay);
    const count = raw.get(slot.Properties?.LimitedCount);
    const kind = this.name(raw.prop(setting, "VehicleType"), "ESQVehicle");
    const tags = ((raw.prop(setting, "VehicleTags") ?? []) as string[]).map((t) => this.name(t));
    const size = tags.find((t) => t.startsWith("Class_")) ?? "";
    const versions = (raw.prop(setting, "VehicleVersions") ?? []) as Json[];
    const cls = (field(versions[0], "Vehicle") as Soft)?.AssetPathName ?? "";
    const seats = this.places(cls);
    const tickets = this.tickets.get(`${kind} ${size}`);
    if (tickets === undefined) this.problems.add(`${setting.Name}: нет цены для ${kind} ${size}`);
    if (!row) this.problems.add(`${setting.Name}: нет имени`);
    return {
      type: label(field(row, "DisplayName")),
      rawType: last(cls),
      icon: last(field(row, "Icon") as Soft),
      count: (raw.prop(count, "BaseAvailability") ?? 0) as number,
      delay: minutes(raw.prop(delay, "InitialDelay")),
      respawnTime: minutes(raw.prop(delay, "Delay")),
      vehType: kind,
      vehTags: tags,
      ticketValue: tickets ?? 0,
      passengerSeats: seats.passenger,
      driverSeats: seats.driver,
    };
  }

  unit(soft: Soft) {
    const id = last(soft);
    const known = this.units.get(id);
    if (known) return known;
    const raw = this.raw;
    const setup = raw.asset(soft)?.find((t) => t.Type === "BP_SQFactionSetup_C") ?? null;
    if (!setup) {
      this.problems.add(`нет деки ${id}`);
      return null;
    }
    const row = this.row(raw.prop(setup, "Data"));
    const type = this.name(raw.prop(setup, "Type"), "ESQFactionSetupType");
    const list = (name: string) =>
      ((raw.prop(setup, name) ?? []) as Ref[]).map((r) => raw.get(r)).filter((t) => t !== null);
    const out = {
      unitObjectName: id,
      factionID: raw.prop(setup, "FactionId") as string,
      displayName: label(field(row, "DisplayName")),
      type: TYPES[type] ?? type,
      characteristics: ((raw.prop(setup, "Characteristics") ?? []) as Json[]).map((c) => c.RowName),
      vehicles: list("Vehicles")
        .map((v) => this.vehicle(v))
        .filter((v) => v !== null),
      commanderAssets: list("Actions").map((a) => {
        const setting = raw.get(a.Properties?.Setting);
        const info = this.row(raw.prop(setting, "Data"));
        return {
          delay: minutes(raw.prop(raw.get(a.Properties?.Delay), "InitialDelay")),
          displayName: label(field(info, "DisplayName")),
          rawName: setting?.Name ?? "",
        };
      }),
    };
    this.units.set(id, out);
    return out;
  }

  layer(path: string) {
    const raw = this.raw;
    const main = raw.pkg(path).find((t) => t.Type === "BP_SQLayer_C") ?? null;
    if (!main) throw new Error(`${path}: нет описания слоя`);
    const configs = ((raw.prop(main, "TeamConfigs") ?? []) as Ref[]).map((r) => raw.get(r));
    const own = (raw.prop(main, "FactionsList") ?? []) as Entry[];
    const split = raw.prop(main, "bSeparatedFactionsList") === true;
    const enemy = split ? ((raw.prop(main, "FactionsListTeamTwo") ?? []) as Entry[]) : own;
    const team = (t: Thing | null, i: number) => ({
      index: i + 1,
      defaultFaction: this.unit(raw.prop(t, "SpecificFactionSetup"))?.factionID ?? "",
      defaultFactionUnit: last(raw.prop(t, "SpecificFactionSetup")),
      tickets: raw.prop(t, "Tickets") as number,
    });
    const list = (entries: Entry[]) =>
      [...entries]
        .sort((a, b) => a.Key.localeCompare(b.Key))
        .map(({ Key, Value }) => ({
          factionID: Key,
          defaultUnit: last(Value.Faction),
          types: Value.Types.map((t) => ({ unitType: t.Key, unit: last(t.Value) })),
        }));
    const units = (entries: Entry[]) =>
      [...entries]
        .sort((a, b) => a.Key.localeCompare(b.Key))
        .flatMap(({ Value }) => [Value.Faction, ...Value.Types.map((t) => t.Value)])
        .map((s) => this.unit(s))
        .filter((u) => u !== null);
    const mode = raw.prop(main, "GameMode")?.RowName as string;
    return {
      gamemode: MODES[mode] ?? mode,
      teamConfigs: {
        team1: team(configs[0], 0),
        team2: team(configs[1], 1),
        factions: { team1Units: list(own), team2Units: list(enemy) },
      },
      units: { team1Units: units(own), team2Units: units(enemy) },
    };
  }
}
