import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { avatar, login, type Me } from "../auth";
import { copyLater } from "../copy";
import { locale, tr, when } from "../i18n";
import { MAPS } from "../map/maps";
import type { Shared } from "../save";
import { undoText } from "../touch";
import {
  cancelInvite,
  inviteUser,
  dropLink,
  makeLink,
  addTactic,
  delEditor,
  delTactic,
  editTactic,
  getTactic,
  getUsage,
  getOrganizations,
  listTactics,
  listTrash,
  listUsers,
  organizationMembers,
  listVersions,
  restoreTactic,
  restoreVersion,
  type Person,
  type Scope,
  type Tactic,
  type Version,
  type Vis,
} from "../tactics";
import ConfirmDialog from "./ConfirmDialog";
import { isBool, oneOf, usePref } from "../prefs";
import thumbs from "virtual:thumbs";
import Dropdown from "./Dropdown";
import TacticsGuide from "./TacticsGuide";
import {
  CopyIcon,
  EyeIcon,
  GlobeIcon,
  HelpIcon,
  HistoryIcon,
  KeyIcon,
  LinkIcon,
  LockIcon,
  LogOutIcon,
  MapIcon,
  MoreIcon,
  PencilIcon,
  PlusIcon,
  SaveIcon,
  ShieldIcon,
  TrashIcon,
  UsersIcon,
} from "./Icons";

function Item({
  icon,
  label,
  hint,
  danger,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button className={danger ? "tac-item ic-red" : "tac-item"} onClick={onClick}>
      {icon}
      <span>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
    </button>
  );
}

const VIS: { id: Vis; icon: ReactNode; name: string; hint: string }[] = [
  {
    id: "private",
    icon: <LockIcon />,
    name: tr("Только я и редакторы"),
    hint: tr("Больше её никто не видит"),
  },
  {
    id: "clan",
    icon: <ShieldIcon />,
    name: tr("Клан"),
    hint: tr("Видят все, у кого есть клановая роль"),
  },
  {
    id: "public",
    icon: <GlobeIcon />,
    name: tr("Все"),
    hint: tr("Видят все, кто вошёл на сайт, и могут смотреть онлайн"),
  },
];

const visName = (v: Vis) => VIS.find((x) => x.id === v)?.name ?? v;
const layerName = (id: string) => id.split("_").slice(1).join(" ") || id;

const initials = (name: string) =>
  name
    .replace(/^\[[^\]]*\]\s*/, "")
    .slice(0, 2)
    .toUpperCase();

function Ava({ id, name, pic }: { id: string | null; name: string; pic?: string | null }) {
  const [bad, setBad] = useState(false);
  if (!id || bad) return <i className="tac-ava">{initials(name)}</i>;
  return (
    <img
      className="tac-ava"
      src={avatar({ id, avatar: pic ?? null })}
      alt=""
      onError={() => setBad(true)}
    />
  );
}

type Props = {
  me: Me | null;
  map: string;
  empty: boolean;
  cur: string | null;
  snapshot: () => Shared;
  onLoad: (s: Shared) => boolean;
  onNew: () => void;
  onName: (map: string, name: string, id: string) => void;
  flash: (text: string) => void;
  live: string | null;
  onLive: (t: Tactic, view: boolean) => void;
};

type Ask = { title: string; text: string; confirm: string; run: () => void };

const ERR: Record<string, string> = {
  "404": tr("Не найдено, обнови список"),
  bad: tr("Тактика повреждена"),
  "413": tr("План слишком большой"),
  "429": tr("Слишком часто, подожди минуту"),
  "507": tr("Библиотека заполнена"),
  quota: tr("Место закончилось: удали старые тактики или ссылки"),
  "author quota": tr("У автора тактики закончилось место"),
};

const size = (b: number) =>
  b < 2 ** 20
    ? `${Math.max(1, Math.round(b / 1024))} ${tr("КБ")}`
    : `${(b / 2 ** 20).toFixed(b < 10 * 2 ** 20 ? 1 : 0)} ${tr("МБ")}`;

const date = (t: number) =>
  new Date(t).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
  });

export default function Tactics({
  me,
  map,
  empty,
  cur,
  snapshot,
  onLoad,
  onNew,
  onName,
  flash,
  live,
  onLive,
}: Props) {
  const inClan = !!me?.clan;
  const [list, setList] = useState<Tactic[] | "err" | null>(null);
  const [tick, setTick] = useState(0);
  const [name, setName] = useState("");
  const [edit, setEdit] = useState<{ id: string; name: string; was: string } | null>(null);
  const renaming = useRef<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [guide, setGuide] = useState(false);
  const [users, setUsers] = useState<Person[]>([]);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = usePref<Scope>(
    "scope",
    me ? "mine" : "public",
    oneOf("mine", "clan", "public"),
  );
  const [orgData, setOrgData] = useState<Awaited<ReturnType<typeof getOrganizations>>>();
  const [organization, setOrganization] = useState("");
  const [orgError, setOrgError] = useState(false);
  const [newTacticOrganization, setNewTacticOrganization] = useState("*");
  const orgChoices = orgData?.organizations;
  const saveOrganization =
    newTacticOrganization === "*"
      ? ""
      : (orgChoices?.find((org) => org.id === newTacticOrganization)?.id ?? "");
  const orgLibrary = organization === "*";
  const visibleTactics =
    Array.isArray(list) && orgLibrary && saveOrganization
      ? list.filter(
          (tactic) =>
            (tactic.organization ?? (tactic.vis === "clan" ? "clan" : "")) === saveOrganization,
        )
      : list;
  const [bin, setBin] = useState(false);
  const scope: Scope | "trash" = bin ? "trash" : kept;
  const setScope = (s: Scope | "trash") => {
    setBin(s === "trash");
    if (s !== "trash") setKept(s);
  };
  const [all, setAll] = usePref("allMaps", false, isBool);
  const [home, setHome] = useState(true);
  const [hist, setHist] = useState<{
    id: string;
    list: Version[] | null;
  } | null>(null);
  const pop = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setAsk(null), []);

  const curScope: Scope | "trash" = !me ? "public" : scope === "clan" && !inClan ? "mine" : scope;

  useEffect(() => {
    if (!me) return;
    let active = true;
    void getOrganizations().then(
      (data) => {
        if (active) {
          setOrgData(data);
          setOrgError(false);
        }
      },
      () => {
        if (active) setOrgError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [me, tick]);

  const [use, setUse] = useState<{ used: number; quota: number; tactics: number } | null>(null);
  useEffect(() => {
    if (!me) return;
    let alive = true;
    getUsage().then(
      (u) => alive && setUse(u),
      () => alive && setUse(null),
    );
    return () => {
      alive = false;
    };
  }, [me, tick]);

  useEffect(() => {
    if (!me || home || (organization && (!orgLibrary || !orgChoices))) return;
    let alive = true;
    const m = all ? "" : map;
    const request =
      curScope === "trash"
        ? listTrash(m)
        : orgLibrary && orgChoices
          ? Promise.all(
              orgChoices.map((org) =>
                org.id === "clan" ? listTactics(m, "clan") : listTactics(m, "mine", org.id),
              ),
            ).then((lists) => lists.flat().sort((a, b) => b.updated - a.updated))
          : listTactics(m, curScope, organization || undefined);
    request.then(
      (l) => alive && setList(l),
      () => alive && setList("err"),
    );
    return () => {
      alive = false;
    };
  }, [me, map, tick, curScope, all, organization, orgChoices, home, orgLibrary]);

  useEffect(() => {
    if (!me) return;
    const again = () => {
      if (document.visibilityState === "visible") setTick((t) => t + 1);
    };
    const timer = setInterval(again, 15000);
    window.addEventListener("focus", again);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", again);
    };
  }, [me]);

  useEffect(() => {
    if (!menu) return;
    const out = (e: MouseEvent) => {
      const n = e.target as Node;
      if (!pop.current?.contains(n) && !anchor.current?.contains(n)) setMenu(null);
    };
    const shut = (e: Event) => {
      if (e.type === "resize" || !pop.current?.contains(e.target as Node)) setMenu(null);
    };
    document.addEventListener("mousedown", out);
    document.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [menu]);

  useLayoutEffect(() => {
    const el = pop.current;
    if (!menu || !el || !anchor.current) return;
    const r = anchor.current.getBoundingClientRect();
    const h = el.offsetHeight;
    el.style.right = `${innerWidth - r.right}px`;
    el.style.top = `${r.bottom + 4 + h <= innerHeight ? r.bottom + 4 : Math.max(8, r.top - h - 4)}px`;
  }, [menu]);

  const teamOrganization = Array.isArray(list)
    ? list.find((t) => t.id === team)?.organization
    : null;
  useEffect(() => {
    if (!team) return;
    let active = true;
    setUsers([]);
    const query = teamOrganization
      ? organizationMembers(teamOrganization)
      : inClan
        ? listUsers()
        : null;
    if (query)
      void query.then(
        (people) => {
          if (active) setUsers(people);
        },
        () => {},
      );
    return () => {
      active = false;
    };
  }, [team, inClan, teamOrganization]);

  const run = async (
    job: () => Promise<unknown>,
    ok: string,
    forbidden: string,
    refresh = true,
  ) => {
    setBusy(true);
    setMenu(null);
    try {
      if ((await job()) !== false) flash(ok);
      if (refresh) setTick((t) => t + 1);
    } catch (e) {
      const c = (e as Error).message;
      flash(c === "403" ? forbidden : (ERR[c] ?? tr("Не получилось, попробуй ещё раз")));
    } finally {
      setBusy(false);
    }
  };

  const notYours = tr("Нет прав на эту тактику");
  const limit = use
    ? tr("Лимит: {n} тактик на человека", { n: use.tactics })
    : tr("Достигнут лимит тактик");

  const save = () => {
    const n = name.trim();
    if (!n || !me) return;
    if (orgLibrary && !saveOrganization) return;
    const clanOrg = orgLibrary && saveOrganization === "clan";
    const v: Vis =
      clanOrg || curScope === "clan" ? "clan" : curScope === "public" ? "public" : "private";
    const orgId = orgLibrary ? saveOrganization : organization;
    run(
      async () => {
        const t = await addTactic(n, snapshot(), v, orgId && orgId !== "clan" ? orgId : undefined);
        onName(map, n, t.id);
        setName("");
      },
      tr("Тактика сохранена"),
      limit,
    );
  };

  const away = (t: Tactic) => t.map !== map;
  const mapName = (id: string) => MAPS.find((m) => m.id === id)?.name ?? id;

  const open = (t: Tactic) => {
    const go = () =>
      run(
        async () => {
          if (!onLoad((await getTactic(t.id)).plan)) throw new Error("bad");
          onName(t.map, t.name, t.id);
        },
        tr("Загружено: {name}", { name: t.name }),
        notYours,
        false,
      );
    if (away(t))
      setAsk({
        title: tr("Загрузить тактику?"),
        text: tr("Откроется карта {m}, расстановка на ней заменится тактикой {name}.", {
          m: mapName(t.map),
          name: t.name,
        }),
        confirm: tr("Загрузить"),
        run: go,
      });
    else if (empty) go();
    else
      setAsk({
        title: tr("Загрузить тактику?"),
        text: undoText(
          tr("Расстановка на этой карте заменится тактикой {name}. Отменить можно через Ctrl+Z.", {
            name: t.name,
          }),
        ),
        confirm: tr("Загрузить"),
        run: go,
      });
  };

  const setVis = (t: Tactic, vis: Vis) =>
    run(
      () => editTactic(t.id, { vis }),
      vis === "public"
        ? tr("Тактика теперь видна всем")
        : vis === "clan"
          ? tr("Тактика открыта для клана")
          : tr("Тактика снова только твоя"),
      notYours,
    );

  const copy = (t: Tactic) =>
    run(
      async () => {
        const plan = (await getTactic(t.id)).plan;
        await addTactic(`${t.name} (${tr("копия")})`.slice(0, 80), plan, "private");
      },
      tr("Копия сохранена в твои тактики"),
      limit,
    );

  const over = (t: Tactic) =>
    setAsk({
      title: empty ? tr("Очистить тактику?") : tr("Сохранить карту в тактику?"),
      text: empty
        ? tr(
            "На карте пусто. Тактика {name} станет пустой у всех, кто её откроет. Прошлую версию можно вернуть в «Истории версий».",
            { name: t.name },
          )
        : tr(
            "В тактику {name} запишется то, что сейчас на карте. Прошлую версию можно вернуть в «Истории версий».",
            {
              name: t.name,
            },
          ),
      confirm: empty ? tr("Очистить") : tr("Сохранить"),
      run: () =>
        run(
          async () => {
            await editTactic(t.id, { plan: snapshot() });
            onName(t.map, t.name, t.id);
          },
          empty ? tr("Тактика очищена") : tr("Тактика обновлена"),
          notYours,
        ),
    });

  const online = (t: Tactic, view = false) => {
    setMenu(null);
    if (empty && !away(t)) onLive(t, view);
    else
      setAsk({
        title: view ? tr("Смотреть онлайн?") : tr("Редактировать онлайн?"),
        text: away(t)
          ? tr("Откроется карта {m}, расстановка на ней заменится тактикой {name}.", {
              m: mapName(t.map),
              name: t.name,
            })
          : view
            ? tr(
                "Расстановка на этой карте заменится тактикой {name}, дальше ты видишь все правки вживую.",
                { name: t.name },
              )
            : tr(
                "Расстановка на этой карте заменится тактикой {name}, дальше все правки сразу видны остальным и сохраняются сами.",
                { name: t.name },
              ),
        confirm: view ? tr("Смотреть") : tr("Открыть онлайн"),
        run: () => onLive(t, view),
      });
  };

  const del = (t: Tactic) =>
    setAsk({
      title: tr("Удалить тактику?"),
      text: tr("Тактика {name} уйдёт в корзину, вернуть её можно 30 дней.", {
        name: t.name,
      }),
      confirm: tr("Удалить"),
      run: () => run(() => delTactic(t.id), tr("Тактика удалена"), notYours),
    });

  const stopRename = () => {
    renaming.current = null;
    setEdit(null);
  };
  const rename = () => {
    if (!edit || renaming.current !== edit.id) return;
    const n = edit.name.trim();
    stopRename();
    if (n && n !== edit.was)
      run(() => editTactic(edit.id, { name: n }), tr("Переименовано"), notYours);
  };

  const invite = (t: Tactic, user: string) =>
    run(() => inviteUser(t.id, user), tr("Приглашение отправлено"), notYours);
  const uninvite = (t: Tactic, user: string) =>
    run(() => cancelInvite(t.id, user), tr("Приглашение отменено"), notYours);
  const share = (t: Tactic) =>
    run(
      () => copyLater(makeLink(t.id).then(({ token }) => `${location.origin}/#invite=${token}`)),
      tr("Ссылка скопирована, она работает 24 часа"),
      notYours,
      false,
    );
  const unshare = (t: Tactic) =>
    run(
      () => dropLink(t.id),
      tr("Ссылка отключена, по ней больше никто не войдёт"),
      notYours,
      false,
    );
  const kick = (t: Tactic, user: string) =>
    run(() => delEditor(t.id, user), tr("Редактор убран"), notYours);
  const back = (t: Tactic) => run(() => restoreTactic(t.id), tr("Тактика восстановлена"), notYours);

  const history = (t: Tactic) => {
    setMenu(null);
    if (hist?.id === t.id) return setHist(null);
    setHist({ id: t.id, list: null });
    listVersions(t.id).then(
      (list) => setHist((h) => (h?.id === t.id ? { id: t.id, list } : h)),
      () => setHist(null),
    );
  };

  const revert = (t: Tactic, v: Version) =>
    setAsk({
      title: tr("Вернуть версию?"),
      text: tr("Тактика {name} станет такой, как была {at}. Текущая версия сохранится в истории.", {
        name: t.name,
        at: when(v.at),
      }),
      confirm: tr("Вернуть"),
      run: () => {
        setHist(null);
        run(() => restoreVersion(t.id, v.id), tr("Версия возвращена"), notYours);
      },
    });

  const leave = (t: Tactic) =>
    run(
      () => delEditor(t.id, me!.id),
      tr("Ты больше не редактор {name}", { name: t.name }),
      notYours,
    );

  const tabs: {
    id: Scope | "trash";
    label: string;
    hint: string;
    at: string;
  }[] = [
    {
      id: "mine",
      label: tr("Мои"),
      hint: tr("Только твои тактики"),
      at: "20% 25%",
    },
    {
      id: "public",
      label: tr("Публичные"),
      hint: tr("Видны всем, можно смотреть онлайн"),
      at: "30% 70%",
    },
    {
      id: "trash",
      label: tr("Корзина"),
      hint: tr("Удалённые, хранятся 30 дней"),
      at: "80% 80%",
    },
  ];
  const img = MAPS.find((m) => m.id === map)?.image;
  const pic = img && (thumbs[img] ?? img);
  const scopeTile = (t: (typeof tabs)[number]) => (
    <button
      key={t.id}
      className="tac-tile"
      style={{ "--pic": pic ? `url(${pic})` : "none", "--at": t.at } as CSSProperties}
      onClick={() => open_(t.id)}
    >
      <span className="tac-tile-name">{t.label}</span>
      <span className="tac-tile-hint">{t.hint}</span>
    </button>
  );
  const open_ = (id: Scope | "trash") => {
    setOrganization("");
    setScope(id);
    setList(null);
    setTick((t) => t + 1);
    setMenu(null);
    setHome(false);
  };
  const openOrganizations = () => {
    setScope("mine");
    setOrganization("*");
    setNewTacticOrganization("*");
    setList(null);
    setTick((t) => t + 1);
    setMenu(null);
    setHome(false);
  };
  const org = orgData?.organizations.find((org) => org.id === organization);
  const title =
    organization === "*"
      ? tr("Организации")
      : (org?.name ?? tabs.find((t) => t.id === curScope)?.label ?? tr("Публичные"));
  const help = (
    <>
      <button className="tac-guide-link" onClick={() => setGuide(true)}>
        <HelpIcon />
        {tr("Как работают тактики")}
      </button>
      {guide && <TacticsGuide onClose={() => setGuide(false)} />}
    </>
  );
  if (!me)
    return (
      <section className="tactics">
        <div className="tac-guest">
          <p className="muted">{tr("Войди через Discord, чтобы загружать и сохранять тактики.")}</p>
          <button className="discord" onClick={login}>
            {tr("Войти через Discord")}
          </button>
        </div>
        {help}
      </section>
    );
  if (home)
    return (
      <section className="tactics">
        <div className="tac-menu-tiles">
          {tabs.filter((t) => t.id !== "trash").map(scopeTile)}
          <button
            className="tac-tile"
            style={{ "--pic": pic ? `url(${pic})` : "none", "--at": "55% 55%" } as CSSProperties}
            onClick={openOrganizations}
          >
            <span className="tac-tile-name">{tr("Организации")}</span>
            <span className="tac-tile-hint">{tr("Все тактики организаций")}</span>
          </button>
          {tabs.filter((t) => t.id === "trash").map(scopeTile)}
        </div>
        {help}
      </section>
    );

  return (
    <section className="tactics">
      <div className="tac-scope">
        <button className="mv tac-back" title={tr("К разделам")} onClick={() => setHome(true)}>
          ‹
        </button>
        <b className="tac-title">{title}</b>
        {(!organization || orgLibrary) && (
          <button className={all ? "mv active tac-all" : "mv tac-all"} onClick={() => setAll(!all)}>
            {all ? "✓ " : ""}
            {tr("Все карты")}
          </button>
        )}
        <button
          className="mv tac-help"
          title={tr("Как работают тактики")}
          aria-label={tr("Как работают тактики")}
          onClick={() => setGuide(true)}
        >
          <HelpIcon />
        </button>
      </div>
      {organization && orgError && (
        <p className="muted" role="status">
          {tr("Не удалось загрузить организации")}{" "}
          <button onClick={() => setTick((t) => t + 1)}>{tr("Повторить")}</button>
        </p>
      )}
      {curScope !== "trash" && (!organization || orgLibrary) && (
        <form
          className={orgLibrary ? "tac-save tac-org-save" : "tac-save"}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {organization === "*" && (
            <Dropdown
              className="tac-org-select"
              title={tr("Организация для новой тактики")}
              value={newTacticOrganization || saveOrganization}
              options={[
                { value: "*", label: tr("Все организации") },
                ...(orgData?.organizations ?? []).map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
              ]}
              onChange={setNewTacticOrganization}
            />
          )}
          {!orgLibrary && (
            <button
              type="button"
              className="tac-new"
              title={tr("Новая тактика")}
              aria-label={tr("Новая тактика")}
              disabled={busy}
              onClick={onNew}
            >
              <PlusIcon />
            </button>
          )}
          <input
            value={name}
            maxLength={80}
            placeholder={
              organization === "*"
                ? tr("Новая тактика организации")
                : curScope === "clan"
                  ? tr("Новая тактика клана")
                  : curScope === "public"
                    ? tr("Новая публичная тактика")
                    : tr("Название тактики")
            }
            onChange={(e) => setName(e.target.value)}
          />
          <button
            type="submit"
            className="primary"
            disabled={busy || !name.trim() || (orgLibrary && !saveOrganization)}
          >
            {tr("Сохранить")}
          </button>
        </form>
      )}
      {(!organization || orgLibrary || (!orgData && !orgError)) &&
        !(orgError && !orgData) &&
        (visibleTactics === null ? (
          <p className="muted">{tr("Загрузка...")}</p>
        ) : visibleTactics === "err" ? (
          <p className="muted">
            {tr("Не удалось загрузить список.")}{" "}
            <button onClick={() => setTick((t) => t + 1)}>{tr("Повторить")}</button>
          </p>
        ) : !visibleTactics.length ? (
          <p className="muted">
            {curScope === "trash"
              ? tr("Корзина пуста")
              : organization === "*"
                ? tr(
                    orgChoices?.length
                      ? "В твоих организациях пока нет тактик"
                      : "Ты пока не состоишь в организациях",
                  )
                : organization
                  ? tr("В библиотеке организации пока пусто")
                  : curScope === "mine"
                    ? all
                      ? tr("У тебя пока нет тактик")
                      : tr("На этой карте пока нет твоих тактик")
                    : curScope === "clan"
                      ? all
                        ? tr("В библиотеке клана пока пусто")
                        : tr("На этой карте пока нет тактик клана")
                      : all
                        ? tr("Пока никто ничего не опубликовал")
                        : tr("На этой карте пока нет публичных тактик")}
          </p>
        ) : (
          <ul className="tac-list">
            {visibleTactics.map((t) => {
              const own = !!me && (me.admin || t.author === me.id);
              const editor = !!me && t.editors.some((e) => e.id === me.id);
              return (
                <li
                  key={t.id}
                  className={t.id === live ? "active live" : t.id === cur ? "active" : undefined}
                >
                  {edit?.id === t.id ? (
                    <input
                      autoFocus
                      value={edit.name}
                      maxLength={80}
                      onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") rename();
                        if (e.key === "Escape") stopRename();
                      }}
                      onBlur={rename}
                    />
                  ) : (
                    <button
                      className="tac-open"
                      disabled={busy || curScope === "trash"}
                      onClick={() => open(t)}
                    >
                      <b>{t.name}</b>
                      <span className="muted tac-meta">
                        <span>
                          {all ? `${mapName(t.map)} · ` : ""}
                          {layerName(t.layer)}
                        </span>
                        {(t.organization || t.vis === "clan") && (
                          <span className="ic tac-org-label">
                            <ShieldIcon />
                            {orgData?.organizations.find(
                              (item) => item.id === (t.organization ?? "clan"),
                            )?.name ?? (t.organization ? tr("Организация") : "ПЕХ ЭЛИТА")}
                          </span>
                        )}
                        {t.author !== me?.id && <span>{t.by ?? "?"}</span>}
                        <span title={when(t.deleted ?? t.updated)}>
                          {t.deleted ? tr("Удалена {d}", { d: date(t.deleted) }) : date(t.updated)}
                        </span>
                        {!organization && curScope === "mine" && t.vis === "public" && (
                          <span className="ic" title={visName(t.vis)}>
                            <GlobeIcon />
                            {tr("Публичная")}
                          </span>
                        )}
                        {t.editors.length > 0 && (
                          <span
                            className="ic"
                            title={tr("Редакторов: {n}", { n: t.editors.length })}
                          >
                            <UsersIcon />
                            {t.editors.length}
                          </span>
                        )}
                      </span>
                    </button>
                  )}
                  {curScope === "trash" ? (
                    <button className="tac-back" disabled={busy} onClick={() => back(t)}>
                      {tr("Восстановить")}
                    </button>
                  ) : me ? (
                    <div className="tac-more" ref={menu === t.id ? anchor : undefined}>
                      <button
                        title={tr("Действия")}
                        aria-label={tr("Действия")}
                        aria-expanded={menu === t.id}
                        disabled={busy}
                        onClick={() => setMenu(menu === t.id ? null : t.id)}
                      >
                        <MoreIcon />
                      </button>
                      {menu === t.id &&
                        createPortal(
                          <div className="tac-menu" ref={pop}>
                            <span className="tac-menu-name">{t.name}</span>
                            <button
                              className="tac-menu-help"
                              title={tr("Как работают тактики")}
                              aria-label={tr("Как работают тактики")}
                              onClick={() => {
                                setMenu(null);
                                setGuide(true);
                              }}
                            >
                              <HelpIcon />
                            </button>
                            <span className="tac-menu-meta">
                              {mapName(t.map)}, {layerName(t.layer)}
                            </span>
                            <span className="tac-menu-sec">{tr("Карта")}</span>
                            <Item
                              icon={<MapIcon />}
                              label={tr("Открыть на карте")}
                              hint={tr("Загрузить к себе, без онлайна")}
                              onClick={() => {
                                setMenu(null);
                                open(t);
                              }}
                            />
                            {(own || editor) && live !== t.id && (
                              <Item
                                icon={<UsersIcon />}
                                label={tr("Редактировать вместе онлайн")}
                                hint={tr("Все в комнате видят правки и курсоры друг друга")}
                                onClick={() => online(t)}
                              />
                            )}
                            {!own &&
                              !editor &&
                              (t.organization || t.vis !== "private") &&
                              live !== t.id && (
                                <Item
                                  icon={<EyeIcon />}
                                  label={tr("Смотреть онлайн")}
                                  hint={tr("Без правок, изменения автора видны сразу")}
                                  onClick={() => online(t, true)}
                                />
                              )}
                            {(own || editor) && live !== t.id && !away(t) && (
                              <Item
                                icon={<SaveIcon />}
                                label={tr("Сохранить карту в тактику")}
                                hint={tr("Записать в неё то, что сейчас на карте")}
                                onClick={() => {
                                  setMenu(null);
                                  over(t);
                                }}
                              />
                            )}
                            <span className="tac-menu-sec">{tr("Тактика")}</span>
                            {(own || editor) && (
                              <Item
                                icon={<PencilIcon />}
                                label={tr("Переименовать")}
                                onClick={() => {
                                  setMenu(null);
                                  renaming.current = t.id;
                                  setEdit({ id: t.id, name: t.name, was: t.name });
                                }}
                              />
                            )}
                            {(own || editor) && (
                              <Item
                                icon={<HistoryIcon />}
                                label={tr("История версий")}
                                hint={tr("Вернуть одну из прошлых версий")}
                                onClick={() => history(t)}
                              />
                            )}
                            {!t.organization && (
                              <Item
                                icon={<CopyIcon />}
                                label={tr("Сделать копию себе")}
                                hint={tr("Своя копия появится в «Мои»")}
                                onClick={() => copy(t)}
                              />
                            )}
                            {own && (
                              <Item
                                icon={<KeyIcon />}
                                label={tr("Доступ и редакторы")}
                                hint={`${visName(t.vis)} · ${tr("Редакторов: {n}", { n: t.editors.length })}`}
                                onClick={() => {
                                  setMenu(null);
                                  setTeam(team === t.id ? null : t.id);
                                }}
                              />
                            )}
                            {(own || editor) && <hr />}
                            {editor && !own && (
                              <Item
                                icon={<LogOutIcon />}
                                label={tr("Выйти из редакторов")}
                                hint={tr("Менять тактику больше не сможешь")}
                                danger
                                onClick={() => leave(t)}
                              />
                            )}
                            {own && (
                              <Item
                                icon={<TrashIcon />}
                                label={tr("Удалить")}
                                hint={tr("В корзину, там она хранится 30 дней")}
                                danger
                                onClick={() => {
                                  setMenu(null);
                                  del(t);
                                }}
                              />
                            )}
                          </div>,
                          document.body,
                        )}
                    </div>
                  ) : null}
                  {hist?.id === t.id && (
                    <div className="tac-team">
                      <div className="tac-team-h">
                        <b>{tr("История версий")}</b>
                        <button onClick={() => setHist(null)}>{tr("Готово")}</button>
                      </div>
                      {!hist.list ? (
                        <p className="muted">{tr("Загрузка...")}</p>
                      ) : !hist.list.length ? (
                        <p className="muted">{tr("Прошлых версий пока нет")}</p>
                      ) : (
                        <ul>
                          {hist.list.map((v) => (
                            <li key={v.id}>
                              <span className="grow">
                                {when(v.at)}
                                {v.by ? `, ${v.by}` : ""}
                              </span>
                              <button disabled={busy} onClick={() => revert(t, v)}>
                                {tr("Вернуть")}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {team === t.id && own && (
                    <div className="tac-team tac-access">
                      <div className="tac-team-h">
                        <b>{tr("Доступ к тактике")}</b>
                        <button onClick={() => setTeam(null)}>{tr("Готово")}</button>
                      </div>
                      {t.organization ? (
                        <p>{tr("Видят только участники организации")}</p>
                      ) : (
                        <>
                          <span className="tac-sub">{tr("Кто видит")}</span>
                          <div className="tac-vis-cards">
                            {VIS.filter((v) => v.id !== "clan" || inClan).map((v) => (
                              <button
                                key={v.id}
                                className={t.vis === v.id ? "on" : ""}
                                aria-pressed={t.vis === v.id}
                                disabled={busy || t.vis === v.id}
                                onClick={() => setVis(t, v.id)}
                              >
                                {v.icon}
                                <span>
                                  <b>{v.name}</b>
                                  <small>{v.hint}</small>
                                </span>
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                      <span className="tac-sub">{tr("Кто может менять")}</span>
                      <ul className="tac-people">
                        <li>
                          <Ava id={t.author} name={t.by ?? "?"} pic={t.pic} />
                          <span className="grow">{t.by ?? "?"}</span>
                          <span className="tac-chip">{tr("Автор")}</span>
                        </li>
                        {t.editors.map((e) => (
                          <li key={e.id}>
                            <Ava id={e.id} name={e.name} pic={e.avatar} />
                            <span className="grow">{e.name}</span>
                            <span className="tac-chip">{tr("Редактор")}</span>
                            <button
                              title={tr("Убрать из редакторов")}
                              aria-label={tr("Убрать из редакторов")}
                              disabled={busy}
                              onClick={() => kick(t, e.id)}
                            >
                              ×
                            </button>
                          </li>
                        ))}
                        {t.invited?.map((e) => (
                          <li key={e.id}>
                            <Ava id={e.id} name={e.name} pic={e.avatar} />
                            <span className="grow">{e.name}</span>
                            <span className="tac-chip wait">{tr("Ждёт ответа")}</span>
                            <button
                              title={tr("Отменить приглашение")}
                              aria-label={tr("Отменить приглашение")}
                              disabled={busy}
                              onClick={() => uninvite(t, e.id)}
                            >
                              ×
                            </button>
                          </li>
                        ))}
                      </ul>
                      <p className="muted">
                        {tr(
                          "Редакторы могут менять тактику и работать над ней вместе онлайн. Удалить её может только автор.",
                        )}
                      </p>
                      {(inClan || t.organization) && (
                        <>
                          <Dropdown
                            placeholder={tr("Пригласить по нику")}
                            disabled={busy}
                            options={users
                              .filter(
                                (u) =>
                                  u.id !== t.author &&
                                  !t.editors.some((e) => e.id === u.id) &&
                                  !t.invited?.some((e) => e.id === u.id),
                              )
                              .sort((a, b) => Number(!!b.online) - Number(!!a.online))
                              .map((u) => ({
                                value: u.id,
                                label: u.name,
                                dot: u.online,
                              }))}
                            onChange={(id) => invite(t, id)}
                          />
                          <p className="muted">
                            {tr(
                              "Зелёная точка значит, что человек сейчас на сайте и увидит приглашение сразу. Остальные увидят его, когда зайдут.",
                            )}
                          </p>
                        </>
                      )}
                      {!t.organization && (
                        <>
                          <button className="tac-link" disabled={busy} onClick={() => share(t)}>
                            <LinkIcon />
                            {tr("Скопировать ссылку")}
                          </button>
                          <button className="tac-link" disabled={busy} onClick={() => unshare(t)}>
                            <LockIcon />
                            {tr("Отключить ссылку")}
                          </button>
                          <p className="muted">
                            {inClan
                              ? tr(
                                  "Ссылка-приглашение для тех, кого нет в списке. Работает сутки, её можно кинуть в Discord.",
                                )
                              : tr(
                                  "Ссылка-приглашение в редакторы. Отправь её тому, кого хочешь позвать, она работает сутки.",
                                )}
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ))}
      {me && curScope === "mine" && use && (
        <p
          className={use.used > use.quota * 0.9 ? "muted tac-use warn" : "muted tac-use"}
          title={tr(
            "Тактики, их версии и ссылки «Поделиться». Когда место кончается, сначала удаляются самые старые версии.",
          )}
        >
          {tr("Занято {u} из {q}", { u: size(use.used), q: size(use.quota) })}
        </p>
      )}
      {ask && (
        <ConfirmDialog
          title={ask.title}
          text={ask.text}
          confirm={ask.confirm}
          onConfirm={() => {
            ask.run();
            close();
          }}
          onCancel={close}
        />
      )}
      {guide && <TacticsGuide onClose={() => setGuide(false)} />}
    </section>
  );
}
