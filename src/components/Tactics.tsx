import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Me } from "../auth";
import { lang, tr } from "../i18n";
import { MAPS } from "../map/maps";
import type { Shared } from "../save";
import {
  addEditor,
  addTactic,
  delEditor,
  delTactic,
  editTactic,
  getTactic,
  listTactics,
  listTrash,
  listUsers,
  listVersions,
  restoreTactic,
  restoreVersion,
  type Person,
  type Tactic,
  type Version,
} from "../tactics";
import ConfirmDialog from "./ConfirmDialog";
import Dropdown from "./Dropdown";
import { MoreIcon } from "./Icons";

type Props = {
  me: Me | null;
  map: string;
  empty: boolean;
  snapshot: () => Shared;
  onLoad: (s: Shared) => boolean;
  onName: (map: string, name: string) => void;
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
};

const date = (t: number) =>
  new Date(t).toLocaleDateString(lang === "en" ? "en-GB" : "ru-RU", {
    day: "numeric",
    month: "short",
  });

const when = (t: number) =>
  new Date(t).toLocaleString(lang === "en" ? "en-GB" : "ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function Tactics({
  me,
  map,
  empty,
  snapshot,
  onLoad,
  onName,
  flash,
  live,
  onLive,
}: Props) {
  const [list, setList] = useState<Tactic[] | "err" | null>(null);
  const [tick, setTick] = useState(0);
  const [name, setName] = useState("");
  const [cur, setCur] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [users, setUsers] = useState<Person[]>([]);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [scope, setScope] = useState<"mine" | "public" | "trash">("mine");
  const [all, setAll] = useState(false);
  const [hist, setHist] = useState<{ id: string; list: Version[] | null } | null>(null);
  const pop = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setAsk(null), []);

  useEffect(() => {
    if (!me) return;
    let live = true;
    const m = all ? "" : map;
    (scope === "trash" ? listTrash(m) : listTactics(m, scope)).then(
      (l) => live && setList(l),
      () => live && setList("err"),
    );
    return () => {
      live = false;
    };
  }, [me, map, tick, scope, all]);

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
    const shut = () => setMenu(null);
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

  useEffect(() => {
    if (team) listUsers().then(setUsers, () => setUsers([]));
  }, [team]);

  const run = async (
    job: () => Promise<unknown>,
    ok: string,
    forbidden: string,
    refresh = true,
  ) => {
    setBusy(true);
    setMenu(null);
    try {
      await job();
      flash(ok);
      if (refresh) setTick((t) => t + 1);
    } catch (e) {
      const c = (e as Error).message;
      flash(c === "403" ? forbidden : (ERR[c] ?? tr("Не получилось, попробуй ещё раз")));
    } finally {
      setBusy(false);
    }
  };

  const notYours = tr("Нет прав на эту тактику");
  const limit = tr("Лимит: 200 тактик на человека");

  const save = () => {
    const n = name.trim();
    if (!n) return;
    run(
      async () => {
        setCur((await addTactic(n, snapshot())).id);
        onName(map, n);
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
          onName(t.map, t.name);
          setCur(t.id);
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
        text: tr(
          "Расстановка на этой карте заменится тактикой {name}. Отменить можно через Ctrl+Z.",
          { name: t.name },
        ),
        confirm: tr("Загрузить"),
        run: go,
      });
  };

  const share = (t: Tactic, v: boolean) =>
    run(
      () => editTactic(t.id, { public: v }),
      v ? tr("Тактика теперь видна всем") : tr("Тактика снова только твоя"),
      notYours,
    );

  const copy = (t: Tactic) =>
    run(
      async () => {
        const plan = (await getTactic(t.id)).plan;
        setCur((await addTactic(`${t.name} (${tr("копия")})`.slice(0, 80), plan)).id);
      },
      tr("Копия сохранена в твои тактики"),
      limit,
    );

  const over = (t: Tactic) =>
    setAsk({
      title: tr("Обновить тактику?"),
      text: tr("В тактику {name} запишется то, что сейчас на карте. Прошлая версия пропадёт.", {
        name: t.name,
      }),
      confirm: tr("Обновить"),
      run: () =>
        run(() => editTactic(t.id, { plan: snapshot() }), tr("Тактика обновлена"), notYours),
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
                {
                  name: t.name,
                },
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
      text: tr("Тактика {name} уйдёт в корзину, вернуть её можно 30 дней.", { name: t.name }),
      confirm: tr("Удалить"),
      run: () => run(() => delTactic(t.id), tr("Тактика удалена"), notYours),
    });

  const rename = () => {
    if (!edit) return;
    const n = edit.name.trim();
    setEdit(null);
    if (n) run(() => editTactic(edit.id, { name: n }), tr("Переименовано"), notYours);
  };

  const invite = (t: Tactic, user: string) =>
    run(() => addEditor(t.id, user), tr("Редактор добавлен"), notYours);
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

  if (!me) return <p className="muted">{tr("Библиотека недоступна: сервер не отвечает.")}</p>;

  return (
    <section className="tactics">
      <div className="roles tac-scope">
        {(["mine", "public", "trash"] as const).map((s) => (
          <button
            key={s}
            className={s === scope ? "mv active" : "mv"}
            onClick={() => {
              setScope(s);
              setList(null);
              setMenu(null);
            }}
          >
            {s === "mine" ? tr("Мои") : s === "public" ? tr("Общие") : tr("Корзина")}
          </button>
        ))}
        <button className={all ? "mv active tac-all" : "mv tac-all"} onClick={() => setAll(!all)}>
          {all ? "✓ " : ""}
          {tr("Все карты")}
        </button>
      </div>
      {scope === "mine" && (
        <form
          className="tac-save"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input
            value={name}
            maxLength={80}
            placeholder={tr("Название тактики")}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            type="submit"
            className="primary"
            disabled={busy || empty || !name.trim()}
            title={empty ? tr("На карте пока ничего нет") : undefined}
          >
            {tr("Сохранить")}
          </button>
        </form>
      )}
      {list === null ? (
        <p className="muted">{tr("Загрузка...")}</p>
      ) : list === "err" ? (
        <p className="muted">
          {tr("Не удалось загрузить список.")}{" "}
          <button onClick={() => setTick((t) => t + 1)}>{tr("Повторить")}</button>
        </p>
      ) : !list.length ? (
        <p className="muted">
          {scope === "trash"
            ? tr("Корзина пуста")
            : scope === "mine"
              ? all
                ? tr("У тебя пока нет тактик")
                : tr("На этой карте пока нет твоих тактик")
              : all
                ? tr("Пока никто ничего не опубликовал")
                : tr("На этой карте пока никто ничего не опубликовал")}
        </p>
      ) : (
        <ul className="tac-list">
          {list.map((t) => {
            const own = me.admin || t.author === me.id;
            const editor = t.editors.some((e) => e.id === me.id);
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
                    onChange={(e) => setEdit({ id: t.id, name: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") rename();
                      if (e.key === "Escape") setEdit(null);
                    }}
                    onBlur={() => setEdit(null)}
                  />
                ) : (
                  <button
                    className="tac-open"
                    disabled={busy || scope === "trash"}
                    onClick={() => open(t)}
                  >
                    <b>{t.name}</b>
                    <span className="muted">
                      {all && <span>{mapName(t.map)}</span>}
                      <span>{t.layer}</span>
                      <span>{t.by ?? "?"}</span>
                      <span>
                        {t.deleted ? tr("удалена {d}", { d: date(t.deleted) }) : date(t.updated)}
                      </span>
                      {scope === "mine" && t.public && <span>{tr("общая")}</span>}
                      {t.editors.length > 0 && (
                        <span>{tr("редакторов: {n}", { n: t.editors.length })}</span>
                      )}
                    </span>
                  </button>
                )}
                {scope === "trash" ? (
                  <button className="tac-back" disabled={busy} onClick={() => back(t)}>
                    {tr("Восстановить")}
                  </button>
                ) : (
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
                          <button onClick={() => copy(t)}>{tr("Добавить себе копию")}</button>
                          {(own || editor) && live !== t.id && (
                            <button onClick={() => online(t)}>{tr("Редактировать онлайн")}</button>
                          )}
                          {!own && !editor && t.public && live !== t.id && (
                            <button onClick={() => online(t, true)}>{tr("Смотреть онлайн")}</button>
                          )}
                          {(own || editor) && (
                            <>
                              {live !== t.id && !away(t) && (
                                <button
                                  onClick={() => {
                                    setMenu(null);
                                    over(t);
                                  }}
                                >
                                  {tr("Записать сюда то, что сейчас на карте")}
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setMenu(null);
                                  setEdit({ id: t.id, name: t.name });
                                }}
                              >
                                {tr("Переименовать")}
                              </button>
                            </>
                          )}
                          {(own || editor) && (
                            <button onClick={() => history(t)}>{tr("История версий")}</button>
                          )}
                          {own && (
                            <button
                              onClick={() => {
                                setMenu(null);
                                setTeam(team === t.id ? null : t.id);
                              }}
                            >
                              {tr("Редакторы")}
                            </button>
                          )}
                          {own && (
                            <button onClick={() => share(t, !t.public)}>
                              {t.public ? tr("Снять с публикации") : tr("Опубликовать для всех")}
                            </button>
                          )}
                          {editor && !own && (
                            <button onClick={() => leave(t)}>{tr("Выйти из редакторов")}</button>
                          )}
                          {own && (
                            <button
                              className="ic-red"
                              onClick={() => {
                                setMenu(null);
                                del(t);
                              }}
                            >
                              {tr("Удалить")}
                            </button>
                          )}
                        </div>,
                        document.body,
                      )}
                  </div>
                )}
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
                  <div className="tac-team">
                    <div className="tac-team-h">
                      <b>{tr("Редакторы")}</b>
                      <button onClick={() => setTeam(null)}>{tr("Готово")}</button>
                    </div>
                    {t.editors.length ? (
                      <ul>
                        {t.editors.map((e) => (
                          <li key={e.id}>
                            <span className="grow">{e.name}</span>
                            <button
                              title={tr("Убрать")}
                              aria-label={tr("Убрать")}
                              disabled={busy}
                              onClick={() => kick(t, e.id)}
                            >
                              ×
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="muted">{tr("Пока менять может только автор")}</p>
                    )}
                    <Dropdown
                      placeholder={tr("Добавить редактора")}
                      disabled={busy}
                      options={users
                        .filter((u) => u.id !== t.author && !t.editors.some((e) => e.id === u.id))
                        .map((u) => ({ value: u.id, label: u.name }))}
                      onChange={(id) => invite(t, id)}
                    />
                    <p className="muted">{tr("В списке те, кто уже хоть раз входил на сайт.")}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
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
    </section>
  );
}
