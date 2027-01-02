import { line, settle, spearhead, type Spot } from "./formations";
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
  type SetStateAction,
  type WheelEvent,
} from "react";
import NotFoundView from "./components/NotFoundView";
import StreamBox from "./components/StreamBox";
import ConfirmDialog from "./components/ConfirmDialog";
import SaveDialog from "./components/SaveDialog";
import GroupEditor from "./components/GroupEditor";
import Dropdown from "./components/Dropdown";
import GuestInvite from "./components/GuestInvite";
import Invites from "./components/Invites";
import { pathLen, turnPts, type Drawing, type Stroke } from "./drawings";
import { MOVES, type MoveClass } from "./speeds";
import GameMap from "./components/GameMap";
import Navigator from "./components/Navigator";
import Palette from "./components/Palette";
import KeysDialog, { type KeySection } from "./components/KeysDialog";
import { HintRows, Keys, plain } from "./components/Keys";
import { MOUSE, MOUSE_ALL, TAPS, TAPS_ALL } from "./hints";
import Layers, { LayersBody } from "./components/Layers";
import Drafts from "./components/Drafts";
import { copyLater } from "./copy";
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
import { advance, click, countFrom, randomized, release } from "./map/solver";
import borders from "./data/borders.json";
import {
  decodeShare,
  encodeShare,
  loadLocal,
  mainCode,
  mainOf,
  saveLocal,
  type Shared,
} from "./save";
import { login, type Me } from "./auth";
import { readSiteLink } from "./siteLink";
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
import { cmdChoices, type Zone } from "./cmd";
import CalcLayer from "./components/CalcLayer";
import ModeSwitch from "./components/ModeSwitch";
import Notebook, { CalcStrip } from "./components/Notebook";
import Profile from "./components/Profile";
import { graphGun, gunWeapon, legacy, profileFor, useCalc, type Gun, type Mark } from "./calc";
import { follow, stand, START } from "./screen/follow";
import type { Reading } from "./screen/read";
import type { Layer } from "./screen/types";
import { useScreen } from "./screen/useScreen";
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
import { localFault, type Fault } from "./localAccess";
import { PHONE, TOUCH, undoText } from "./touch";
import { isTyping } from "./typing";
import { trail, useTrail } from "./trail";
import { useDeskNotices } from "./deskNotices";
import { useNotices } from "./notices";
import Toast from "./components/Toast";
import ToolSettings from "./components/ToolSettings";
import { useToolPrefs } from "./toolPrefs";
import { useToast } from "./useToast";
import UpdateBar from "./components/UpdateBar";

import { isBool, oneOf, readPref, usePref, writePref } from "./prefs";

const isMoves = (v: unknown): v is MoveClass[] =>
  Array.isArray(v) && v.every((m) => MOVES.some((x) => x.id === m));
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
const ORG_LINK = /^#organization=[\da-f-]{36}$/;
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
const keep = () => {};
const TIPS = TOUCH ? TAPS : MOUSE;
const TIPS_ALL = TOUCH ? TAPS_ALL : MOUSE_ALL;
const noKey = (s: string) => (TOUCH ? s.replace(/ \(G\)$/, "") : s);
const ROTATE_STEP = 15;
const MAP_OPTIONS = MAPS.map((m) => ({ value: m.id, label: m.name }));
const firstLayer = (id: string) => mapsInfo[id]?.layers[0]?.id ?? "";
const layerOf = (map: string, id: string) => mapsInfo[map]?.layers.find((l) => l.id === id);
const opening = (map: string, id: string) => {
  const layer = layerOf(map, id);
  return layer?.mode === "Invasion" ? advance(layer, [], 0) : [];
};
const BORDERS = borders as unknown as Record<string, [number, number][]>;
const hasMap = (id?: string) => !!id && MAPS.some((m) => m.id === id);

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
  const ignoreNavigationClick = useCallback(() => {}, []);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [navigatorPanel, setNavigatorPanel] = useState<HTMLDivElement | null>(null);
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
    ORG_LINK.test(location.hash),
  );
  useEffect(() => {
    const check = () => {
      if (ORG_LINK.test(location.hash)) setOrganizationManager(true);
    };
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  const closeOrganizations = useCallback(() => {
    setOrganizationManager(false);
    if (ORG_LINK.test(location.hash))
      history.replaceState(null, "", location.pathname + location.search);
  }, []);
  const [desk, setDesk] = useState<{ id?: number } | null>(null);
  const [stats, setStats] = useState(false);
  const closeStats = useCallback(() => setStats(false), []);
  const [ukEditor, setUkEditor] = useState(false);
  const closeUk = useCallback(() => setUkEditor(false), []);
  const [layerId, setLayerId] = useState(
    init?.layerId ?? firstLayer(hasMap(init?.mapId) ? init!.mapId : MAPS[0].id),
  );
  const [picked, setPicked] = useState<number[]>(init?.picked ?? []);
  const [hexOwn, setHexOwn] = useState<Record<string, number>>(() => owners(init?.own));
  const [main, setMain] = useState<0 | 1 | null>(init?.us ?? null);
  const us = main ?? 0;
  const [teams, setTeams] = useState<Teams>(init?.teams ?? NO_TEAMS);
  const [losses, setLosses] = useState<Loss[]>(init?.losses ?? []);
  const [gnames, setGnames] = useState<Record<string, Record<number, string>>>(init?.gnames ?? {});
  const prefs = useToolPrefs();
  const { cmdAbility, cmdSize, fireMode, fireColor, fireSize, fireAngle, brushColor, brushWidth } =
    prefs;
  const [zones, setZones] = useState<Record<string, Zone[]>>(init?.zones ?? {});
  const [notebook] = useState(() => readNotebook(owner, init) ?? legacy());
  const [guns, setGuns] = useState<Record<string, Gun[]>>(notebook.guns);
  const [marks, setMarks] = useState<Record<string, Mark[]>>(notebook.marks);
  const [gcols, setGcols] = useState<Record<string, Record<number, string>>>(init?.gcols ?? {});
  const [phases, setPhases] = useState<Record<string, Phase[]>>(init?.phases ?? {});
  const [curPh, setCurPh] = useState<Record<string, string>>(init?.phase ?? {});
  const { toast, closeToast, flash } = useToast();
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
  const [overlay, setOverlay] = usePref("overlay", false, isBool);
  const [fault, setFault] = useState<Fault | null>(null);
  const linkOverlay = (on: boolean) => {
    setFault(null);
    setConnected(false);
    setOverlay(on);
  };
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
    if (!overlay) return;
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
    overlay,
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
              u: mainCode(main),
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
      main,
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
    setMain(mainOf(s.u));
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
      if (key === "u") setMain(mainOf(v));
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
    setMain(data.side);
    setPicked(nums(data.picked));
  });
  useEffect(() => {
    if (!overlay) return;
    let stream: EventSource | undefined;
    let retry: number | undefined;
    let reached = false;
    let over = false;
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
        setFault("silent");
        return;
      }
      stream.onopen = () => {
        reached = true;
        setFault(null);
        resume();
      };
      stream.addEventListener("resume", resume);
      stream.addEventListener("standby", () => setConnected(false));
      stream.onmessage = (event) => receivePoints(event);
      stream.onerror = () => {
        close();
        setConnected(false);
        retry = window.setTimeout(connect, 10000);
        localFault().then((why) => {
          if (over) return;
          const quiet = why === "silent" || (reached && why === "again");
          setFault(quiet ? "silent" : why);
          if (!quiet) setOverlay(false);
        });
      };
    };
    connect();
    window.addEventListener("pagehide", close);
    window.addEventListener("pageshow", connect);
    window.addEventListener("focus", connect);
    return () => {
      over = true;
      close();
      window.removeEventListener("pagehide", close);
      window.removeEventListener("pageshow", connect);
      window.removeEventListener("focus", connect);
    };
  }, [overlay, overlayId, setOverlay]);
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

  const { waiting, checkDesk } = useDeskNotices(!!me?.staff, flash);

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
        us: main,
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
    main,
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

  const drawnOn = (m: string) => {
    const list = phases[m] ?? FIRST;
    const f = list.map((p) => ({
      n: p.name,
      o: plans[planKey(m, p.id)] ?? EMPTY,
      d: lines[planKey(m, p.id)] ?? NO_LINES,
    }));
    const some =
      list.length > 1 ||
      [f[0].o, f[0].d, zones[m], guns[m], marks[m]].some((items) => items?.length);
    if (!some) return null;
    return planSig({
      v: 1,
      m,
      l: "",
      u: 0,
      p: [],
      o: f[0].o,
      d: f[0].d,
      f: list.length > 1 ? f : undefined,
      gn: gnames[m],
      gc: gcols[m],
      z: zones[m],
      mg: guns[m],
      mt: marks[m],
    });
  };
  const apply = useCallback((s: Shared) => {
    if (!s || !hasMap(s.m)) return false;
    setRoom(null);
    setMapId(s.m);
    setLayerId(mapsInfo[s.m]?.layers.some((l) => l.id === s.l) ? s.l : firstLayer(s.m));
    setMain(mainOf(s.u));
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

  const linked = useRef(false);
  const arrived = useRef<string | null>(null);
  const [incoming, setIncoming] = useState<Shared | null>(null);
  const closeIncoming = useCallback(() => setIncoming(null), []);
  const takePlan = (s: Shared) => {
    linked.current = true;
    arrived.current = planSig({ ...s, t: undefined });
    setIncoming(null);
    flash(apply(s) ? tr("План загружен из ссылки") : tr("Ссылка повреждена"));
  };
  const [linkDown, setLinkDown] = useState(false);
  const [linkTry, setLinkTry] = useState(0);
  const dropLink = useCallback(() => {
    history.replaceState(null, "", location.pathname + location.search);
    window.setTimeout(() => window.dispatchEvent(new Event("overlay-connected")), 100);
  }, []);
  const openPlan = useEffectEvent((s: Shared) => {
    const own = hasMap(s.m) ? drawnOn(s.m) : null;
    if (!room && own && own !== planSig({ ...s, t: undefined })) setIncoming(s);
    else takePlan(s);
  });
  useEffect(() => {
    let alive = true;
    const open = () => {
      const { hash } = location;
      const long = hash.match(/^#p=(.+)$/);
      const short = hash.match(/^#s=([\w-]+)$/);
      if (!long && !short) return;
      const load: Promise<Shared | "gone" | "down" | null> = long
        ? decodeShare(long[1])
        : getShare(short![1]).then(
            (r) => r.plan,
            (e: Error) => (e.message === "404" ? "gone" : e.message === "400" ? null : "down"),
          );
      load.then((s) => {
        if (!alive || location.hash !== hash) return;
        setLinkDown(s === "down");
        if (s === "down") return;
        dropLink();
        if (s === "gone") flash(tr("Ссылка устарела"));
        else if (s) openPlan(s);
        else flash(tr("Ссылка повреждена"));
      });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => {
      alive = false;
      window.removeEventListener("hashchange", open);
    };
  }, [flash, dropLink, linkTry]);

  const openSiteLink = useEffectEvent(() => {
    if (!/^#layer=/.test(location.hash)) return;
    const link = readSiteLink(location.hash);
    history.replaceState(null, "", location.pathname + location.search);
    if (!link) return flash(tr("Такого слоя нет"));
    setRoom(null);
    linked.current = true;
    const moved = link.map !== mapId || link.layer !== layerId;
    if (moved) {
      setMapId(link.map);
      setLayerId(link.layer);
      setPicked(opening(link.map, link.layer));
      setHexOwn({});
      setSel([]);
    }
    const turned = !moved && link.sided && link.us !== us;
    if (moved || turned) setMain(link.sided ? link.us : null);
    setTeams((prev) => {
      const now = turned ? { blue: prev.red, red: prev.blue } : prev;
      return fitTeamsToLayer(link.layer, link.team ? { ...now, blue: link.team } : now, link.us);
    });
    if (!link.team) return;
    pickTab("teams");
    if (!link.team.faction) flash(tr("Этой деки на слое нет"));
  });
  useEffect(() => {
    openSiteLink();
    const onHash = () => openSiteLink();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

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
      u: mainCode(main),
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
      main,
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

  const previousDraft = useRef<{ map: string; value: string; drawn: string } | null>(null);
  useEffect(() => {
    if (!me) return;
    const plan = snapshot();
    const value = JSON.stringify(plan);
    const drawn = planSig({ ...plan, t: undefined });
    const prev = previousDraft.current;
    previousDraft.current = { map: mapId, value, drawn };
    if (room || !prev || prev.map !== mapId || prev.value === value) return;
    if (linked.current && (prev.drawn === drawn || arrived.current === drawn)) return;
    linked.current = false;
    if (blank && !picked.length && !Object.keys(hexOwn).length) return;
    if (!storeDraft(owner, plan)) storageFailed();
  }, [snapshot, mapId, room, blank, picked, hexOwn, owner, me]);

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

  const seen = useRef(START);
  const [other, setOther] = useState<Layer | null>(null);
  const [spot, setSpot] = useState<"wait" | "blind" | "rough" | "exact">("wait");
  const [seenGun, setSeenGun] = useState<string | null>(null);
  const seenHere = gunList.some((g) => g.id === seenGun);
  const wanted = useRef<Layer | null>(null);
  const onSeen = (r: Reading | null) => {
    if (room?.view) return;
    const { memory, act } = follow(seen.current, r, mapId, seenHere);
    const fresh = memory.last !== seen.current.last;
    seen.current = memory;
    if (r) setOther(act.do === "open" ? { map: act.map, layer: act.layer } : null);
    if (r && !memory.layer) setSpot("blind");
    else if (r && fresh && !memory.last) setSpot("wait");
    else if (r) setSpot((s) => (s === "blind" ? "wait" : s));
    if (act.do !== "put") return;
    const to = stand(
      gunList,
      { at: act.at, rough: act.rough, icon: r!.icon, cell: r!.cell },
      { claimed: calc.claim, followed: seenGun, crews, me: me?.id, kind: calc.kind },
    );
    if (to.set) hist.join();
    setSeenGun(calc.settle(to));
    setSpot(act.rough ? "rough" : "exact");
  };
  const screen = useScreen(onSeen, () => flash(tr("Не получилось следить за игрой")));
  const placed = spot === "rough" || spot === "exact";
  const watch = {
    on: screen.on,
    state: room?.view ? ("view" as const) : placed && !seenHere ? ("wait" as const) : spot,
    other:
      other && other.map !== mapId
        ? {
            ...other,
            name:
              other.layer?.replaceAll("_", " ") ?? MAPS.find((m) => m.id === other.map)?.name ?? "",
          }
        : null,
    start: () => {
      seen.current = START;
      setSeenGun(null);
      setOther(null);
      setSpot("wait");
      void screen.start();
    },
    stop: screen.stop,
    open: () => {
      if (!other) return;
      wanted.current = other;
      goMap(other.map);
    },
  };

  const share = async () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const plan = snapshot();
    const link = async () => {
      const short = me
        ? await addShare(plan).then(
            (r) => r.id,
            () => null,
          )
        : null;
      return short ? `${base}#s=${short}` : `${base}#p=${await encodeShare(plan)}`;
    };
    if (await copyLater(link())) flash(tr("Ссылка скопирована"));
  };

  const chMap = (id: string) => {
    setRoom(null);
    setMapId(id);
    setLayerId(firstLayer(id));
    setTeams((prev) => fitTeamsToLayer(firstLayer(id), prev, 0));
    setPicked(opening(id, firstLayer(id)));
    setHexOwn({});
    setMain(null);
    setSel([]);
  };
  const chLayer = (id: string) => {
    const side = layerOf(mapId, id)?.mode === "RAAS" ? null : main;
    setLayerId(id);
    setPicked(opening(mapId, id));
    setHexOwn({});
    setMain(side);
    setTeams((prev) => {
      const flip = side === null && us === 1;
      return fitTeamsToLayer(id, flip ? { blue: prev.red, red: prev.blue } : prev, side ?? 0);
    });
  };
  const openWanted = useEffectEvent(() => {
    const w = wanted.current;
    wanted.current = null;
    if (w?.map === mapId && w.layer) chLayer(w.layer);
  });
  useEffect(() => openWanted(), [mapId]);
  const resetPts = () => {
    setHexOwn({});
    if (layer?.mode === "RAAS") return setPicked(advance(layer, [], us));
    setPicked(opening(mapId, layerId));
    setMain(0);
  };
  const toggle = useCallback(
    (i: number) => {
      if (layer) setPicked((prev) => click(layer, prev, countFrom(layer, us), i));
    },
    [layer, us],
  );
  const dropPoint = useCallback(
    (i: number) => {
      if (layer) setPicked((prev) => release(layer, prev, countFrom(layer, us), i));
    },
    [layer, us],
  );
  const pickMain = useCallback(
    (i: 0 | 1) => {
      if (i !== us) {
        setTeams((prev) => ({ blue: prev.red, red: prev.blue }));
      }
      setMain(i);
      if (!layer || !randomized(layer)) return;
      if (layer.mode === "Invasion" && i !== us) return;
      setPicked(advance(layer, [], countFrom(layer, i)));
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
          key={`${layer.id}-${us}-${deckTeams.blue.faction}-${deckTeams.red.faction}`}
          points={data.points}
          layer={layer}
          picked={picked}
          us={layer.mode === "RAAS" ? main : us}
          own={hexOwn}
          onHex={tool === "pan" ? flipHex : undefined}
          onToggle={toggle}
          onDrop={dropPoint}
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
      main,
      us,
      hexOwn,
      tool,
      flipHex,
      toggle,
      dropPoint,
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
  const arrange = (units: Placed[], shape: Spot[], soft: boolean) => {
    const pos = new Map(settle(units, shape, map.width, map.height).map((p) => [p.id, p]));
    if (soft) hist.soft();
    edit((list) =>
      list.map((o) => {
        const p = pos.get(o.id);
        return p ? { ...o, x: p.x, y: p.y } : o;
      }),
    );
    setSel(shape.map((p) => p.id));
  };
  const lineUpSquad = (n: number, step = 15, bendAfter = 0, bendDir: 1 | -1 = 1, soft = false) => {
    const inf = objects.filter((o) => o.g === n && objectInfo(o.type).group === "infantry");
    if (inf.length < 2) {
      if (!soft) flash(tr("В отряде нужно минимум 2 пехотинца"));
      return;
    }
    arrange(inf, line(inf, step, bendAfter, bendDir), soft);
  };
  const spearheadSquad = (n: number, step = 20, byClass = true, soft = false) => {
    const veh = objects.filter((o) => o.g === n && isGroundVehicle(o.type));
    const inf = objects.filter((o) => o.g === n && objectInfo(o.type).group === "infantry");
    const all = [...veh, ...inf];
    if (veh.length < 1 || all.length < 2) {
      if (!soft) {
        flash(tr("В отряде нужна минимум 1 техника и ещё хотя бы 1 юнит"));
      }
      return;
    }
    arrange(all, spearhead(veh, inf, step, byClass), soft);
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
    setNavigatorOpen(false);
    const same = tool === "place" && type === selected;
    setSelected(same ? null : type);
    setPlaceName(undefined);
    setTool(same ? "pan" : "place");
    setDrawer(null);
  };
  const placeUnit = (type: string, s: Side, name: string) => {
    setNavigatorOpen(false);
    setSide(s);
    setSelected(type);
    setPlaceName(name);
    setTool("place");
    setDrawer(null);
  };
  const chTool = (t: ToolId) => {
    setNavigatorOpen(false);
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
        setNavigatorOpen(false);
        setArmed(null);
        setTool((t) => (t === "calc" ? t : "pan"));
        setSel([]);
      }
      if (e.key === "?" && !isTyping(e.target)) setKeys(true);
    };
    const onContextMenu = (e: MouseEvent) => {
      if (!isTyping(e.target)) e.preventDefault();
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
      if (isTyping(e.target)) return;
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

  const settings = ["arrow", "route", "cmd", "fire", "brush"].includes(tool) ? (
    <ToolSettings
      tool={tool}
      prefs={prefs}
      mvs={mvs}
      onMvs={setMvs}
      cmdPick={cmdPick}
      teams={teams}
    />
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
        <div className={mortar ? "main mortar" : navigatorOpen ? "main navigating" : "main"}>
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
            data-tool={navigatorOpen ? "navigate" : tool}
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
              selBar={narrow || navigatorOpen ? null : selBar}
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
              dim={mortar || navigatorOpen}
              onCursor={setCursor}
              onClick={navigatorOpen ? ignoreNavigationClick : place}
              onMove={move}
              onMoveGroup={moveGroup}
              dragIds={dragIds}
              onRotate={setAngle}
              onRemove={mortar || navigatorOpen ? keep : removeObj}
              onSelect={select}
              onHover={hover}
              onDraw={addLine}
              onStroke={room ? sendStroke : undefined}
              zones={zoneList}
              cmdAbility={ability}
              onAddZone={addZone}
              onRemoveZone={mortar || navigatorOpen ? keep : removeZone}
              onEditZone={editZone}
              fireMode={fireMode}
              fireColor={fireColor}
              onRemoveDrawing={mortar || navigatorOpen ? keep : remove}
              onEditDrawing={editLine}
              onMoveDrawing={moveLine}
              onErase={eraseAt}
            >
              {ptsLayer}
              {navigatorOpen && navigatorPanel && (
                <Navigator
                  key={layerId}
                  map={map}
                  border={border}
                  panel={navigatorPanel}
                  teams={deckTeams}
                  us={us}
                  mains={layer?.mains}
                />
              )}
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
          {navigatorOpen && (
            <div
              className="navigator-panel"
              data-inspector={!narrow && !shut.r}
              ref={setNavigatorPanel}
            />
          )}
          <UpdateBar />
          {toast && <Toast key={toast.key} t={toast} onClose={closeToast} />}
          {!me && <GuestInvite />}
          {me && (
            <Invites
              live={room?.id ?? null}
              flash={flash}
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
            {hints && !navigatorOpen && (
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
                navigator={navigatorOpen}
                onNavigator={() => {
                  setTool("pan");
                  closeProfile();
                  setDrawer(null);
                  setNavigatorOpen(true);
                }}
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
              watch={me?.watch ? watch : null}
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
            onCancel={() => {
              wanted.current = null;
              setPend(null);
            }}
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
        {organizationManager && me && <Organizations me={me} onClose={closeOrganizations} />}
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
        {incoming && (
          <ConfirmDialog
            title={tr("Открыть план из ссылки?")}
            text={tr("На карте {map} уже есть твой план. План из ссылки его заменит.", {
              map: MAPS.find((m) => m.id === incoming.m)!.name,
            })}
            confirm={tr("Открыть")}
            onConfirm={() => takePlan(incoming)}
            onCancel={closeIncoming}
          />
        )}
        {linkDown && (
          <ConfirmDialog
            title={tr("План по ссылке не загрузился")}
            text={tr("Сайт не ответил. Сама ссылка цела, попробуй ещё раз.")}
            confirm={tr("Повторить")}
            onConfirm={() => {
              setLinkDown(false);
              setLinkTry((n) => n + 1);
            }}
            onCancel={() => {
              setLinkDown(false);
              dropLink();
            }}
          />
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
        {offer && (
          <OverlayOffer
            connected={connected}
            on={overlay}
            fault={fault}
            onLink={linkOverlay}
            onClose={() => setOffer(false)}
          />
        )}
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
