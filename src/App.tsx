import { lang, setLang, tr } from "./i18n";
import { BUILD_TAG, PATCH, PATCH_NOTE } from "./build";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  type WheelEvent,
} from "react";
import NotFoundView from "./components/NotFoundView";
import StreamBox from "./components/StreamBox";
import ConfirmDialog from "./components/ConfirmDialog";
import SaveDialog from "./components/SaveDialog";
import GroupEditor from "./components/GroupEditor";
import Dropdown from "./components/Dropdown";
import Invites from "./components/Invites";
import { pathLen, turnPts, type Drawing, type Stroke } from "./drawings";
import { MOVES, type MoveClass } from "./speeds";
import GameMap from "./components/GameMap";
import LineSpeed from "./components/LineSpeed";
import Palette from "./components/Palette";
import KeysDialog, { type KeySection } from "./components/KeysDialog";
import { HintRows, Keys, plain } from "./components/Keys";
import { MOUSE, MOUSE_ALL, TAPS, TAPS_ALL } from "./hints";
import Layers, { LayersBody } from "./components/Layers";
import Drafts from "./components/Drafts";
import { readNotebook, migrateNotebooks, storeDraft } from "./drafts";
import More from "./components/More";
import OverlayOffer from "./components/OverlayOffer";
import Sidebar, { type Tab } from "./components/Sidebar";
import SimBar from "./components/SimBar";
import {
  CopyIcon,
  GearIcon,
  InfoIcon,
  LinkIcon,
  MenuIcon,
  OverlayIcon,
  RedoIcon,
  TrashIcon,
  UndoIcon,
} from "./components/Icons";
import Squads from "./components/Squads";
import Phases from "./components/Phases";
import Toolbar from "./components/Toolbar";
import type { Point } from "./map/coords";
import CurPoints from "./components/CurPoints";
import { PING_LIFE, type Ping } from "./components/Pings";
import { MAPS, mapsInfo, mapSpeed } from "./map/maps";
import type { Zones } from "./map/shapes";
import { fit } from "./map/border";
import { loadZones } from "./map/zones";
import { advance, click, randomized } from "./map/solver";
import borders from "./data/borders.json";
import { decodeShare, encodeShare, loadLocal, saveLocal, type Shared } from "./save";
import { login, type Me } from "./auth";
import Account from "./components/Account";
import Organizations from "./components/Organizations";
import Tactics from "./components/Tactics";
import { addShare, addTactic, editTactic, getShare } from "./tactics";
import {
  hexes,
  nums,
  okColor,
  okGun,
  okLine,
  okMark,
  okObj,
  okTeam,
  okZone,
  only,
  owners,
  teamsOf,
  texts,
} from "./valid";
import LiveBar from "./components/LiveBar";
import Cursors from "./components/Cursors";
import Strokes from "./components/Strokes";
const Credits = lazy(() => import("./components/Credits"));
const Winter = lazy(() => import("./components/Winter"));
const Guest = lazy(() => import("./components/Guest"));
const Doodles = lazy(() => import("./components/Doodles"));
const DoodleSign = lazy(() => import("./components/DoodleSign"));
themeFromLink();
const LicenseDialog = lazy(() => import("./components/LicenseDialog"));
const Report = lazy(() => import("./components/Report"));
const MyReports = lazy(() => import("./components/MyReports"));
const TicketAdmin = lazy(() => import("./components/TicketAdmin"));
const Stats = lazy(() => import("./components/Stats"));
const UkEditor = lazy(() => import("./components/UkEditor"));
const Tour = lazy(() => import("./components/Tour"));
import { readRoom, saveRoom, useLive, type Change, type Room } from "./live";
import type { Snap } from "../shared/doc.ts";
import {
  iconUrl,
  objectInfo,
  sideInfo,
  squadColor,
  tidyGroups,
  isGroundVehicle,
  type Placed,
  type Side,
} from "./objects";
import { TOOLS, type ToolId } from "./tools";
import { cmdChoices, type FireMode, type Zone } from "./cmd";
import CmdPicker from "./components/CmdPicker";
import CalcLayer from "./components/CalcLayer";
import ModeSwitch from "./components/ModeSwitch";
import Notebook, { CalcStrip } from "./components/Notebook";
import Profile from "./components/Profile";
import { graphGun, gunWeapon, legacy, profileFor, useCalc, type Gun, type Mark } from "./calc";
import { reach } from "./ballistics";
import { warmHeights } from "./heights";
import {
  THEMES,
  isPicked,
  seasonTheme,
  themeFromLink,
  themeIcon,
  themeName,
  type Theme,
} from "./themes";
import { useCrews } from "./crews";
import { PHONE, TOUCH, undoText } from "./touch";
import { trail, useTrail } from "./trail";
import { changed, desk as fetchDesk } from "./tickets";
import { addNotice, useNotices } from "./notices";
import Toast, { type ToastItem, type ToastKind } from "./components/Toast";
import UpdateBar from "./components/UpdateBar";

const BAD =
  /^(Не удалось|Не получилось|Ошибка|Слишком часто|Сайт недоступен|Отправка пока|Нет прав|Could not|Failed|Error|Too often|No rights)/i;
const GOOD =
  /(сохранен|скопирован|принято|загружен|удален|отправлено|спасибо|Готово|saved|copied|received|loaded|deleted|sent|thanks|Done)/i;
import { isBool, isText, oneOf, readPref, usePref, writePref } from "./prefs";

const isMoves = (v: unknown): v is MoveClass[] =>
  Array.isArray(v) && v.every((m) => MOVES.some((x) => x.id === m));
const isColor = (v: unknown): v is string | undefined => v === undefined || typeof v === "string";
const isShut = (v: unknown): v is { l: boolean; r: boolean } =>
  !!v &&
  typeof v === "object" &&
  isBool((v as { l: unknown }).l) &&
  isBool((v as { r: unknown }).r);
import { stop, setMapK } from "./sim";
import { savePng } from "./exportImage.ts";
import { Coord, cursorAt, setCursor } from "./cursor";
import { copyOf, regroup, shiftBeside, shiftTo, type Clip } from "./clip";
import { LabelsCtx } from "./labels";
import { okLoss, type Loss } from "./losses";
import { useHistory } from "./history";
import { FIRST, dropPhases, onMap, phaseName, planKey, type Phase } from "./phases";
import { NO_TEAMS, resolveLabels, type Team, type Teams } from "./units";
import { isFactionAllowedOnLayer, isUnitAllowedOnLayer } from "./layerFactions";
import { getSideRoleOnLayer, oneSided } from "./layerRole";
const EMPTY: Placed[] = [];
const LINK = { on: "связь есть", off: "связи нет", wait: "подключается" };
const LANGS = [
  ["ru", "RU", "Русский"],
  ["en", "EN", "English"],
  ["uk", "UA", "Українська"],
] as const;
const COPY_GAP = 30;
const NO_NAMES: Record<number, string> = {};
const NO_LINES: Drawing[] = [];
const upsert = <T extends { id: string }>(list: T[] | undefined, id: string, v: T | undefined) => {
  const l = list ?? [];
  const i = l.findIndex((x) => x.id === id);
  if (!v) return i < 0 ? l : l.filter((_, j) => j !== i);
  return i < 0 ? [...l, v] : l.map((x, j) => (j === i ? v : x));
};
const NO_ZONES: Zone[] = [];
const NO_GUNS: Gun[] = [];
const NO_MARKS: Mark[] = [];
const TIPS = TOUCH ? TAPS : MOUSE;
const TIPS_ALL = TOUCH ? TAPS_ALL : MOUSE_ALL;
const noKey = (s: string) => (TOUCH ? s.replace(/ \(G\)$/, "") : s);
const ROTATE_STEP = 15;
const ARMOR_RANK: Record<string, number> = {
  map_tank: 0,
  map_trackedheavyifv: 1,
  map_trackedifv: 1,
  map_ifv: 1,
  map_trackedapc: 2,
  map_apc: 2,
  T_map_trackedapc_msv: 2,
  T_map_trackedapc_artillery: 2,
  map_jeep_antitank: 3,
  map_jeep_artillery: 3,
  map_jeep: 3,
  map_jeep_transport: 3,
  map_antiair: 3,
  map_motorcycle: 3,
  map_truck_transport_armed: 4,
  map_truck_transport: 4,
  map_truck_antiair: 4,
  map_truck_logistics: 5,
  map_jeep_logistics: 5,
  T_map_trackedapc_logistics: 5,
  map_jeep_turret: 3,
  T_map_jeep_antiair: 3,
  T_map_truck_artillery: 4,
  T_map_apc_open_turret: 2,
  T_map_wheeledrecon: 1,
  map_trackedjeep: 2,
  T_map_trackedapc_noturret: 2,
  T_map_trackedrecon: 1,
  T_map_mgs: 1,
};
const UNIT_LEN: Record<string, number> = {
  map_tank: 9,
  map_trackedheavyifv: 7.5,
  map_trackedifv: 7,
  map_ifv: 7,
  map_trackedapc: 7,
  map_apc: 7,
  T_map_trackedapc_msv: 7,
  T_map_trackedapc_artillery: 7,
  T_map_trackedapc_logistics: 7,
  map_truck_transport_armed: 7,
  map_truck_transport: 7,
  map_truck_logistics: 7,
  map_truck_antiair: 7,
  map_jeep_antitank: 4.5,
  map_jeep_artillery: 4.5,
  map_jeep: 4.5,
  map_jeep_transport: 4.5,
  map_jeep_logistics: 4.5,
  map_antiair: 5,
  map_motorcycle: 2.5,
  map_jeep_turret: 4.5,
  T_map_jeep_antiair: 4.5,
  T_map_truck_artillery: 7,
  T_map_apc_open_turret: 7,
  T_map_wheeledrecon: 7,
  map_trackedjeep: 7,
  T_map_trackedapc_noturret: 7,
  T_map_trackedrecon: 7,
  T_map_mgs: 7,
};
const UNIT_WIDTH: Record<string, number> = {
  map_tank: 3.7,
  map_trackedheavyifv: 3.5,
  map_trackedifv: 3.2,
  map_ifv: 3,
  map_trackedapc: 3,
  map_apc: 2.8,
  T_map_trackedapc_msv: 3,
  T_map_trackedapc_artillery: 3,
  T_map_trackedapc_logistics: 3,
  map_truck_transport_armed: 2.6,
  map_truck_transport: 2.6,
  map_truck_logistics: 2.6,
  map_truck_antiair: 2.6,
  map_jeep_antitank: 2.2,
  map_jeep_artillery: 2.2,
  map_jeep: 2.2,
  map_jeep_transport: 2.2,
  map_jeep_logistics: 2.2,
  map_antiair: 2.8,
  map_motorcycle: 1,
  map_jeep_turret: 2.2,
  T_map_jeep_antiair: 2.2,
  T_map_truck_artillery: 2.6,
  T_map_apc_open_turret: 2.8,
  T_map_wheeledrecon: 3,
  map_trackedjeep: 3,
  T_map_trackedapc_noturret: 3,
  T_map_trackedrecon: 3.2,
  T_map_mgs: 3,
};
const unitWidth = (type: string) => UNIT_WIDTH[type] ?? 2.8;
const unitLen = (type: string) => UNIT_LEN[type] ?? (objectInfo(type).group === "infantry" ? 1 : 6);
const armorRank = (type: string) => ARMOR_RANK[type] ?? 6;
const MAP_OPTIONS = MAPS.map((m) => ({ value: m.id, label: m.name }));
const firstLayer = (id: string) => mapsInfo[id]?.layers[0]?.id ?? "";
const BORDERS = borders as unknown as Record<string, [number, number][]>;
const hasMap = (id?: string) => !!id && MAPS.some((m) => m.id === id);

export default function App({ me }: { me: Me | null }) {
  const [notFound, setNotFound] = useState(() => {
    const p = window.location.pathname;
    return p !== "/" && p !== "/index.html";
  });
  const goHome = () => {
    window.history.replaceState(null, "", "/");
    setNotFound(false);
  };
  const owner = me?.id ?? "guest";
  const [init] = useState(() => loadLocal(owner));
  const [draftsOpen, setDraftsOpen] = useState(false);
  const migrated = useRef(false);
  const [storageError, setStorageError] = useState(false);
  const storageFailed = useEffectEvent(() => setStorageError(true));
  const [mapId, setMapId] = useState(hasMap(init?.mapId) ? init!.mapId : MAPS[0].id);
  const [tool, setTool] = useState<ToolId>("pan");
  const [pings, setPings] = useState<Ping[]>([]);
  const [side, setSide] = usePref<Side>("side", "blue", oneOf("blue", "green", "red", "orange"));
  const [panelTab, setPanelTab] = usePref<Tab>(
    "tab",
    "teams",
    oneOf("teams", "objects", "tactics", "layers"),
  );
  const [rest, setRest] = useState<Tab>(() => (panelTab === "tactics" ? "teams" : panelTab));
  const pickTab = (t: Tab) => {
    setPanelTab(t);
    if (t !== "tactics") setRest(t);
  };
  const [mvs, setMvs] = usePref<MoveClass[]>("lineMoves", [], isMoves);
  const [selected, setSelected] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [placeName, setPlaceName] = useState<string | undefined>();
  const [armed, setArmed] = useState<number | null>(null);
  const [plans, setPlans] = useState<Record<string, Placed[]>>(init?.plans ?? {});
  const [lines, setLines] = useState<Record<string, Drawing[]>>(() => {
    const out: Record<string, Drawing[]> = {};
    for (const [k, v] of Object.entries(init?.lines ?? {}))
      out[k] = v.filter((d) => d.pts.length > 1 && pathLen(d.pts) >= (d.kind === "brush" ? 3 : 10));
    return out;
  });
  const [showGrid, setShowGrid] = usePref("grid", true, isBool);
  const [grid100, setGrid100] = usePref("grid100", true, isBool);
  const [grid33, setGrid33] = usePref("grid33", true, isBool);
  const [confirming, setConfirming] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [toDelete, setToDelete] = useState<string[] | null>(null);
  const [reporting, setReporting] = useState(false);
  const [mine, setMine] = useState(false);
  const [organizationManager, setOrganizationManager] = useState(() =>
    /^#organization=[\da-f-]{36}$/.test(location.hash),
  );
  const [desk, setDesk] = useState<{ id?: number } | null>(null);
  const [stats, setStats] = useState(false);
  const closeStats = useCallback(() => setStats(false), []);
  const [ukEditor, setUkEditor] = useState(false);
  const closeUk = useCallback(() => setUkEditor(false), []);
  const [waiting, setWaiting] = useState(0);
  const [layerId, setLayerId] = useState(
    init?.layerId ?? firstLayer(hasMap(init?.mapId) ? init!.mapId : MAPS[0].id),
  );
  const [picked, setPicked] = useState<number[]>(init?.picked ?? []);
  const [hexOwn, setHexOwn] = useState<Record<string, number>>(() => owners(init?.own));
  const [us, setUs] = useState<0 | 1>(init?.us ?? 0);
  const [teams, setTeams] = useState<Teams>(init?.teams ?? NO_TEAMS);
  const [losses, setLosses] = useState<Loss[]>(init?.losses ?? []);
  const [gnames, setGnames] = useState<Record<string, Record<number, string>>>(init?.gnames ?? {});
  const [cmdAbility, setCmdAbility] = usePref("ability", "arty", isText);
  const [fireMode, setFireMode] = usePref<FireMode>(
    "fireMode",
    "mortar",
    oneOf("mortar", "rocket", "sector"),
  );
  const [fireColor, setFireColor] = usePref<string | undefined>("fireColor", undefined, isColor);
  const [cmdSize, setCmdSize] = usePref<number>(
    "cmdSize",
    0,
    (v): v is number => typeof v === "number" && v >= 0 && v <= 1000,
  );
  const [fireSize, setFireSize] = usePref<number>(
    "fireSize",
    0,
    (v): v is number => typeof v === "number" && v >= 0 && v <= 2000,
  );
  const [fireAngle, setFireAngle] = usePref<number>(
    "fireAngle",
    20,
    (v): v is number => typeof v === "number" && v >= 5 && v <= 90,
  );
  const [brushColor, setBrushColor] = usePref("brushColor", "#1e9ce6", isText);
  const [brushWidth, setBrushWidth] = usePref<number>(
    "brushWidth",
    4,
    (v): v is number => typeof v === "number" && [2, 4, 7, 12].includes(v),
  );
  const [zones, setZones] = useState<Record<string, Zone[]>>(init?.zones ?? {});
  const [notebook] = useState(() => readNotebook(owner, init) ?? legacy());
  const [guns, setGuns] = useState<Record<string, Gun[]>>(notebook.guns);
  const [marks, setMarks] = useState<Record<string, Mark[]>>(notebook.marks);
  const [gcols, setGcols] = useState<Record<string, Record<number, string>>>(init?.gcols ?? {});
  const [phases, setPhases] = useState<Record<string, Phase[]>>(init?.phases ?? {});
  const [curPh, setCurPh] = useState<Record<string, string>>(init?.phase ?? {});
  const [toast, setToast] = useState<ToastItem | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const unread = useNotices().filter((n) => !n.read).length;
  const [showPts, setShowPts] = usePref("points", true, isBool);
  const [drawer, setDrawer] = useState<"l" | "r" | null>(null);
  const [popShut, setPopShut] = useState(false);
  const [shut, setShut] = usePref("panels", { l: false, r: false }, isShut);
  const [rail, setRail] = usePref("rail", false, isBool);
  const [keys, setKeys] = useState(false);
  const [offer, setOffer] = useState(false);
  const [seenOverlay, setSeenOverlay] = usePref("seenOverlay", false, isBool);
  const [connected, setConnected] = useState(false);
  const showOverlay = () => {
    setSeenOverlay(true);
    setOffer(true);
  };
  const [credits, setCredits] = useState(false);
  const [license, setLicense] = useState(false);
  const [tour, setTour] = useState(
    () => !me && !localStorage.getItem("sqp:tour") && !location.hash,
  );
  const endTour = useCallback(() => {
    localStorage.setItem("sqp:tour", "done");
    setTour(false);
  }, []);
  const [ownTheme, setTheme] = usePref<Theme | null>("theme", null, isPicked);
  const [season] = useState(seasonTheme);
  const theme = ownTheme ?? season;
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    const icon = document.querySelector<HTMLLinkElement>("link[rel=icon]");
    if (!icon) return;
    icon.href = themeIcon(theme);
    icon.type = icon.href.endsWith(".png") ? "image/png" : "image/svg+xml";
  }, [theme]);
  const [hints, setHints] = useState(() => {
    try {
      return localStorage.getItem("sqp:hints") !== "off";
    } catch {
      return true;
    }
  });
  const showHints = (v: boolean) => {
    setHints(v);
    try {
      localStorage.setItem("sqp:hints", v ? "on" : "off");
    } catch {
      return;
    }
  };
  useEffect(() => {
    document.body.classList.toggle("no-tips", !hints);
  }, [hints]);
  const hovered = useRef<string | null>(null);
  const map = MAPS.find((m) => m.id === mapId)!;
  const gunList = guns[mapId] ?? NO_GUNS;
  const markList = marks[mapId] ?? NO_MARKS;
  const calc = useCalc(
    map.id,
    map.width,
    map.height,
    tool === "calc",
    gunList,
    markList,
    (f) => setGuns((p) => ({ ...p, [mapId]: f(p[mapId] ?? NO_GUNS) })),
    (f) => setMarks((p) => ({ ...p, [mapId]: f(p[mapId] ?? NO_MARKS) })),
  );
  const mortar = tool === "calc";
  const mortarHere = gunList.length > 0 || markList.length > 0;
  useEffect(() => {
    if (!mortarHere) return;
    const warm = () => void warmHeights(map.id);
    if (document.readyState === "complete") warm();
    else addEventListener("load", warm, { once: true });
    return () => removeEventListener("load", warm);
  }, [mortarHere, map.id]);
  const [book, setBook] = useState(false);
  const [calcFocus, setCalcFocus] = useState<string | null>(null);
  const [calcHot, setCalcHot] = useState<string | null>(null);
  const [calcSel, setCalcSel] = useState<string | null>(null);
  const [profGun, setProfGun] = useState<string | null>(null);
  const shownGun = profGun && calcSel ? graphGun(calc, calcSel, profGun) : null;
  const closeProfile = useCallback(() => setProfGun(null), []);
  const openProfile = (mark: string, gun: string) => {
    setCalcSel(mark);
    setProfGun(gun);
  };
  const calcFocused = useCallback(() => setCalcFocus(null), []);
  const bookOpen = () => (matchMedia(PHONE).matches ? book : !shut.r);
  const openBook = (v: boolean) =>
    matchMedia(PHONE).matches ? setBook(v) : setShut((s) => ({ ...s, r: !v }));
  const pickMark = (id: string, fresh: boolean) => {
    if (matchMedia(PHONE).matches) return;
    const open = bookOpen();
    if (!fresh) openBook(true);
    if (!fresh || (open && !TOUCH)) setCalcFocus(id);
  };
  useEffect(() => {
    setMapK(mapSpeed(map.id));
  }, [map.id]);
  const phs = phases[mapId] ?? FIRST;
  const ph = phs.some((p) => p.id === curPh[mapId]) ? curPh[mapId] : phs[0].id;
  const pk = planKey(mapId, ph);
  const objects = plans[pk] ?? EMPTY;
  const draws = lines[pk] ?? NO_LINES;
  const zoneList = zones[mapId] ?? NO_ZONES;
  const [overlayId] = useState(() => crypto.randomUUID());
  useEffect(() => {
    const body = JSON.stringify({
      type: "state",
      overlayId,
      picked,
      side: us,
      mapId,
      layerId,
      objects,
      zones: zoneList,
      guns: gunList.map((gun) => {
        const w = gunWeapon(gun);
        return { ...gun, radius: reach(w), min: w.shell.min };
      }),
      marks: markList.map((mark) => {
        const row = calc.grid.get(mark.id) ?? [];
        const shot = calc.gun
          ? row.find((s) => s.g.id === calc.gun?.id)
          : (row.find((s) => s.v) ?? row[0]);
        if (!shot) return mark;
        const { bearing, dist } = shot.s;
        return { ...mark, c: shot.g.c, gun: shot.g.n, aim: shot.v, bearing, dist, valid: !!shot.v };
      }),
    });
    const controller = new AbortController();
    const send = () => {
      if (document.hidden || /^#(p|s)=/.test(location.hash)) return;
      fetch("http://127.0.0.1:17321/state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        signal: controller.signal,
      })
        .then((response) => {
          if (!controller.signal.aborted) setConnected(response.status === 204);
        })
        .catch(() => {
          if (!controller.signal.aborted) setConnected(false);
        });
    };
    const timer = window.setTimeout(send, 50);
    document.addEventListener("visibilitychange", send);
    window.addEventListener("focus", send);
    window.addEventListener("overlay-connected", send);
    return () => {
      clearTimeout(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", send);
      window.removeEventListener("focus", send);
      window.removeEventListener("overlay-connected", send);
    };
  }, [
    overlayId,
    picked,
    us,
    mapId,
    layerId,
    objects,
    zoneList,
    gunList,
    markList,
    calc.grid,
    calc.gun,
  ]);
  const cmdKeys = cmdChoices(teams);
  const cmdPick = cmdKeys.includes(cmdAbility) ? cmdAbility : (cmdKeys[0] ?? "");
  const ability = cmdPick.split(":").pop()!;
  const names = gnames[mapId] ?? NO_NAMES;
  const blank =
    !objects.length &&
    !draws.length &&
    !zoneList.length &&
    phs.length < 2 &&
    !gunList.length &&
    !markList.length;

  const [room, setRoom] = useState<Room | null>(() => (me ? readRoom() : null));
  useEffect(() => saveRoom(room), [room]);
  const [tac, setTac] = useState<{
    map: string;
    name: string;
    id?: string;
  } | null>(null);
  const [pend, setPend] = useState<{ to: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const saved = useRef<Record<string, string>>({});
  const mark = useRef<string | null>(null);
  const lostRef = useRef<(n: number, ids: string[]) => void>(() => undefined);
  const local = useMemo(
    () =>
      room && room.map === mapId
        ? {
            room: room.id,
            snap: {
              l: layerId,
              u: us,
              p: picked,
              t: teams,
              phases: phs,
              objs: Object.fromEntries(
                phs.map((f) => [f.id, plans[planKey(mapId, f.id)] ?? EMPTY]),
              ),
              lines: Object.fromEntries(
                phs.map((f) => [f.id, lines[planKey(mapId, f.id)] ?? NO_LINES]),
              ),
              gn: names as Record<string, string>,
              gc: gcols[mapId] ?? {},
              z: zoneList,
              hx: hexOwn,
              mg: gunList,
              mt: markList,
              ls: losses,
            } as Snap,
          }
        : null,
    [
      room,
      mapId,
      layerId,
      us,
      picked,
      hexOwn,
      teams,
      phs,
      plans,
      lines,
      names,
      gcols,
      zoneList,
      gunList,
      markList,
      losses,
    ],
  );
  const full = (s: Snap) => {
    const m = room!.map;
    setLayerId(s.l);
    setUs(s.u === 1 ? 1 : 0);
    setPicked(nums(s.p));
    setHexOwn(owners(s.hx));
    setTeams(teamsOf(s.t) ?? NO_TEAMS);
    setPhases((p) => ({ ...p, [m]: s.phases }));
    setPlans((p) => {
      const o = dropPhases(p, m);
      s.phases.forEach((f) => (o[planKey(m, f.id)] = only(s.objs[f.id], okObj)));
      return o;
    });
    setLines((p) => {
      const o = dropPhases(p, m);
      s.phases.forEach((f) => (o[planKey(m, f.id)] = only(s.lines[f.id], okLine)));
      return o;
    });
    setGnames((p) => ({ ...p, [m]: texts(s.gn) }));
    setGcols((p) => ({ ...p, [m]: hexes(s.gc) }));
    setZones((p) => ({ ...p, [m]: only(s.z, okZone) }));
    setGuns((p) => ({ ...p, [m]: only(s.mg, okGun) }));
    setMarks((p) => ({ ...p, [m]: only(s.mt, okMark) }));
    setLosses(only(s.ls, okLoss));
    setCurPh((p) => ({
      ...p,
      [m]: s.phases.some((f) => f.id === p[m]) ? p[m] : s.phases[0].id,
    }));
  };
  const patch = (all: Change[]) => {
    const m = room!.map;
    const ok: Record<string, (o: unknown) => boolean> = {
      objs: okObj,
      lines: okLine,
      z: okZone,
      gn: (v) => typeof v === "string",
      gc: okColor,
      hx: okTeam,
      mg: okGun,
      mt: okMark,
      ls: okLoss,
    };
    const cs = all.map((c) =>
      c.v !== undefined && ok[c.name] && !ok[c.name](c.v) ? { ...c, v: undefined } : c,
    );
    const by = (n: string) => cs.filter((c) => c.name === n);
    const items = <T extends { id: string }>(
      n: string,
      set: Dispatch<SetStateAction<Record<string, T[]>>>,
    ) => {
      const c = by(n);
      if (!c.length) return;
      set((p) => {
        const o = { ...p };
        for (const { key, v } of c) {
          const i = key.indexOf(":");
          const k = planKey(m, key.slice(0, i));
          o[k] = upsert(o[k], key.slice(i + 1), v as T | undefined);
        }
        return o;
      });
    };
    const rec = (
      n: string,
      set: Dispatch<SetStateAction<Record<string, Record<number, string>>>>,
    ) => {
      const c = by(n);
      if (!c.length) return;
      set((p) => {
        const g: Record<string, string> = { ...(p[m] ?? {}) };
        for (const { key, v } of c) {
          if (v === undefined) delete g[key];
          else g[key] = v as string;
        }
        return { ...p, [m]: g };
      });
    };
    items<Placed>("objs", setPlans);
    items<Drawing>("lines", setLines);
    rec("gn", setGnames);
    rec("gc", setGcols);
    const hx = by("hx");
    if (hx.length)
      setHexOwn((p) => {
        const o = { ...p };
        for (const { key, v } of hx) {
          if (v === undefined) delete o[key];
          else o[key] = v as number;
        }
        return o;
      });
    for (const { key, v } of by("meta")) {
      if (key === "l") setLayerId(v as string);
      if (key === "u") setUs(v === 1 ? 1 : 0);
      if (key === "p") setPicked(nums(v));
      if (key === "t") setTeams(teamsOf(v) ?? NO_TEAMS);
    }
    const byId = <T extends { id: string }>(
      n: string,
      set: Dispatch<SetStateAction<Record<string, T[]>>>,
    ) => {
      const c = by(n);
      if (c.length)
        set((p) => ({
          ...p,
          [m]: c.reduce((l, { key, v }) => upsert(l, key, v as T | undefined), p[m] ?? []),
        }));
    };
    byId<Zone>("z", setZones);
    byId<Gun>("mg", setGuns);
    byId<Mark>("mt", setMarks);
    const ls = by("ls");
    if (ls.length)
      setLosses((p) => ls.reduce((l, { key, v }) => upsert(l, key, v as Loss | undefined), p));
    const f = by("phases");
    if (f.length)
      setPhases((p) => {
        let list = (p[m] ?? FIRST).map((x, i) => ({ ...x, o: i }));
        for (const { key, v } of f) {
          list = list.filter((x) => x.id !== key);
          const e = v as { n: string; o: number } | undefined;
          if (e) list.push({ id: key, name: e.n, o: e.o });
        }
        list.sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1));
        return {
          ...p,
          [m]: list.length ? list.map(({ id, name }) => ({ id, name })) : FIRST,
        };
      });
  };
  const live = useLive({
    me,
    room,
    local,
    full,
    patch,
    fail: () => {
      setRoom(null);
      flash(tr("Нет доступа к онлайн-редактированию этой тактики"));
    },
    lost: (n, ids) => lostRef.current(n, ids),
    closed: (why) => {
      setRoom(null);
      if (why === "quota") {
        flash(tr("Недостаточно места. Последние правки не сохранены на сервере"));
        return;
      }
      flash(
        why === "deleted"
          ? tr("Тактику удалили, онлайн закрыт")
          : why === "hidden"
            ? tr("Автор скрыл тактику, онлайн закрыт")
            : tr("Тебя убрали из редакторов, онлайн закрыт"),
      );
    },
  });
  const { claim } = live;
  const crews = useCrews(room ? live.aw : null, calc.claim, me);
  const selIds = useMemo(
    () => new Set(sel.filter((id) => objects.some((o) => o.id === id))),
    [sel, objects],
  );
  const selLn = useMemo(
    () => new Set(sel.filter((id) => draws.some((d) => d.id === id))),
    [sel, draws],
  );
  const selAll = useMemo(() => new Set([...selIds, ...selLn]), [selIds, selLn]);
  const selGroup = useMemo(() => {
    const g = [...objects, ...draws].find((o) => selAll.has(o.id))?.g;
    if (!g) return null;
    const n = objects.filter((o) => o.g === g).length + draws.filter((d) => d.g === g).length;
    return n === selAll.size ? g : null;
  }, [objects, draws, selAll]);
  const squad = selGroup && selGroup > 0 ? selGroup : armed;
  const toolName =
    tool === "place" && selected
      ? `ставит «${placeName ?? objectInfo(selected).name}»`
      : (TOOLS.find((t) => t.id === tool)?.name ?? tool);
  const phaseAt = `${phs.findIndex((p) => p.id === ph) + 1}/${phs.length}`;
  useTrail({
    карта: `${map.name} · ${layerId}`,
    инструмент: toolName,
    фаза: phaseAt,
    значков: objects.length,
    линий: draws.length,
    зон: zoneList.length,
    фракции: `${teams.blue.faction || "нет"} против ${teams.red.faction || "нет"}`,
    онлайн: room ? `${room.view ? "смотрит" : "правит"} «${room.name}»` : "нет",
    связь: room ? LINK[live.status] : "нет",
  });
  const namesRef = useRef(names);
  namesRef.current = names;
  const keep = () => new Set(Object.keys(namesRef.current).map(Number));
  const objsRef = useRef(objects);
  const drawsRef = useRef(draws);
  const selRef = useRef(selAll);
  const toolRef = useRef(tool);
  toolRef.current = tool;
  objsRef.current = objects;
  drawsRef.current = draws;
  selRef.current = selAll;
  const data = mapsInfo[mapId];
  const [caps, setCaps] = useState<{ map: string; z: Zones }>({
    map: "",
    z: {},
  });
  useEffect(() => {
    loadZones(mapId).then((z) => setCaps({ map: mapId, z }));
  }, [mapId]);
  const layers = data?.layers ?? [];
  const layer = layers.find((l) => l.id === layerId);
  const border = BORDERS[layerId] ?? BORDERS[mapId];
  const edge = useMemo<[number, number][]>(() => {
    const { width: w, height: h } = MAPS.find((m) => m.id === mapId)!;
    return border
      ? fit(border, w, h)
      : [
          [0, 0],
          [w, 0],
          [w, h],
          [0, h],
        ];
  }, [border, mapId]);
  const receivePoints = useEffectEvent((event: MessageEvent) => {
    if (!layer || !randomized(layer) || room?.view) return;
    let data;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!data) return;
    if (data.mapId !== mapId || data.layerId !== layerId || !Array.isArray(data.picked)) return;
    if (data.side !== 0 && data.side !== 1) return;
    if (data.side !== us) setTeams((prev) => ({ blue: prev.red, red: prev.blue }));
    setUs(data.side);
    setPicked(nums(data.picked));
  });
  useEffect(() => {
    let stream: EventSource | undefined;
    let retry: number | undefined;
    const resume = () => window.dispatchEvent(new Event("overlay-connected"));
    const close = () => {
      clearTimeout(retry);
      stream?.close();
      stream = undefined;
    };
    const connect = () => {
      if (stream) return;
      clearTimeout(retry);
      try {
        stream = new EventSource("http://127.0.0.1:17321/points/" + overlayId);
      } catch {
        setConnected(false);
        return;
      }
      stream.onopen = resume;
      stream.addEventListener("resume", resume);
      stream.addEventListener("standby", () => setConnected(false));
      stream.onmessage = (event) => receivePoints(event);
      stream.onerror = () => {
        close();
        setConnected(false);
        retry = window.setTimeout(connect, 10000);
      };
    };
    connect();
    window.addEventListener("pagehide", close);
    window.addEventListener("pageshow", connect);
    window.addEventListener("focus", connect);
    return () => {
      close();
      window.removeEventListener("pagehide", close);
      window.removeEventListener("pageshow", connect);
      window.removeEventListener("focus", connect);
    };
  }, [overlayId]);
  const invasion = oneSided(layer?.mode);
  const deckTeams = useMemo(() => {
    const t = (s: Team) => ({ ...s, def: invasion && s.def, layer: layerId });
    return { blue: t(teams.blue), red: t(teams.red) };
  }, [teams, invasion, layerId]);
  const fitTeamsToLayer = useCallback((nextLayer: string, prevTeams: Teams, us: 0 | 1): Teams => {
    const fixSide = (t: Team, side: Side): Team => {
      if (!t.faction) return { ...t, faction: "", type: "", def: false };
      if (!isFactionAllowedOnLayer(nextLayer, side, t.faction, us)) {
        return { ...t, faction: "", type: "", def: false };
      }
      if (t.type && !isUnitAllowedOnLayer(nextLayer, side, t.faction, t.type, undefined, us)) {
        return { ...t, faction: "", type: "", def: false };
      }
      return t;
    };
    return {
      blue: fixSide(prevTeams.blue, "blue"),
      red: fixSide(prevTeams.red, "red"),
    };
  }, []);
  const labels = useMemo(() => resolveLabels(objects, deckTeams, us), [objects, deckTeams, us]);
  useEffect(() => {
    if (!layerId) return;
    setTeams((prev) => {
      const sanitize = (t: Team, s: Side): Team => {
        const nextDef = getSideRoleOnLayer(layerId, s, us) === "defense";
        if (!t.faction) {
          return t.type || t.def !== nextDef ? { faction: "", type: "", def: nextDef } : t;
        }
        if (!isFactionAllowedOnLayer(layerId, s, t.faction, us)) {
          return { faction: "", type: "", def: nextDef };
        }
        if (t.type && !isUnitAllowedOnLayer(layerId, s, t.faction, t.type, undefined, us)) {
          return { faction: "", type: "", def: nextDef };
        }
        return t.def === nextDef ? t : { ...t, def: nextDef };
      };
      const nextBlue = sanitize(prev.blue, "blue");
      const nextRed = sanitize(prev.red, "red");
      if (nextBlue === prev.blue && nextRed === prev.red) return prev;
      return { ...prev, blue: nextBlue, red: nextRed };
    });
  }, [layerId, us]);
  const layerOpts = layers.map((l) => ({
    value: l.id,
    label: l.id.replace(/^[^_]+_/, "").replace(/_/g, " "),
  }));

  const flash = useCallback((text: ReactNode, want?: ToastKind, ms?: number) => {
    const s = typeof text === "string" ? text : "";
    const kind = want ?? (BAD.test(s) ? "err" : GOOD.test(s) ? "ok" : "info");
    setToast({
      key: Date.now(),
      body: text,
      kind,
      ms: ms ?? Math.min(9000, Math.max(4000, 2500 + (s.length || 60) * 45)),
    });
  }, []);

  useEffect(() => {
    const names = {
      open: tr("Открыто"),
      work: tr("В работе"),
      done: tr("Готово"),
      nobug: tr("Не баг"),
    };
    const check = () =>
      changed().then(
        (list) => {
          const texts = list.map(
            (t) =>
              `${tr("Обращение #{id}: {status}", { id: t.id, status: names[t.status] })}${t.reply ? ` · ${t.reply}` : ""}`,
          );
          list.forEach((t, i) => addNotice({ text: texts[i], ticket: t.id }));
          if (texts[0]) flash(texts[0], "ok", 9000);
        },
        () => undefined,
      );
    check();
    const id = window.setInterval(check, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [flash]);

  const staff = !!me?.staff;
  const checkDesk = useCallback(
    (quiet?: boolean) => {
      if (!staff) return;
      const levels = {
        low: tr("Мелочь"),
        mid: tr("Мешает"),
        high: tr("Не работает"),
      };
      fetchDesk().then(
        ({ open, fresh }) => {
          setWaiting(open);
          const texts = fresh.map((t) => {
            const body = t.body.replace(/\s+/g, " ").trim();
            return `${tr("Новое обращение #{id} · {level}", { id: t.id, level: levels[t.level] ?? t.level })}: ${body.length > 90 ? `${body.slice(0, 90)}…` : body}`;
          });
          fresh.forEach((t, i) => addNotice({ text: texts[i], ticket: t.id, desk: true }));
          if (texts.length && !quiet)
            flash(
              texts.length === 1 ? texts[0] : tr("Новых обращений: {n}", { n: texts.length }),
              "info",
              9000,
            );
        },
        () => undefined,
      );
    },
    [staff, flash],
  );

  useEffect(() => {
    if (!staff) return;
    checkDesk();
    const id = window.setInterval(checkDesk, 60 * 1000);
    const back = () => {
      if (document.visibilityState === "visible") checkDesk();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", back);
    };
  }, [staff, checkDesk]);

  useEffect(() => {
    stop();
    setArmed(null);
  }, [mapId]);

  useEffect(() => {
    stop();
    setSel([]);
  }, [pk]);

  const hist = useHistory({ plans, lines, gnames, gcols, zones, phases, guns, marks }, (s) => {
    setZones(s.zones);
    setGuns(s.guns);
    setMarks(s.marks);
    setPhases(s.phases);
    setGcols(s.gcols);
    setPlans(s.plans);
    setLines(s.lines);
    setGnames(s.gnames);
    setArmed((q) => (q && q in (s.gnames[mapId] ?? {}) ? q : null));
  });
  const inRoom = !!room;
  const { undo: liveUndo, redo: liveRedo } = live;
  const undo = useCallback(() => {
    if (!(inRoom ? liveUndo() : hist.undo())) flash(tr("Нечего отменять"));
  }, [hist, flash, inRoom, liveUndo]);
  const redo = useCallback(() => {
    if (!(inRoom ? liveRedo() : hist.redo())) flash(tr("Нечего повторять"));
  }, [hist, flash, inRoom, liveRedo]);

  useEffect(() => {
    try {
      if (me && !migrated.current) {
        migrateNotebooks(owner, init);
        migrated.current = true;
      }
    } catch {
      storageFailed();
      return;
    }
    const ok = saveLocal(
      {
        mapId,
        layerId,
        us,
        picked,
        own: hexOwn,
        plans,
        lines,
        teams,
        gnames,
        gcols,
        zones,
        guns,
        marks,
        losses,
        phases,
        phase: curPh,
      },
      owner,
    );
    if (!ok) storageFailed();
  }, [
    me,
    owner,
    init,
    mapId,
    layerId,
    us,
    picked,
    hexOwn,
    plans,
    lines,
    teams,
    gnames,
    gcols,
    zones,
    guns,
    marks,
    losses,
    phases,
    curPh,
  ]);

  const apply = useCallback((s: Shared) => {
    if (!s || !hasMap(s.m)) return false;
    setRoom(null);
    setMapId(s.m);
    setLayerId(mapsInfo[s.m]?.layers.some((l) => l.id === s.l) ? s.l : firstLayer(s.m));
    setUs(s.u === 1 ? 1 : 0);
    setPicked(nums(s.p));
    setHexOwn(owners(s.hx));
    const fs = (Array.isArray(s.f) && s.f.length ? s.f : [{ n: "", o: s.o, d: s.d }]).map((f) => ({
      n: typeof f?.n === "string" ? f.n : "",
      o: only(f?.o, okObj),
      d: only(f?.d, okLine),
    }));
    const list = fs.map((f, i) => ({
      id: i ? crypto.randomUUID().slice(0, 8) : "0",
      name: f.n,
    }));
    setPlans((p) => {
      const o = dropPhases(p, s.m);
      fs.forEach((f, i) => (o[planKey(s.m, list[i].id)] = f.o));
      return o;
    });
    setLines((p) => {
      const o = dropPhases(p, s.m);
      fs.forEach((f, i) => (o[planKey(s.m, list[i].id)] = f.d));
      return o;
    });
    setPhases((p) => ({ ...p, [s.m]: list }));
    setCurPh((p) => ({ ...p, [s.m]: "0" }));
    const sides = teamsOf(s.t);
    if (sides) setTeams(sides);
    setGnames((p) => ({ ...p, [s.m]: texts(s.gn) }));
    setGcols((p) => ({ ...p, [s.m]: hexes(s.gc) }));
    setZones((p) => ({ ...p, [s.m]: only(s.z, okZone) }));
    setGuns((p) => ({ ...p, [s.m]: only(s.mg, okGun) }));
    setMarks((p) => ({ ...p, [s.m]: only(s.mt, okMark) }));
    return true;
  }, []);

  useEffect(() => {
    const long = window.location.hash.match(/^#p=(.+)$/);
    const short = window.location.hash.match(/^#s=([\w-]+)$/);
    if (!long && !short) return;
    const load: Promise<Shared | "gone" | null> = long
      ? decodeShare(long[1])
      : getShare(short![1]).then(
          (r) => r.plan,
          (e: Error) => (e.message === "404" ? "gone" : null),
        );
    load.then((s) => {
      history.replaceState(null, "", window.location.pathname + window.location.search);
      window.setTimeout(() => window.dispatchEvent(new Event("overlay-connected")), 100);
      if (s === "gone") flash(tr("Ссылка устарела"));
      else flash(s && apply(s) ? tr("План загружен из ссылки") : tr("Ссылка повреждена"));
    });
  }, [flash, apply]);

  const stage = useRef<HTMLDivElement>(null);
  const clanMark = useRef<HTMLDivElement>(null);
  const png = async () => {
    if (!stage.current) return;
    try {
      const title = room?.map === mapId ? room.name : tac?.map === mapId ? tac.name : null;
      const n = phs.length > 1 ? ` ${phaseName(phs, ph)}` : "";
      await savePng(
        stage.current,
        title ? `${map.name} - ${title}${n && ` -${n}`}` : `${map.name} ${layerId}${n}`.trim(),
        map.width,
        map.height,
      );
      flash(tr("Картинка сохранена"));
    } catch {
      flash(tr("Не удалось сохранить картинку"));
    }
  };

  const snapshot = useCallback(
    (): Shared => ({
      v: 1,
      m: mapId,
      l: layerId,
      u: us,
      p: picked,
      o: plans[mapId] ?? EMPTY,
      d: lines[mapId] ?? NO_LINES,
      f:
        phs.length > 1
          ? phs.map((f) => ({
              n: f.name,
              o: plans[planKey(mapId, f.id)] ?? EMPTY,
              d: lines[planKey(mapId, f.id)] ?? NO_LINES,
            }))
          : undefined,
      t: teams,
      gn: names,
      gc: gcols[mapId],
      z: zoneList,
      hx: Object.keys(hexOwn).length ? hexOwn : undefined,
      mg: gunList.length ? gunList : undefined,
      mt: markList.length ? markList : undefined,
    }),
    [
      mapId,
      layerId,
      us,
      picked,
      plans,
      lines,
      phs,
      teams,
      names,
      gcols,
      zoneList,
      hexOwn,
      gunList,
      markList,
    ],
  );

  const previousDraft = useRef<{ map: string; value: string } | null>(null);
  useEffect(() => {
    if (!me) return;
    const plan = snapshot();
    const value = JSON.stringify(plan);
    const prev = previousDraft.current;
    previousDraft.current = { map: mapId, value };
    if (room || !prev || prev.map !== mapId || prev.value === value) return;
    if (blank && !picked.length && !Object.keys(hexOwn).length) return;
    if (!storeDraft(owner, plan)) storageFailed();
  }, [snapshot, mapId, room, blank, picked, hexOwn, owner, me]);

  const planSig = (s: Shared) =>
    JSON.stringify([
      s.f ? s.f.map((f) => [f.n, f.o, f.d]) : [["", s.o, s.d]],
      s.z ?? [],
      s.t ?? null,
      s.gn ?? {},
      s.gc ?? {},
      s.mg ?? [],
      s.mt ?? [],
    ]);
  useEffect(() => {
    if (mark.current !== mapId) return;
    saved.current[mapId] = planSig(snapshot());
    mark.current = null;
  });
  const unsaved = () => !blank && saved.current[mapId] !== planSig(snapshot());
  const goMap = (id: string) => {
    if (id === mapId) return;
    if (!room && me && unsaved()) setPend({ to: id });
    else chMap(id);
  };
  const fresh = () => {
    clear();
    flash(tr("Чистая карта: нарисуй план, впиши название и нажми Сохранить"));
  };
  const newTactic = () => {
    if (room) setRoom(null);
    else if (unsaved()) {
      setPend({ to: null });
      return;
    }
    fresh();
  };
  const own = tac?.map === mapId && tac.id ? tac : null;
  const saveGo = async (name: string) => {
    if (!pend) return;
    setSaving(true);
    try {
      if (own) await editTactic(own.id!, { plan: snapshot() });
      else
        setTac({
          map: mapId,
          name,
          id: (await addTactic(name, snapshot(), "private")).id,
        });
      saved.current[mapId] = planSig(snapshot());
      flash(tr("Тактика сохранена"));
      if (pend.to) chMap(pend.to);
      else clear();
      setPend(null);
    } catch {
      flash(tr("Не получилось сохранить, попробуй ещё раз"));
    } finally {
      setSaving(false);
    }
  };
  const dropGo = () => {
    if (!pend) return;
    if (pend.to) {
      clear();
      chMap(pend.to);
    } else fresh();
    setPend(null);
  };

  const share = async () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const plan = snapshot();
    const short = me
      ? await addShare(plan).then(
          (r) => r.id,
          () => null,
        )
      : null;
    const url = short ? `${base}#s=${short}` : `${base}#p=${await encodeShare(plan)}`;
    try {
      await navigator.clipboard.writeText(url);
      flash(tr("Ссылка скопирована"));
    } catch {
      window.prompt(tr("Скопируй ссылку:"), url);
    }
  };

  const chMap = (id: string) => {
    setRoom(null);
    setMapId(id);
    setLayerId(firstLayer(id));
    setTeams((prev) => fitTeamsToLayer(firstLayer(id), prev, 0));
    setPicked([]);
    setHexOwn({});
    setUs(0);
    setSel([]);
  };
  const chLayer = (id: string) => {
    setLayerId(id);
    setPicked([]);
    setHexOwn({});
    setTeams((prev) => fitTeamsToLayer(id, prev, us));
  };
  const resetPts = () => {
    setPicked([]);
    setHexOwn({});
    setUs(0);
  };
  const toggle = useCallback(
    (i: number) => {
      if (layer) setPicked((prev) => click(layer, prev, us, i));
    },
    [layer, us],
  );
  const pickMain = useCallback(
    (i: 0 | 1) => {
      if (i !== us) {
        setTeams((prev) => ({ blue: prev.red, red: prev.blue }));
      }
      if (!layer || !randomized(layer)) return setUs(i);
      setUs(i);
      setPicked(advance(layer, [], i));
    },
    [layer, us],
  );
  const flipHex = useCallback(
    (n: number) => {
      const cell = layer?.hex?.cells.find((c) => c[3] === n);
      if (!cell) return;
      const mine = us + 1;
      const theirs = 2 - us;
      setHexOwn((p) => {
        const cur = p[n] ?? cell[2];
        const next = cur === mine ? theirs : cur === theirs ? 0 : mine;
        const o = { ...p };
        if (next === cell[2]) delete o[n];
        else o[n] = next;
        return o;
      });
    },
    [layer, us],
  );
  const hexCount = useMemo(() => {
    if (!layer?.hex) return undefined;
    const c = [0, 0, 0];
    for (const cell of layer.hex.cells) c[hexOwn[cell[3]] ?? cell[2]]++;
    return { ours: c[us + 1], theirs: c[2 - us], none: c[0] };
  }, [layer, hexOwn, us]);
  const ptsLayer = useMemo(
    () =>
      showPts && data && layer ? (
        <CurPoints
          key={`${us}-${deckTeams.blue.faction}-${deckTeams.red.faction}`}
          points={data.points}
          layer={layer}
          picked={picked}
          us={us}
          own={hexOwn}
          onHex={tool === "pan" ? flipHex : undefined}
          onToggle={toggle}
          onUs={pickMain}
          zones={caps.map === mapId ? caps.z : undefined}
          edge={edge}
          teams={deckTeams}
        />
      ) : null,
    [
      showPts,
      data,
      layer,
      picked,
      us,
      hexOwn,
      tool,
      flipHex,
      toggle,
      pickMain,
      caps,
      edge,
      mapId,
      deckTeams,
    ],
  );

  const edit = useCallback(
    (fn: (list: Placed[]) => Placed[]) =>
      setPlans((p) => ({
        ...p,
        [pk]: tidyGroups(fn(p[pk] ?? EMPTY), drawsRef.current, keep()),
      })),
    [pk],
  );
  const editLines = useCallback(
    (fn: (list: Drawing[]) => Drawing[]) =>
      setLines((p) => ({
        ...p,
        [pk]: tidyGroups(fn(p[pk] ?? NO_LINES), objsRef.current, keep()),
      })),
    [pk],
  );
  const forget = useCallback(
    (gs: number[]) => {
      const elsewhere = new Set<number>();
      for (const rec of [plans, lines] as Record<string, { g?: number }[]>[])
        for (const [k, list] of Object.entries(rec))
          if (k !== pk && onMap(k, mapId)) for (const o of list) if (o.g) elsewhere.add(o.g);
      const gone = gs.filter((g) => !elsewhere.has(g));
      if (!gone.length) return;
      const cut = (p: Record<string, Record<number, string>>) => {
        const c = { ...(p[mapId] ?? {}) };
        for (const g of gone) delete c[g];
        return { ...p, [mapId]: c };
      };
      setGnames(cut);
      setGcols(cut);
    },
    [mapId, pk, plans, lines],
  );
  const setBoth = useCallback(
    (objs: Placed[], lns: Drawing[], also?: number) => {
      const k = keep();
      if (also) k.add(also);
      const now = new Set([...objs, ...lns].map((o) => o.g));
      const was = new Set([...objsRef.current, ...drawsRef.current].map((o) => o.g ?? 0));
      forget([...was].filter((g) => g > 0 && !now.has(g) && g !== squad));
      setPlans((p) => ({ ...p, [pk]: tidyGroups(objs, lns, k) }));
      setLines((p) => ({ ...p, [pk]: tidyGroups(lns, objs, k) }));
    },
    [pk, squad, forget],
  );
  const add = useCallback(
    (type: string, p: Point) => {
      const id = crypto.randomUUID();
      const o: Placed = { id, type, side, angle: 0, ...p };
      if (placeName) o.name = placeName;
      const g = side !== "red" && objectInfo(type).group !== "deployables" ? squad : null;
      if (g) o.g = g;
      edit((list) => [...list, o]);
      if (!g) return;
      setSel((s) => (armed ? [id] : [...s, id]));
      setArmed(null);
    },
    [side, placeName, squad, armed, edit],
  );
  const showPing = useCallback((p: Point, color: string) => {
    const id = crypto.randomUUID();
    setPings((l) => [...l, { id, color, x: p.x, y: p.y }]);
    setTimeout(() => setPings((l) => l.filter((x) => x.id !== id)), PING_LIFE);
  }, []);
  const ping = useCallback(
    (p: Point) => {
      const color = sideInfo(side).color;
      showPing(p, color);
      live.aw?.setLocalStateField("ping", {
        x: p.x,
        y: p.y,
        color,
        ph,
        t: Date.now(),
      });
    },
    [side, showPing, live.aw, ph],
  );
  const strokeAt = useRef(0);
  const strokeOn = useRef(false);
  const strokeLater = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sendStroke = useCallback(
    (s: Stroke | null) => {
      const aw = live.aw;
      if (!aw) return;
      clearTimeout(strokeLater.current);
      if (!s) {
        if (strokeOn.current) aw.setLocalStateField("stroke", null);
        strokeOn.current = false;
        return;
      }
      const send = () => {
        strokeAt.current = Date.now();
        strokeOn.current = true;
        const pts = s.pts.map((p) => ({
          x: Math.round(p.x * 10) / 10,
          y: Math.round(p.y * 10) / 10,
        }));
        aw.setLocalStateField("stroke", { ...s, pts, ph });
      };
      const wait = strokeAt.current + 60 - Date.now();
      if (wait <= 0) send();
      else strokeLater.current = setTimeout(send, wait);
    },
    [live.aw, ph],
  );
  const place = useCallback(
    (p: Point) => {
      if (tool === "place" && selected) {
        add(selected, p);
        setRecent((r) => [selected, ...r.filter((x) => x !== selected)].slice(0, 6));
      } else if (tool === "mark") ping(p);
      else if (tool === "pan") {
        setSel([]);
        setArmed(null);
      }
    },
    [tool, selected, add, ping],
  );
  const update = useCallback(
    (id: string, fn: (o: Placed) => Partial<Placed>) =>
      edit((list) => list.map((o) => (o.id === id ? { ...o, ...fn(o) } : o))),
    [edit],
  );
  const move = useCallback(
    (id: string, p: Point) =>
      update(id, () => ({
        x: Math.min(Math.max(p.x, 0), map.width - 1),
        y: Math.min(Math.max(p.y, 0), map.height - 1),
      })),
    [update, map.width, map.height],
  );
  const shift = useCallback(
    (ids: Set<string>, dx: number, dy: number) => {
      const cx = (x: number) => Math.min(Math.max(x, 0), map.width - 1);
      const cy = (y: number) => Math.min(Math.max(y, 0), map.height - 1);
      edit((list) =>
        list.map((o) => (ids.has(o.id) ? { ...o, x: cx(o.x + dx), y: cy(o.y + dy) } : o)),
      );
      editLines((list) =>
        list.map((d) =>
          ids.has(d.id)
            ? {
                ...d,
                pts: d.pts.map((p) => ({ x: cx(p.x + dx), y: cy(p.y + dy) })),
              }
            : d,
        ),
      );
    },
    [edit, editLines, map.width, map.height],
  );
  const linesFor = useCallback((ids: string[]) => {
    const gs = new Set(objsRef.current.filter((o) => ids.includes(o.id)).map((o) => o.g));
    const all = ids.every((id) => selRef.current.has(id));
    return drawsRef.current
      .filter((d) => (d.g && gs.has(d.g)) || (all && selRef.current.has(d.id)))
      .map((d) => d.id);
  }, []);
  const lineSet = useCallback((id: string) => {
    const sel = selRef.current;
    const g = drawsRef.current.find((d) => d.id === id)?.g;
    const items = [...objsRef.current, ...drawsRef.current];
    return sel.has(id) && sel.size > 1
      ? sel
      : g
        ? new Set(items.filter((o) => o.g === g).map((o) => o.id))
        : new Set([id]);
  }, []);
  const moveGroup = useCallback(
    (ids: string[], dx: number, dy: number) => shift(new Set([...ids, ...linesFor(ids)]), dx, dy),
    [shift, linesFor],
  );
  const moveLine = useCallback(
    (id: string, dx: number, dy: number) => shift(lineSet(id), dx, dy),
    [shift, lineSet],
  );
  const dragIds = useCallback(
    (id: string) => {
      if (drawsRef.current.some((d) => d.id === id)) return [...lineSet(id)];
      const sel = objsRef.current.filter((o) => selRef.current.has(o.id)).map((o) => o.id);
      return selRef.current.has(id) && selRef.current.size > 1 ? [...sel, ...linesFor(sel)] : [id];
    },
    [linesFor, lineSet],
  );
  const select = useCallback((ids: string[], add: boolean) => {
    setArmed(null);
    const cur = selRef.current;
    if (!add && ids.length === 1 && cur.has(ids[0]) && cur.size > 1) {
      setSel([ids[0]]);
      return;
    }
    if (add && ids.length === 1) {
      const id = ids[0];
      setSel((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
      return;
    }
    const items = [...objsRef.current, ...drawsRef.current];
    const gs = new Set(items.filter((o) => ids.includes(o.id)).map((o) => o.g));
    const full = items.filter((o) => ids.includes(o.id) || (o.g && gs.has(o.g))).map((o) => o.id);
    setSel((prev) => (add ? [...new Set([...prev, ...full])] : full));
  }, []);
  const editNames = useCallback(
    (fn: (m: Record<number, string>) => void) =>
      setGnames((p) => {
        const m = { ...(p[mapId] ?? {}) };
        fn(m);
        return { ...p, [mapId]: m };
      }),
    [mapId],
  );
  const redSel =
    selAll.size > 0 && [...objects, ...draws].every((o) => !selAll.has(o.id) || o.side === "red");
  const selSquads = useMemo(
    () =>
      [
        ...new Set(
          [...objects, ...draws]
            .filter((o) => selAll.has(o.id) && o.side !== "red" && (o.g ?? 0) > 0)
            .map((o) => o.g!),
        ),
      ].sort((a, b) => a - b),
    [objects, draws, selAll],
  );
  const leave = useMemo(() => {
    const own = [...objects, ...draws].filter((o) => selAll.has(o.id) && o.side !== "red");
    const to = selSquads[0];
    return to && own.length && own.every((o) => o.g === to) ? to : 0;
  }, [objects, draws, selAll, selSquads]);
  const toggleGroup = useCallback(() => {
    const ungroup = <T extends { g?: number }>(o: T) =>
      o.g === selGroup ? { ...o, g: undefined } : o;
    if (selGroup) {
      setBoth(objects.map(ungroup), draws.map(ungroup));
      forget([selGroup]);
      setSel([]);
      return;
    }
    if (redSel) {
      if (selAll.size < 2) return;
      const e = Math.min(0, ...[...objects, ...draws].map((o) => o.g ?? 0)) - 1;
      const into = <T extends { id: string; g?: number }>(o: T) =>
        selAll.has(o.id) ? { ...o, g: e } : o;
      setBoth(objects.map(into), draws.map(into));
      claim(e, [...selAll]);
      return;
    }
    const ok = (o: { id: string; side: Side }) => selAll.has(o.id) && o.side !== "red";
    if (![...objects, ...draws].some(ok)) return;
    if (leave) {
      const out = <T extends { id: string; side: Side; g?: number }>(o: T) =>
        ok(o) ? { ...o, g: undefined } : o;
      setBoth(objects.map(out), draws.map(out));
      return;
    }
    let n = selSquads[0] ?? 0;
    const fresh = !n;
    if (!n) {
      const left = new Map<number, number>();
      for (const o of [...objects, ...draws])
        if (o.g && !selAll.has(o.id)) left.set(o.g, (left.get(o.g) ?? 0) + 1);
      n = 1;
      while ((left.get(n) ?? 0) >= 2 || n in names) n++;
      if (n > 9) return flash(tr("Максимум 9 отрядов"));
    }
    const regroup = <T extends { id: string; side: Side; g?: number }>(o: T) =>
      ok(o) ? { ...o, g: n } : o;
    setBoth(objects.map(regroup), draws.map(regroup), n);
    editNames((m) => {
      if (!(n in m)) m[n] = "";
    });
    if (fresh)
      claim(
        n,
        [...objects, ...draws].filter(ok).map((o) => o.id),
      );
  }, [
    claim,
    selGroup,
    selSquads,
    leave,
    selAll,
    redSel,
    objects,
    draws,
    names,
    flash,
    setBoth,
    editNames,
    forget,
  ]);
  const relocate = (n: number, ids: string[]) => {
    const mine = new Set(ids);
    const all = [...objects, ...draws];
    if (!all.some((o) => mine.has(o.id) && o.g === n)) return;
    const taken = new Set(all.filter((o) => o.g && !mine.has(o.id)).map((o) => o.g!));
    let m = n < 0 ? Math.min(0, ...taken) - 1 : 1;
    if (n > 0) while (taken.has(m) || m in names) m++;
    if (m > 9) return flash(tr("Максимум 9 отрядов"));
    const move = <T extends { id: string; g?: number }>(o: T) =>
      mine.has(o.id) && o.g === n ? { ...o, g: m } : o;
    setBoth(objects.map(move), draws.map(move), m > 0 ? m : undefined);
    if (m > 0)
      editNames((x) => {
        if (!(m in x)) x[m] = "";
      });
    if (armed === n) setArmed(m);
    claim(m, ids);
    flash(
      n > 0
        ? tr("Отряд {n} создали одновременно с тобой, твой теперь {m}", {
            n,
            m,
          })
        : tr("Группу противника создали одновременно с тобой, твоя отделена"),
    );
  };
  useLayoutEffect(() => {
    lostRef.current = relocate;
  });
  const squadNums = [
    ...new Set([...Object.keys(names).map(Number), ...[...objects, ...draws].map((o) => o.g ?? 0)]),
  ]
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  const mapNums = useMemo(() => {
    const out = new Set<number>();
    for (const rec of [plans, lines] as Record<string, { g?: number }[]>[])
      for (const [k, list] of Object.entries(rec))
        if (onMap(k, mapId)) for (const o of list) if (o.g && o.g > 0) out.add(o.g);
    return out;
  }, [plans, lines, mapId]);
  const clip = useRef<Clip<Placed, Drawing> | null>(null);
  const copySel = (): Clip<Placed, Drawing> => ({
    map: mapId,
    objs: objects.filter((o) => selAll.has(o.id)),
    lines: draws.filter((d) => selAll.has(d.id)),
  });
  const paste = (from: Clip<Placed, Drawing>, at: Point | null) => {
    const here = new Set([...objects, ...draws].flatMap((o) => (o.g ? [o.g] : [])));
    const used = new Set([...squadNums, ...mapNums]);
    const { to, full } = regroup(from, here, used, from.map === mapId);
    const by = at
      ? shiftTo(from, at, map.width, map.height)
      : shiftBeside(from, COPY_GAP, map.width);
    const out = copyOf(from, by, to, () => crypto.randomUUID());
    const fresh = [...to.values()];
    editNames((m) => {
      for (const g of fresh) if (g > 0 && !(g in m)) m[g] = "";
    });
    setBoth([...objects, ...out.objs], [...draws, ...out.lines]);
    const all = [...out.objs, ...out.lines];
    for (const g of fresh)
      if (!here.has(g))
        claim(
          g,
          all.filter((o) => o.g === g).map((o) => o.id),
        );
    setArmed(null);
    setSel(all.map((o) => o.id));
    if (full) flash(tr("Максимум 9 отрядов"));
  };
  const copyKeys = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || toolRef.current === "calc") return;
    if ((e.target as Element).closest?.("input, textarea")) return;
    if (e.code === "KeyC" && selAll.size && !getSelection()?.toString()) {
      e.preventDefault();
      clip.current = copySel();
      flash(tr("Скопировано: {n}", { n: selAll.size }));
    }
    if (e.code === "KeyV" && clip.current) {
      e.preventDefault();
      paste(clip.current, cursorAt());
    }
  };
  useEffect(() => {
    window.addEventListener("keydown", copyKeys);
    return () => window.removeEventListener("keydown", copyKeys);
  });
  const custom = gcols[mapId] ?? NO_NAMES;
  const numsKey = squadNums.join(",");
  const colors = useMemo(() => {
    const out: Record<number, string> = {};
    for (const n of numsKey.split(",").filter(Boolean).map(Number)) out[n] = squadColor(n, custom);
    return out;
  }, [numsKey, custom]);
  const setColor = (n: number, c: string) => {
    hist.soft();
    setGcols((p) => ({ ...p, [mapId]: { ...(p[mapId] ?? {}), [n]: c } }));
  };
  const addSquad = () => {
    let n = 1;
    while (squadNums.includes(n)) n++;
    if (n > 9) return;
    editNames((m) => (m[n] = ""));
    setSel([]);
    setArmed(n);
  };
  const removeSquad = (n: number) => {
    const out = <T extends { g?: number }>(o: T) => (o.g === n ? { ...o, g: undefined } : o);
    forget([n]);
    setBoth(objects.map(out), draws.map(out));
    setArmed(null);
  };
  const selectSquad = (n: number | null) => {
    const ids = n ? [...objects, ...draws].filter((o) => o.g === n).map((o) => o.id) : [];
    setSel(ids);
    setArmed(n && !ids.length ? n : null);
  };
  const lineUpSquad = (n: number, step = 15, bendAfter = 0, bendDir: 1 | -1 = 1, soft = false) => {
    const inf = objects.filter((o) => o.g === n && objectInfo(o.type).group === "infantry");
    if (inf.length < 2) {
      if (!soft) flash(tr("В отряде нужно минимум 2 пехотинца"));
      return;
    }
    const pitch = step + 1; // 1 м на габарит бойца, step — чистый зазор между краями
    const rawCx = inf.reduce((s, o) => s + o.x, 0) / inf.length;
    const rawCy = inf.reduce((s, o) => s + o.y, 0) / inf.length;
    const rad = ((inf[0].angle ?? 0) * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const vx = -uy * bendDir;
    const vy = ux * bendDir;
    const ordered = [...inf].sort((a, b) => {
      const du = a.x * ux + a.y * uy - (b.x * ux + b.y * uy);
      if (Math.abs(du) > 0.5) return du;
      return a.x * vx + a.y * vy - (b.x * vx + b.y * vy);
    });
    const bend = bendAfter >= 2 && bendAfter < ordered.length ? bendAfter : 0;
    const rel = ordered.map((_, i) => {
      if (!bend || i < bend) return { x: i * pitch * ux, y: i * pitch * uy };
      const k = bend - 1;
      const j = i - k;
      return {
        x: k * pitch * ux + j * pitch * vx,
        y: k * pitch * uy + j * pitch * vy,
      };
    });
    const rcx = rel.reduce((s, p) => s + p.x, 0) / rel.length;
    const rcy = rel.reduce((s, p) => s + p.y, 0) / rel.length;
    const centered = rel.map((p) => ({ x: p.x - rcx, y: p.y - rcy }));
    const minX = Math.min(...centered.map((p) => p.x));
    const maxX = Math.max(...centered.map((p) => p.x));
    const minY = Math.min(...centered.map((p) => p.y));
    const maxY = Math.max(...centered.map((p) => p.y));
    const cx = Math.min(Math.max(rawCx, -minX), map.width - 1 - maxX);
    const cy = Math.min(Math.max(rawCy, -minY), map.height - 1 - maxY);
    const pos = new Map(
      ordered.map((o, i) => [o.id, { x: cx + centered[i].x, y: cy + centered[i].y }]),
    );
    if (soft) hist.soft();
    edit((list) =>
      list.map((o) => {
        const p = pos.get(o.id);
        return p ? { ...o, x: p.x, y: p.y } : o;
      }),
    );
    setSel(ordered.map((o) => o.id));
  };
  const spearheadSquad = (n: number, step = 20, soft = false) => {
    const veh = objects.filter((o) => o.g === n && isGroundVehicle(o.type));
    const inf = objects.filter((o) => o.g === n && objectInfo(o.type).group === "infantry");
    const all = [...veh, ...inf];
    if (veh.length < 1 || all.length < 2) {
      if (!soft) {
        flash(tr("В отряде нужна минимум 1 техника и ещё хотя бы 1 юнит"));
      }
      return;
    }
    const rawCx = all.reduce((s, o) => s + o.x, 0) / all.length;
    const rawCy = all.reduce((s, o) => s + o.y, 0) / all.length;
    const rad = ((veh[0].angle ?? 0) * Math.PI) / 180;
    const bx = -Math.sin(rad);
    const by = Math.cos(rad);
    const rx = Math.cos(rad);
    const ry = Math.sin(rad);

    const proj = (o: Placed) => o.x * rx + o.y * ry;
    const sortedVeh = [...veh].sort(
      (a, b) => armorRank(a.type) - armorRank(b.type) || proj(a) - proj(b),
    );
    const orderedVeh: Placed[] = [];
    sortedVeh.forEach((o, i) => {
      if (i % 2 === 1) orderedVeh.push(o);
      else orderedVeh.unshift(o);
    });

    let across = 0;
    const vehPos = orderedVeh.map((o, i) => {
      if (i > 0) {
        across += (unitWidth(orderedVeh[i - 1].type) + unitWidth(o.type)) / 2 + step;
      }
      return { o, across };
    });

    const rel: { id: string; x: number; y: number }[] = vehPos.map(({ o, across: a }) => ({
      id: o.id,
      x: a * rx,
      y: a * ry,
    }));

    const orderedInf = [...inf].sort((a, b) => proj(a) - proj(b));
    const buckets: Placed[][] = orderedVeh.map(() => []);
    orderedInf.forEach((o, i) => {
      buckets[Math.floor((i * orderedVeh.length) / orderedInf.length)].push(o);
    });

    const INF_STEP = 5;
    const INF_GAP = 10;
    vehPos.forEach(({ o, across: baseAcross }, vi) => {
      const group = buckets[vi];
      if (!group.length) return;
      const cols = group.length === 4 ? 2 : Math.min(group.length, 3);
      const tailDist = unitLen(o.type) / 2 + INF_GAP;
      group.forEach((infUnit, i) => {
        const row = Math.floor(i / cols);
        const col = i % cols;
        const rowLen = Math.min(cols, group.length - row * cols);
        const offAcross = baseAcross + (col - (rowLen - 1) / 2) * INF_STEP;
        const dist = tailDist + row * INF_STEP;
        rel.push({
          id: infUnit.id,
          x: dist * bx + offAcross * rx,
          y: dist * by + offAcross * ry,
        });
      });
    });

    const rcx = rel.reduce((s, p) => s + p.x, 0) / rel.length;
    const rcy = rel.reduce((s, p) => s + p.y, 0) / rel.length;
    const centered = rel.map((p) => ({
      id: p.id,
      x: p.x - rcx,
      y: p.y - rcy,
    }));
    const minX = Math.min(...centered.map((p) => p.x));
    const maxX = Math.max(...centered.map((p) => p.x));
    const minY = Math.min(...centered.map((p) => p.y));
    const maxY = Math.max(...centered.map((p) => p.y));
    const cx = Math.min(Math.max(rawCx, -minX), map.width - 1 - maxX);
    const cy = Math.min(Math.max(rawCy, -minY), map.height - 1 - maxY);
    const pos = new Map(centered.map((p) => [p.id, { x: cx + p.x, y: cy + p.y }]));

    if (soft) hist.soft();
    edit((list) =>
      list.map((o) => {
        const p = pos.get(o.id);
        return p ? { ...o, x: p.x, y: p.y } : o;
      }),
    );
    setSel(centered.map((p) => p.id));
  };
  const renumber = (to: number) => {
    if (!selGroup || to === selGroup) return;
    const from = selGroup;
    const re = <T extends { g?: number }>(o: T) => (o.g === from ? { ...o, g: to } : o);
    const others = <T extends { g?: number }>(p: Record<string, T[]>) =>
      Object.fromEntries(
        Object.entries(p).map(([k, l]) => [k, k !== pk && onMap(k, mapId) ? l.map(re) : l]),
      );
    setPlans(others);
    setLines(others);
    editNames((m) => {
      if (from in m) m[to] = m[from];
      else delete m[to];
      delete m[from];
    });
    setGcols((p) => {
      const c = { ...(p[mapId] ?? {}) };
      if (c[from]) c[to] = c[from];
      else delete c[to];
      delete c[from];
      return { ...p, [mapId]: c };
    });
    setBoth(objects.map(re), draws.map(re), from in names ? to : undefined);
    if (armed === from) setArmed(to);
  };
  const dropMember = (id: string) => {
    const out = <T extends { id: string; g?: number }>(o: T) =>
      o.id === id ? { ...o, g: undefined } : o;
    setBoth(objects.map(out), draws.map(out));
    setSel((p) => p.filter((x) => x !== id));
  };
  const rotate = useCallback(
    (id: string, deg: number) => update(id, (o) => ({ angle: (o.angle + deg + 360) % 360 })),
    [update],
  );
  const setAngle = useCallback(
    (id: string, angle: number) => update(id, () => ({ angle })),
    [update],
  );
  const turnSel = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max - 1);
    edit((list) => {
      const picked = list.filter((o) => selIds.has(o.id));
      const cx = picked.reduce((s, o) => s + o.x, 0) / (picked.length || 1);
      const cy = picked.reduce((s, o) => s + o.y, 0) / (picked.length || 1);
      return list.map((o) => {
        if (!selIds.has(o.id)) return o;
        const angle = (((o.angle + deg) % 360) + 360) % 360;
        if (picked.length < 2) return { ...o, angle };
        const dx = o.x - cx;
        const dy = o.y - cy;
        return {
          ...o,
          x: clamp(cx + dx * cos - dy * sin, map.width),
          y: clamp(cy + dx * sin + dy * cos, map.height),
          angle,
        };
      });
    });
    editLines((list) =>
      list.map((d) =>
        selLn.has(d.id)
          ? {
              ...d,
              pts: turnPts(d.pts, deg).map((p) => ({
                x: clamp(p.x, map.width),
                y: clamp(p.y, map.height),
              })),
            }
          : d,
      ),
    );
  };
  const drop = useCallback(
    (ids: string[]) =>
      setBoth(
        objsRef.current.filter((o) => !ids.includes(o.id)),
        drawsRef.current.filter((d) => !ids.includes(d.id)),
      ),
    [setBoth],
  );
  const remove = useCallback((id: string) => drop([id]), [drop]);
  const removeMany = useCallback(
    (ids: string[]) => {
      drop(ids);
      setSel([]);
    },
    [drop],
  );
  const askRemove = useCallback(
    (ids: string[]) => (ids.length > 3 ? setToDelete(ids) : removeMany(ids)),
    [removeMany],
  );
  const removeObj = useCallback(
    (id: string) => (selAll.has(id) && selAll.size > 1 ? askRemove([...selAll]) : remove(id)),
    [selAll, askRemove, remove],
  );
  const addZone = useCallback(
    (z: Zone) => setZones((p) => ({ ...p, [mapId]: [...(p[mapId] ?? []), z] })),
    [mapId],
  );
  const editZone = useCallback(
    (z: Zone) =>
      setZones((p) => ({
        ...p,
        [mapId]: (p[mapId] ?? []).map((x) => (x.id === z.id ? z : x)),
      })),
    [mapId],
  );
  const removeZone = useCallback(
    (id: string) =>
      setZones((p) => ({
        ...p,
        [mapId]: (p[mapId] ?? []).filter((z) => z.id !== id),
      })),
    [mapId],
  );
  const eraseAt = useCallback(
    (hits: { objs: string[]; lines: string[]; zones: string[] }, more: boolean) => {
      if (more) hist.join();
      if (hits.objs.length || hits.lines.length) {
        const oSet = new Set(hits.objs);
        const lSet = new Set(hits.lines);
        setBoth(
          objsRef.current.filter((o) => !oSet.has(o.id)),
          drawsRef.current.filter((d) => !lSet.has(d.id)),
        );
        setSel((prev) => prev.filter((id) => !oSet.has(id) && !lSet.has(id)));
      }
      if (hits.zones.length) {
        const zSet = new Set(hits.zones);
        setZones((p) => ({
          ...p,
          [mapId]: (p[mapId] ?? []).filter((z) => !zSet.has(z.id)),
        }));
      }
    },
    [setBoth, mapId, hist],
  );
  const addLine = useCallback(
    (d: Drawing) => {
      const g = d.side !== "red" ? squad : null;
      editLines((list) => [...list, g ? { ...d, g } : d]);
      if (!g) return;
      setSel((s) => (armed ? [d.id] : [...s, d.id]));
      setArmed(null);
    },
    [editLines, squad, armed],
  );
  const editLine = useCallback(
    (id: string, patch: Partial<Drawing>) =>
      editLines((list) => list.map((d) => (d.id === id ? { ...d, ...patch } : d))),
    [editLines],
  );
  const hover = useCallback((id: string | null) => {
    hovered.current = id;
  }, []);
  const closeConfirm = useCallback(() => setConfirming(false), []);
  const closeDelete = useCallback(() => setToDelete(null), []);
  const clear = () => {
    setPlans((p) => ({ ...dropPhases(p, mapId), [mapId]: EMPTY }));
    setLines((p) => ({ ...dropPhases(p, mapId), [mapId]: NO_LINES }));
    setPhases((p) => ({ ...p, [mapId]: FIRST }));
    setCurPh((p) => ({ ...p, [mapId]: "0" }));
    setGnames((p) => ({ ...p, [mapId]: {} }));
    setGcols((p) => ({ ...p, [mapId]: {} }));
    setZones((p) => ({ ...p, [mapId]: [] }));
    setGuns((p) => ({ ...p, [mapId]: [] }));
    setMarks((p) => ({ ...p, [mapId]: [] }));
    setTac((t) => (t?.map === mapId ? null : t));
    setArmed(null);
    setSel([]);
    setConfirming(false);
    stop();
  };

  const goPhase = (id: string) => setCurPh((p) => ({ ...p, [mapId]: id }));
  const addPhase = () => {
    const id = crypto.randomUUID().slice(0, 8);
    const k = planKey(mapId, id);
    const i = phs.findIndex((p) => p.id === ph);
    setPlans((p) => ({ ...p, [k]: objects }));
    setLines((p) => ({ ...p, [k]: draws }));
    setPhases((p) => ({
      ...p,
      [mapId]: [...phs.slice(0, i + 1), { id, name: "" }, ...phs.slice(i + 1)],
    }));
    goPhase(id);
  };
  const renamePhase = (id: string, name: string) => {
    hist.soft();
    setPhases((p) => ({
      ...p,
      [mapId]: phs.map((f) => (f.id === id ? { ...f, name } : f)),
    }));
  };
  const removePhase = (id: string) => {
    if (phs.length < 2) return;
    const i = phs.findIndex((p) => p.id === id);
    const rest = phs.filter((p) => p.id !== id);
    if (id === "0") {
      const nk = planKey(mapId, rest[0].id);
      setPlans((p) => {
        const o = { ...p, [mapId]: p[nk] ?? EMPTY };
        delete o[nk];
        return o;
      });
      setLines((p) => {
        const o = { ...p, [mapId]: p[nk] ?? NO_LINES };
        delete o[nk];
        return o;
      });
      setPhases((p) => ({
        ...p,
        [mapId]: [{ ...rest[0], id: "0" }, ...rest.slice(1)],
      }));
      goPhase("0");
      return;
    }
    const k = planKey(mapId, id);
    setPlans((p) => {
      const o = { ...p };
      delete o[k];
      return o;
    });
    setLines((p) => {
      const o = { ...p };
      delete o[k];
      return o;
    });
    setPhases((p) => ({ ...p, [mapId]: rest }));
    if (id === ph) goPhase(rest[Math.max(0, i - 1)].id);
  };

  const pick = (type: string) => {
    const same = tool === "place" && type === selected;
    setSelected(same ? null : type);
    setPlaceName(undefined);
    setTool(same ? "pan" : "place");
    setDrawer(null);
  };
  const placeUnit = (type: string, s: Side, name: string) => {
    setSide(s);
    setSelected(type);
    setPlaceName(name);
    setTool("place");
    setDrawer(null);
  };
  const chTool = (t: ToolId) => {
    setTool(t);
    if (t !== "calc") closeProfile();
    setDrawer(null);
    if (!hints || !matchMedia(PHONE).matches) return;
    const seen = readPref("tipsSeen");
    const was = seen && typeof seen === "object" ? (seen as Record<string, number>) : {};
    const n = typeof was[t] === "number" ? was[t] : 0;
    if (n >= 2) return;
    writePref("tipsSeen", { ...was, [t]: n + 1 });
    const rows = TIPS[t];
    flash(
      <HintRows
        rows={
          rows.length > 3
            ? [...rows.slice(0, 3), [[], tr("Остальные подсказки под кнопкой ⓘ внизу")]]
            : rows
        }
      />,
    );
  };
  const flip = (d: "l" | "r") =>
    matchMedia(PHONE).matches
      ? setDrawer((p) => (p === d ? null : d))
      : setShut((s) => ({ ...s, [d]: !s[d] }));

  const onWheel = (e: WheelEvent) => {
    const onMarker = (e.target as Element).closest(".obj-marker");
    if (!e.shiftKey || !onMarker || !hovered.current) return;
    e.stopPropagation();
    rotate(hovered.current, Math.sign(e.deltaY || e.deltaX) * ROTATE_STEP);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setArmed(null);
        setTool((t) => (t === "calc" ? t : "pan"));
        setSel([]);
      }
      if (e.key === "?" && !(e.target instanceof HTMLInputElement)) setKeys(true);
    };
    const onContextMenu = (e: MouseEvent) => {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && toolRef.current === "calc" && (e.code === "KeyZ" || e.code === "KeyY")) {
        e.preventDefault();
        return;
      }
      if (mod && e.code === "KeyZ") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.code === "KeyY") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.code === "KeyA") {
        e.preventDefault();
        setArmed(null);
        setSel([...objsRef.current, ...drawsRef.current].map((o) => o.id));
        return;
      }
      if (!selAll.size) return;
      if (e.key === "Delete") askRemove([...selAll]);
      if (e.code === "KeyG" && !mod && !e.altKey) toggleGroup();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selAll, askRemove, toggleGroup, undo, redo]);

  const status =
    tool === "place" && selected
      ? tr("Вставка: {name} ({side})", {
          name: placeName ?? objectInfo(selected).name,
          side: sideInfo(side).name,
        })
      : TOOLS.find((t) => t.id === tool)?.name;

  const diagnose = () => {
    const mins = Math.round(performance.now() / 60000);
    const who = me ? (me.admin ? "админ" : me.clan ? "клан" : "вошёл") : "гость";
    const where = room
      ? `${room.view ? "смотрит" : "правит"} онлайн «${room.name}», людей ${live.peers.length + 1}, ${LINK[live.status]}`
      : tac
        ? `тактика «${tac.name}», не онлайн`
        : "свой черновик, без тактики";
    const side = (t: Team) => (t.faction ? `${t.faction}${t.type ? ` ${t.type}` : ""}` : "—");
    const sides =
      teams.blue.faction || teams.red.faction
        ? `свои ${side(teams.blue)} · противник ${side(teams.red)}`
        : "не выбраны";
    return {
      diag: [
        `где       ${where}`,
        `кто       ${who}`,
        `фракции   ${sides} · мы команда ${us + 1}`,
        `на карте  ${toolName} · фаза ${phaseAt} · значков ${objects.length}, линий ${draws.length}, зон ${zoneList.length}, выделено ${selAll.size}`,
        `экран     ${innerWidth}×${innerHeight} @${+devicePixelRatio.toFixed(2)} · ${narrow ? "телефон" : "ПК"}${TOUCH ? " · тач" : ""}`,
        `язык      ${lang}${navigator.onLine ? "" : " · офлайн"}`,
        `открыт    ${mins < 1 ? "меньше минуты" : `${mins} мин`} назад`,
      ],
      trail: trail(),
    };
  };

  const groupLabel = noKey(
    selGroup && selGroup < 0
      ? tr("Разъединить группу противника (G)")
      : redSel
        ? tr("В группу противника (G)")
        : selGroup
          ? tr("Разъединить отряд {n} (G)", { n: selGroup })
          : leave
            ? tr("Убрать из отряда {n} (G)", { n: leave })
            : selSquads.length > 1
              ? tr("Объединить в отряд {n} (G)", { n: selSquads[0] })
              : selSquads.length
                ? tr("Добавить в отряд {n} (G)", { n: selSquads[0] })
                : tr("В новый отряд (G)"),
  );

  const narrow = matchMedia(PHONE).matches;
  const selBar = selAll.size ? (
    <div className="sel-bar">
      <span className="sel-n">{tr("Выделено: {n}", { n: selAll.size })}</span>
      {(selGroup || !redSel || selAll.size > 1) && (
        <button onClick={toggleGroup}>{groupLabel}</button>
      )}
      <button
        title={tr("Копия рядом (Ctrl+C, Ctrl+V)")}
        aria-label={tr("Копия рядом")}
        onClick={() => paste(copySel(), null)}
      >
        <CopyIcon />
      </button>
      {selIds.size > 0 && (
        <>
          <button title={tr("Повернуть влево на 15°")} onClick={() => turnSel(-15)}>
            ↺
          </button>
          <button title={tr("Повернуть вправо на 15°")} onClick={() => turnSel(15)}>
            ↻
          </button>
          <button title={tr("Повернуть на 90°")} onClick={() => turnSel(90)}>
            90°
          </button>
        </>
      )}
      <button
        className="ic-red"
        title={tr("Удалить (Delete)")}
        onClick={() => askRemove([...selAll])}
      >
        <TrashIcon />
      </button>
      <button title={tr("Снять выделение (Esc)")} onClick={() => setSel([])}>
        ✕
      </button>
    </div>
  ) : null;

  const keySections: KeySection[] = [
    { id: "all", title: tr("Общее"), rows: TIPS_ALL },
    ...TOOLS.map((t) => ({ id: t.id, title: t.name, rows: TIPS[t.id] })),
  ];

  const layerProps = {
    showGrid,
    onShowGrid: setShowGrid,
    grid100,
    onGrid100: setGrid100,
    grid33,
    onGrid33: setGrid33,
    hasLayers: layerOpts.length > 0,
    layer,
    showPts,
    onShowPts: setShowPts,
    canReset: picked.length > 0 || Object.keys(hexOwn).length > 0,
    onResetPts: resetPts,
    hexCount,
  };

  const layerPick = (className?: string) =>
    layerOpts.length > 0 && (
      <Dropdown
        value={layerId}
        options={layerOpts}
        title={tr("Сменить слой")}
        className={className}
        onChange={chLayer}
      />
    );

  const langs = (
    <div className="lang">
      {LANGS.map(([l, label, name]) => (
        <button
          key={l}
          className={l === lang ? "mv active" : "mv"}
          title={name}
          onClick={() => setLang(l)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  const settings =
    tool === "arrow" || tool === "route" ? (
      <LineSpeed mvs={mvs} onChange={setMvs} />
    ) : tool === "cmd" ? (
      <CmdPicker
        pick={cmdPick}
        teams={teams}
        size={cmdSize}
        onChange={setCmdAbility}
        onSize={setCmdSize}
      />
    ) : tool === "fire" ? (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="fire-pick">
          {(["mortar", "rocket", "sector"] as const).map((k) => (
            <button
              key={k}
              className={k === fireMode ? "mv active" : "mv"}
              onClick={() => {
                setFireMode(k);
                setFireSize(0);
              }}
            >
              {k === "mortar" ? tr("Миномёты") : k === "rocket" ? tr("Ракеты") : tr("Сектор")}
            </button>
          ))}
          <span className="fire-cols">
            {[undefined, "#e3343b", "#1e9ce6", "#3db04a", "#f5d90a", "#a970ff"].map((c) => (
              <button
                key={c ?? "auto"}
                className={c === fireColor ? "sqd-col on" : "sqd-col"}
                style={{
                  background: c ?? "linear-gradient(135deg, #ff8a1f 50%, #f0506e 50%)",
                }}
                title={c ? tr("Цвет новой зоны") : tr("Цвет по умолчанию")}
                onClick={() => setFireColor(c)}
              />
            ))}
          </span>
        </div>
        <div className="fire-pick">
          <span className="muted" style={{ fontSize: 12 }}>
            {fireMode === "sector" ? tr("Дальность") : tr("Диаметр")}:
          </span>
          {(fireMode === "sector" ? [0, 150, 300, 600, 1000] : [0, 50, 100, 200, 300]).map((v) => (
            <button
              key={v}
              className={fireSize === v ? "mv active" : "mv"}
              onClick={() => setFireSize(v)}
            >
              {v ? `${v} ${tr("м")}` : tr("Авто")}
            </button>
          ))}
        </div>
        {fireMode === "sector" && (
          <div className="fire-pick">
            <span className="muted" style={{ fontSize: 12 }}>
              {tr("Угол")}:
            </span>
            {[15, 20, 30, 45, 60].map((w) => (
              <button
                key={w}
                className={fireAngle === w ? "mv active" : "mv"}
                onClick={() => setFireAngle(w)}
              >
                {w}°
              </button>
            ))}
          </div>
        )}
      </div>
    ) : tool === "brush" ? (
      <div className="fire-pick">
        {[
          { w: 2, label: "S" },
          { w: 4, label: "M" },
          { w: 7, label: "L" },
          { w: 12, label: "XL" },
        ].map(({ w, label }) => (
          <button
            key={w}
            className={w === brushWidth ? "mv active" : "mv"}
            title={tr("Толщина кисти")}
            onClick={() => setBrushWidth(w)}
          >
            {label}
          </button>
        ))}
        <span className="fire-cols">
          {["#e3343b", "#1e9ce6", "#3db04a", "#f5d90a", "#a970ff", "#ffffff"].map((c) => (
            <button
              key={c}
              className={c === brushColor ? "sqd-col on" : "sqd-col"}
              style={{ background: c }}
              title={tr("Цвет кисти")}
              onClick={() => setBrushColor(c)}
            />
          ))}
        </span>
      </div>
    ) : null;

  return (
    <LabelsCtx.Provider value={labels}>
      <div className="app">
        <header className="topbar">
          <div className="isl">
            <button
              title={tr("Инструменты")}
              aria-label={tr("Инструменты")}
              onClick={() => {
                if (!mortar || matchMedia(PHONE).matches) return flip("l");
                chTool("pan");
                setShut((s) => ({ ...s, l: false }));
              }}
            >
              <MenuIcon />
            </button>
            <button className="logo" title={tr("Авторы")} onClick={() => setCredits(true)}>
              <span className="logo-txt">
                Squad Planner <b>PE</b>
              </span>
            </button>
            {theme === "chinchilla" && !narrow && (
              <Suspense fallback={null}>
                <Guest />
              </Suspense>
            )}
            <Dropdown
              value={mapId}
              options={MAP_OPTIONS}
              extra={`${+(map.width / 1000).toFixed(1)}×${+(map.height / 1000).toFixed(1)} ${tr("км")}`}
              title={tr("Сменить карту")}
              onChange={goMap}
            />
            {layerPick("layer-dd")}
            {!mortar && (
              <>
                <button
                  className="wide"
                  title={tr("Отменить (Ctrl+Z)")}
                  aria-label={tr("Отменить (Ctrl+Z)")}
                  onClick={undo}
                >
                  <UndoIcon />
                </button>
                <button
                  className="wide"
                  title={tr("Повторить (Ctrl+Y)")}
                  aria-label={tr("Повторить (Ctrl+Y)")}
                  onClick={redo}
                >
                  <RedoIcon />
                </button>
                <button
                  className="wide"
                  title={tr("Очистить карту")}
                  aria-label={tr("Очистить карту")}
                  disabled={blank}
                  onClick={() => setConfirming(true)}
                >
                  <TrashIcon />
                </button>
              </>
            )}
          </div>
          {room && me && (
            <LiveBar
              room={room}
              me={me}
              peers={live.peers}
              status={live.status}
              onLeave={() => setRoom(null)}
            />
          )}
          <div className="isl">
            <button
              className="wide overlay-entry"
              data-connected={connected}
              data-new={!seenOverlay && !connected}
              title={connected ? tr("Оверлей подключён") : tr("Оверлей не подключён")}
              aria-label={connected ? tr("Оверлей подключён") : tr("Оверлей для Squad")}
              aria-haspopup="dialog"
              onClick={showOverlay}
            >
              <OverlayIcon />
              <span>{tr("Оверлей")}</span>
              <i className="overlay-led" />
            </button>
            {!mortar && (
              <button
                className="wide"
                title={tr("Тактики")}
                aria-pressed={!shut.r && panelTab === "tactics"}
                onClick={() => {
                  const on = !shut.r && panelTab === "tactics";
                  if (!on) setPanelTab("tactics");
                  setShut((s) => ({ ...s, r: on }));
                }}
              >
                <span className="txt">{tr("Тактики")}</span>
              </button>
            )}
            <button className="primary" title={tr("Поделиться")} onClick={share}>
              <span className="ic">
                <LinkIcon />
              </span>
              <span className="txt">{tr("Поделиться")}</span>
            </button>
            {me ? (
              <Account
                me={me}
                waiting={waiting}
                onReport={() => setReporting(true)}
                onMine={() => setMine(true)}
                onTickets={(id) => setDesk({ id })}
                onStats={() => setStats(true)}
                onUk={() => setUkEditor(true)}
                onOrganizations={() => setOrganizationManager(true)}
              />
            ) : (
              <button className="discord-in" title={tr("Войти через Discord")} onClick={login}>
                <svg className="discord-ic" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M19.6 5.3A16.7 16.7 0 0 0 15.5 4l-.5 1a15.5 15.5 0 0 0-6 0l-.5-1a16.7 16.7 0 0 0-4.1 1.3C1.8 9.2 1.1 13 1.4 16.7a16.8 16.8 0 0 0 5.1 2.6l1.1-1.8a10.9 10.9 0 0 1-1.7-.8l.4-.3a12 12 0 0 0 11.4 0l.4.3a10.9 10.9 0 0 1-1.7.8l1.1 1.8a16.8 16.8 0 0 0 5.1-2.6c.4-4.3-.7-8-3-11.4ZM8.7 14.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"
                  />
                </svg>
                <span className="txt">{tr("Войти")}</span>
              </button>
            )}
            <More
              onDrafts={me ? () => setDraftsOpen(true) : undefined}
              storageError={storageError}
              onOverlay={showOverlay}
              newOverlay={!seenOverlay && !connected}
              hints={hints}
              langs={langs}
              themes={
                <div className="lang">
                  {THEMES.map((t) => (
                    <button
                      key={t}
                      className={t === theme ? "mv active" : "mv"}
                      aria-pressed={t === theme}
                      onClick={() => setTheme(t)}
                    >
                      {themeName(t)}
                    </button>
                  ))}
                </div>
              }
              onPng={png}
              onHints={showHints}
              onHelp={() => setKeys(true)}
              onLicense={() => setLicense(true)}
            />
            <button
              className={mortar ? "in-mortar" : undefined}
              title={tr("Слой и настройки")}
              aria-label={tr("Слой и настройки")}
              aria-pressed={narrow ? drawer === "r" : !shut.r && panelTab !== "tactics"}
              onClick={() => {
                if (matchMedia(PHONE).matches) return flip("r");
                const on = !shut.r && panelTab !== "tactics";
                if (!on) setPanelTab(rest);
                setShut((s) => ({ ...s, r: on }));
              }}
            >
              <GearIcon />
            </button>
            <span className="patch" title={PATCH_NOTE}>
              {PATCH}
            </span>
          </div>
        </header>
        <div className={mortar ? "main mortar" : "main"}>
          {drawer && <div className="shade" onClick={() => setDrawer(null)} />}
          <aside
            className={`panel leftbar${drawer === "l" ? " open" : ""}${shut.l ? " shut" : ""}${rail ? " rail" : ""}`}
          >
            <button
              className="rail-btn"
              title={rail ? tr("Развернуть") : tr("Свернуть")}
              aria-label={rail ? tr("Развернуть") : tr("Свернуть")}
              onClick={() => setRail(!rail)}
            >
              <svg viewBox="0 0 10 6">
                <path d="M1 1l4 4 4-4" />
              </svg>
            </button>
            <div className="m-tools">
              <Toolbar tool={tool} onChange={chTool} />
              {settings}
            </div>
            <Squads
              nums={squadNums}
              names={names}
              objects={objects}
              lines={draws}
              active={squad}
              onActive={selectSquad}
              onAdd={addSquad}
              onRename={(n, v) => {
                hist.soft();
                editNames((m) => (m[n] = v));
              }}
              colors={colors}
              onColor={setColor}
              onRemove={removeSquad}
              onLineUp={lineUpSquad}
              onSpearhead={spearheadSquad}
            />
            <Palette
              side={side}
              selected={tool === "place" ? selected : null}
              recent={recent}
              onSide={setSide}
              onSelect={pick}
            />
          </aside>
          <div
            ref={stage}
            className={tool === "pan" ? "stage" : "stage drawing"}
            data-tool={tool}
            onWheelCapture={onWheel}
          >
            {theme === "newyear" && (
              <Suspense fallback={null}>
                <Winter />
              </Suspense>
            )}
            {theme === "chinchilla" && !narrow && (
              <Suspense fallback={null}>
                <Doodles />
              </Suspense>
            )}
            <div className="map-mark" aria-hidden="true" ref={clanMark}>
              {theme === "chinchilla" ? (
                <Suspense fallback={null}>
                  <DoodleSign />
                </Suspense>
              ) : (
                <>
                  <b>ПЕХ</b>
                  <span>ЭЛИТА</span>
                </>
              )}
            </div>
            <GameMap
              key={map.id}
              mark={clanMark}
              mapId={map.id}
              selBar={narrow ? null : selBar}
              imageUrl={map.image}
              width={map.width}
              height={map.height}
              border={border}
              showGrid={showGrid}
              grid100={grid100}
              grid33={grid33}
              objects={objects}
              selected={selAll}
              groupNames={names}
              groupColors={colors}
              drawings={draws}
              pings={pings}
              side={side}
              mvs={mvs}
              brushColor={brushColor}
              brushWidth={brushWidth}
              cmdSize={cmdSize}
              fireSize={fireSize}
              fireAngle={fireAngle}
              tool={tool}
              onCursor={setCursor}
              onClick={place}
              onMove={move}
              onMoveGroup={moveGroup}
              dragIds={dragIds}
              onRotate={setAngle}
              onRemove={removeObj}
              onSelect={select}
              onHover={hover}
              onDraw={addLine}
              onStroke={room ? sendStroke : undefined}
              zones={zoneList}
              cmdAbility={ability}
              onAddZone={addZone}
              onRemoveZone={removeZone}
              onEditZone={editZone}
              fireMode={fireMode}
              fireColor={fireColor}
              onRemoveDrawing={remove}
              onEditDrawing={editLine}
              onMoveDrawing={moveLine}
              onErase={eraseAt}
            >
              {ptsLayer}
              {mortar && (
                <CalcLayer
                  calc={calc}
                  width={map.width}
                  height={map.height}
                  hot={calcHot}
                  aimed={calcSel}
                  crews={crews}
                  onAim={setCalcSel}
                  onPick={pickMark}
                />
              )}
              {room && live.aw && <Strokes aw={live.aw} ph={ph} />}
              {room && live.aw && <Cursors aw={live.aw} ph={ph} onPing={showPing} />}
            </GameMap>
          </div>
          <UpdateBar />
          {toast && <Toast key={toast.key} t={toast} onClose={closeToast} />}
          {me && (
            <Invites
              live={room?.id ?? null}
              onJoin={(n) => {
                if (n.map !== mapId) chMap(n.map);
                setRoom({ id: n.id, name: n.name, map: n.map });
              }}
            />
          )}
          <div className="coord-chip">
            <Coord />
          </div>
          <div className="dock">
            {theme === "chinchilla" && narrow && (
              <Suspense fallback={null}>
                <Guest head />
              </Suspense>
            )}
            {mortar && shownGun && calcSel && profileFor(calc, calcSel, shownGun) && (
              <Profile
                calc={calc}
                markId={calcSel}
                gunId={shownGun}
                phone={narrow}
                onClose={closeProfile}
              />
            )}
            {settings && (
              <div className={popShut ? "dock-pop shut" : "dock-pop"}>
                <button
                  className="dock-pop-head"
                  aria-expanded={!popShut}
                  onClick={() => setPopShut(!popShut)}
                >
                  {TOOLS.find((t) => t.id === tool)?.name}
                  <i className="chev" />
                </button>
                <div className="dock-pop-body">{settings}</div>
              </div>
            )}
            {narrow && selBar}
            {mortar && <CalcStrip calc={calc} sel={calcSel} onOpen={() => setBook(true)} />}
            {narrow && tool === "place" && selected && (
              <div className="place-chip">
                <img src={iconUrl(selected, side)} alt="" />
                <span>
                  <b>{placeName ?? objectInfo(selected).name}</b>
                  <small>{tr("Тапни по карте, чтобы поставить")}</small>
                </span>
                <button
                  aria-label={tr("Выйти из инструмента")}
                  onClick={() => {
                    setSelected(null);
                    setTool("pan");
                  }}
                >
                  ×
                </button>
              </div>
            )}
            {hints && (
              <div className="dock-hint" title={plain(TIPS[tool])}>
                <span>
                  <b>{status}</b>
                  {TIPS[tool].map(([k, t], i) => (
                    <span key={i} className="hint-one">
                      {k.length > 0 && <Keys k={k} />}
                      {t}
                    </span>
                  ))}
                </span>
                <button
                  title={tr("Скрыть подсказки")}
                  aria-label={tr("Скрыть подсказки")}
                  onClick={() => {
                    showHints(false);
                    flash(
                      TOUCH
                        ? tr("Подсказки скрыты, вернуть их можно значком i внизу")
                        : tr("Подсказки скрыты, вернуть их можно значком i внизу или клавишей ?"),
                    );
                  }}
                >
                  ×
                </button>
              </div>
            )}
            <div className="dock-bar">
              <ModeSwitch
                mortar={mortar}
                count={calc.marks.length}
                onChange={(m) => chTool(m ? "calc" : "pan")}
                onWarm={() => void warmHeights(map.id)}
              />
              <Toolbar tool={tool} onChange={chTool} />
              <Phases
                phases={phs}
                active={ph}
                onActive={goPhase}
                onAdd={addPhase}
                onRename={renamePhase}
                onRemove={removePhase}
              />
              <SimBar drawings={draws.filter((d) => d.kind !== "brush")} />
              {!mortar && (
                <div className="m-only m-undo">
                  <button className="tool" aria-label={tr("Отменить (Ctrl+Z)")} onClick={undo}>
                    <UndoIcon />
                  </button>
                  <button className="tool" aria-label={tr("Повторить (Ctrl+Y)")} onClick={redo}>
                    <RedoIcon />
                  </button>
                  <button
                    className="tool"
                    aria-label={tr("Очистить карту")}
                    disabled={blank}
                    onClick={() => setConfirming(true)}
                  >
                    <TrashIcon />
                  </button>
                </div>
              )}
              <div>
                <button
                  className="tool"
                  title={tr("Управление (?)")}
                  aria-label={tr("Управление (?)")}
                  onClick={() => setKeys(true)}
                >
                  <InfoIcon />
                  {!me && unread > 0 && <span className="badge">{unread}</span>}
                </button>
              </div>
            </div>
          </div>
          <Sidebar
            objects={objects}
            selected={selAll}
            onSelect={select}
            colors={colors}
            layers={<LayersBody {...layerProps} />}
            us={us}
            tactics={
              <Tactics
                key={mapId}
                me={me}
                map={mapId}
                empty={blank}
                cur={own?.id ?? null}
                snapshot={snapshot}
                onLoad={apply}
                onNew={newTactic}
                onName={(m, name, id) => {
                  setTac({ map: m, name, id });
                  mark.current = m;
                }}
                flash={flash}
                live={room?.id ?? null}
                onLive={(t, view) => {
                  if (t.map !== mapId) chMap(t.map);
                  setRoom({ id: t.id, name: t.name, map: t.map, view });
                }}
              />
            }
            teams={teams}
            onTeams={setTeams}
            losses={losses}
            onLosses={setLosses}
            lock={!!room?.view}
            side={side}
            onSide={setSide}
            layer={layerId}
            onPlace={placeUnit}
            onRemove={remove}
            open={drawer === "r"}
            onClose={() => setDrawer(null)}
            shut={shut.r}
            tab={panelTab}
            onTab={pickTab}
            onLicense={() => setLicense(true)}
            editor={
              selGroup && selGroup > 0 ? (
                <GroupEditor
                  num={selGroup}
                  name={names[selGroup] ?? ""}
                  members={objects.filter((o) => o.g === selGroup)}
                  lines={draws.filter((d) => d.g === selGroup)}
                  used={[...new Set([...squadNums, ...mapNums])].filter((g) => g !== selGroup)}
                  onName={(v) => {
                    hist.soft();
                    editNames((m) => (m[selGroup] = v));
                  }}
                  onNum={renumber}
                  onDrop={dropMember}
                  onUngroup={toggleGroup}
                  onDelete={() => askRemove([...selAll])}
                />
              ) : null
            }
          />
          <StreamBox
            sidebarOpen={drawer === "r" || !shut.r}
            phone={narrow}
            covered={drawer !== null}
          />
          <Layers {...layerProps} />
          <div className="layer-chip">{layerPick()}</div>
          {mortar && (
            <Notebook
              calc={calc}
              crews={crews}
              onArm={() => matchMedia(PHONE).matches && setBook(false)}
              open={narrow ? book : !shut.r}
              sel={calcSel}
              focus={calcFocus}
              onOpen={openBook}
              onSel={setCalcSel}
              onFocused={calcFocused}
              onHot={setCalcHot}
              onProfile={openProfile}
            />
          )}
        </div>
        {pend && (
          <SaveDialog
            text={
              own
                ? tr("На карте {map} есть изменения, которых нет в тактике {name}.", {
                    map: map.name,
                    name: own.name,
                  })
                : tr("План на карте {map} не сохранён. Не сохранишь, карта очистится.", {
                    map: map.name,
                  })
            }
            named={!!own}
            busy={saving}
            onSave={saveGo}
            onDrop={dropGo}
            onCancel={() => setPend(null)}
          />
        )}
        {me && draftsOpen && (
          <Drafts
            owner={owner}
            onClose={() => setDraftsOpen(false)}
            onLoad={(plan) => {
              if (apply(plan)) {
                setTac(null);
                setSel([]);
                flash(tr("Черновик восстановлен"));
              }
            }}
          />
        )}
        {desk && (
          <Suspense fallback={null}>
            <TicketAdmin
              start={desk.id}
              onClose={() => {
                setDesk(null);
                checkDesk(true);
              }}
              onDone={flash}
            />
          </Suspense>
        )}
        {organizationManager && me && (
          <Organizations me={me} onClose={() => setOrganizationManager(false)} />
        )}
        {stats && (
          <Suspense fallback={null}>
            <Stats onClose={closeStats} />
          </Suspense>
        )}
        {ukEditor && (
          <Suspense fallback={null}>
            <UkEditor onClose={closeUk} onDone={flash} />
          </Suspense>
        )}
        {mine && (
          <Suspense fallback={null}>
            <MyReports
              onClose={() => setMine(false)}
              onNew={() => {
                setMine(false);
                setReporting(true);
              }}
            />
          </Suspense>
        )}
        {reporting && (
          <Suspense fallback={null}>
            <Report
              canShare={!!me}
              info={() => ({
                map: map.name,
                layer: layerId,
                build: BUILD_TAG,
                ...diagnose(),
              })}
              plan={snapshot}
              onClose={() => setReporting(false)}
              onDone={(m) => {
                flash(m);
                checkDesk(true);
              }}
            />
          </Suspense>
        )}
        {confirming && (
          <ConfirmDialog
            title={tr("Очистить карту?")}
            text={undoText(
              gunList.length || markList.length
                ? tr(
                    "Все фазы, объекты, линии, орудия и цели на карте {map} будут удалены. Отменить можно через Ctrl+Z.",
                    { map: map.name },
                  )
                : phs.length > 1
                  ? tr(
                      "С карты {map} будут удалены все фазы ({c}) со всеми объектами и линиями. Отменить можно через Ctrl+Z.",
                      { map: map.name, c: phs.length },
                    )
                  : tr(
                      "С карты {map} будут удалены все объекты: {o}, линии: {d}. Отменить можно через Ctrl+Z.",
                      { map: map.name, o: objects.length, d: draws.length },
                    ),
            )}
            confirm={tr("Очистить")}
            onConfirm={clear}
            onCancel={closeConfirm}
          />
        )}
        {toDelete && (
          <ConfirmDialog
            title={tr("Удалить выделенное?")}
            text={undoText(
              tr("Будут удалены элементы: {n}. Отменить можно через Ctrl+Z.", {
                n: toDelete.length,
              }),
            )}
            confirm={tr("Удалить")}
            onConfirm={() => {
              removeMany(toDelete);
              setToDelete(null);
            }}
            onCancel={closeDelete}
          />
        )}
        {offer && <OverlayOffer connected={connected} onClose={() => setOffer(false)} />}
        {keys && (
          <KeysDialog
            sections={keySections}
            hints={hints}
            onHints={showHints}
            onClose={() => setKeys(false)}
            onTour={() => {
              setKeys(false);
              setTour(true);
            }}
            onReport={() => {
              setKeys(false);
              setReporting(true);
            }}
            onMine={() => {
              setKeys(false);
              setMine(true);
            }}
            onCredits={() => {
              setKeys(false);
              setCredits(true);
            }}
          />
        )}
        <Suspense fallback={null}>
          {credits && (
            <Credits
              onClose={() => setCredits(false)}
              onLicense={() => {
                setCredits(false);
                setLicense(true);
              }}
            />
          )}
          {license && <LicenseDialog onClose={() => setLicense(false)} />}
          {tour && !notFound && (
            <Tour phone={TOUCH || matchMedia(PHONE).matches} onClose={endTour} />
          )}
        </Suspense>
      </div>
      {notFound && <NotFoundView onHome={goHome} />}
    </LabelsCtx.Provider>
  );
}
