import { useCallback, useEffect, useState } from "react";
import type { Me } from "../auth";
import { lang, tr } from "../i18n";
import type { Shared } from "../save";
import { addTactic, delTactic, editTactic, getTactic, listTactics, type Tactic } from "../tactics";
import ConfirmDialog from "./ConfirmDialog";
import { PencilIcon, SaveIcon, TrashIcon } from "./Icons";

type Props = {
  me: Me | null;
  map: string;
  empty: boolean;
  snapshot: () => Shared;
  onLoad: (s: Shared) => void;
  flash: (text: string) => void;
};

type Ask = { title: string; text: string; confirm: string; run: () => void };

const ERR: Record<string, string> = {
  "413": tr("План слишком большой"),
  "429": tr("Слишком часто, подожди минуту"),
  "507": tr("Библиотека заполнена"),
};

const date = (t: number) =>
  new Date(t).toLocaleDateString(lang === "en" ? "en-GB" : "ru-RU", {
    day: "numeric",
    month: "short",
  });

export default function Tactics({ me, map, empty, snapshot, onLoad, flash }: Props) {
  const [list, setList] = useState<Tactic[] | "err" | null>(null);
  const [tick, setTick] = useState(0);
  const [name, setName] = useState("");
  const [cur, setCur] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => setAsk(null), []);

  useEffect(() => {
    if (!me) return;
    let live = true;
    listTactics(map).then(
      (l) => live && setList(l),
      () => live && setList("err"),
    );
    return () => {
      live = false;
    };
  }, [me, map, tick]);

  const run = async (
    job: () => Promise<unknown>,
    ok: string,
    forbidden: string,
    refresh = true,
  ) => {
    setBusy(true);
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

  const notYours = tr("Это чужая тактика");

  const save = () => {
    const n = name.trim();
    if (!n) return;
    run(
      async () => {
        setCur((await addTactic(n, snapshot())).id);
        setName("");
      },
      tr("Тактика сохранена"),
      tr("Лимит: 200 тактик на человека"),
    );
  };

  const open = (t: Tactic) => {
    const go = () =>
      run(
        async () => {
          onLoad((await getTactic(t.id)).plan);
          setCur(t.id);
        },
        tr("Загружено: {name}", { name: t.name }),
        notYours,
        false,
      );
    if (empty) go();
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

  const del = (t: Tactic) =>
    setAsk({
      title: tr("Удалить тактику?"),
      text: tr("Тактика {name} удалится у всех, отменить нельзя.", { name: t.name }),
      confirm: tr("Удалить"),
      run: () => run(() => delTactic(t.id), tr("Тактика удалена"), notYours),
    });

  const rename = () => {
    if (!edit) return;
    const n = edit.name.trim();
    setEdit(null);
    if (n) run(() => editTactic(edit.id, { name: n }), tr("Переименовано"), notYours);
  };

  if (!me) return <p className="muted">{tr("Библиотека недоступна: сервер не отвечает.")}</p>;

  return (
    <section className="tactics">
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
      {list === null ? (
        <p className="muted">{tr("Загрузка...")}</p>
      ) : list === "err" ? (
        <p className="muted">
          {tr("Не удалось загрузить список.")}{" "}
          <button onClick={() => setTick((t) => t + 1)}>{tr("Повторить")}</button>
        </p>
      ) : !list.length ? (
        <p className="muted">{tr("На этой карте пока нет тактик")}</p>
      ) : (
        <ul className="tac-list">
          {list.map((t) => (
            <li key={t.id} className={t.id === cur ? "active" : undefined}>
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
                <button className="tac-open" disabled={busy} onClick={() => open(t)}>
                  <b>{t.name}</b>
                  <span className="muted">
                    <span>{t.layer}</span>
                    <span>{t.by ?? "?"}</span>
                    <span>{date(t.updated)}</span>
                  </span>
                </button>
              )}
              {(me.admin || t.author === me.id) && edit?.id !== t.id && (
                <span className="tac-acts">
                  <button
                    title={tr("Обновить: записать сюда то, что сейчас на карте")}
                    aria-label={tr("Обновить: записать сюда то, что сейчас на карте")}
                    disabled={busy}
                    onClick={() => over(t)}
                  >
                    <SaveIcon />
                  </button>
                  <button
                    title={tr("Переименовать")}
                    aria-label={tr("Переименовать")}
                    disabled={busy}
                    onClick={() => setEdit({ id: t.id, name: t.name })}
                  >
                    <PencilIcon />
                  </button>
                  <button
                    className="ic-red"
                    title={tr("Удалить")}
                    aria-label={tr("Удалить")}
                    disabled={busy}
                    onClick={() => del(t)}
                  >
                    <TrashIcon />
                  </button>
                </span>
              )}
            </li>
          ))}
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
