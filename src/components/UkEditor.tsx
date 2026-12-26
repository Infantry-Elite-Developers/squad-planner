import { useEffect, useMemo, useRef, useState, type KeyboardEvent as Key } from "react";
import { createPortal } from "react-dom";
import { UK_MAX, ukError } from "../../shared/uk";
import enJson from "../data/en.json";
import ruJson from "../data/ru.json";
import ukJson from "../data/uk.json";
import { tr } from "../i18n";
import { getUk, saveUk, type UkWork } from "../tactics";

type Filter = "todo" | "done" | "all";
type Row = { key: string; ru: string; en: string; find: string };


const [en, ru, ukFile]: Record<string, string>[] = [enJson, ruJson, ukJson];

const ROWS: Row[] = [...new Set([...Object.keys(en), ...Object.keys(ukFile)])].map((key) => {
  const row = key in en ? { ru: key, en: en[key] } : { ru: ru[key] ?? key, en: key };
  return { key, ...row, find: `${row.ru}\n${row.en}`.toLowerCase() };
});

const FILTERS: { id: Filter; name: string }[] = [
  { id: "todo", name: tr("Не готово") },
  { id: "done", name: tr("Готово") },
  { id: "all", name: tr("Все") },
];
const drafts = new Map<string, string>();

export default function UkEditor({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [edits, setEdits] = useState<UkWork | null | "err">(null);
  const [filter, setFilter] = useState<Filter>("todo");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    getUk().then(setEdits, () => setEdits("err"));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (open !== null) setOpen(null);
      else onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    list.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const mine = edits && edits !== "err" ? edits : null;
  const rows = useMemo(() => {
    if (!mine) return [];
    const text = q.trim().toLowerCase();
    const found = ROWS.filter((r) => {
      const done = !!mine[r.key]?.done;
      if (filter !== "all" && done !== (filter === "done")) return false;
      const uk = mine[r.key]?.value ?? ukFile[r.key];
      return !text || r.find.includes(text) || !!uk?.toLowerCase().includes(text);
    });
    if (filter !== "todo") return found;
    const none = (r: Row) => !(mine[r.key]?.value ?? ukFile[r.key]);
    return [...found.filter(none), ...found.filter((r) => !none(r))];
  }, [mine, filter, q]);
  const ready = useMemo(() => (mine ? ROWS.filter((r) => mine[r.key]?.done).length : 0), [mine]);

  const row = open === null ? undefined : ROWS.find((r) => r.key === open);
  const work = row && mine ? mine[row.key] : undefined;
  const now = row ? (work?.value ?? ukFile[row.key] ?? "") : "";
  const text = row ? (drafts.get(row.key) ?? now) : "";
  const wrong = row && text.trim() ? ukError(row.key, text) : null;
  const canDone = !!text.trim() && !wrong && !busy && !(work?.done && text.trim() === now);

  const type = (key: string, value: string) => {
    if (value === now) drafts.delete(key);
    else drafts.set(key, value);
    redraw((n) => n + 1);
  };

  const save = async (key: string, value: string, done: boolean) => {
    if (!mine || busy) return;
    const i = rows.findIndex((r) => r.key === key);
    const next = [...rows.slice(i + 1), ...rows.slice(0, Math.max(i, 0))].find(
      (r) => !mine[r.key]?.done,
    );
    setBusy(true);
    try {
      await saveUk(key, value, done);
      drafts.delete(key);
      const { [key]: _, ...rest } = mine;
      const keep = value && (done || value !== ukFile[key]);
      setEdits(keep ? { ...rest, [key]: { value, done } } : rest);
      if (done) setOpen(next?.key ?? null);
    } catch {
      onDone(tr("Не получилось, попробуй ещё раз"));
    } finally {
      setBusy(false);
    }
  };

  const onEnter = (e: Key) => {
    if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || !row || !canDone) return;
    e.preventDefault();
    void save(row.key, text.trim(), true);
  };

  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className={open === null ? "dialog tadmin uk-ed" : "dialog tadmin uk-ed picked"}
        role="dialog"
        aria-modal="true"
        aria-label={tr("Украинский перевод")}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="tadmin-head">
          <h2>{tr("Украинский перевод")}</h2>
          <button className="tadmin-x" aria-label={tr("Закрыть")} onClick={onClose}>
            ×
          </button>
        </div>
        {mine && (
          <div className="uk-progress">
            <span>
              {tr("Готово {n} из {all}", { n: ready, all: ROWS.length })}
              <b>{Math.floor((ready / ROWS.length) * 100)}%</b>
            </span>
            <progress value={ready} max={ROWS.length} aria-label={tr("Готово")} />
          </div>
        )}
        <div className="tadmin-body">
          <section className="tadmin-list">
            <div className="tadmin-filters">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  className={f.id === filter ? "mv active" : "mv"}
                  onClick={() => setFilter(f.id)}
                >
                  {f.name}
                </button>
              ))}
              {mine && <span className="muted uk-count">{rows.length}</span>}
            </div>
            <input
              className="tadmin-q"
              value={q}
              placeholder={tr("Поиск на любом из трёх языков")}
              onChange={(e) => setQ(e.target.value)}
            />
            {edits === null ? (
              <p className="muted">{tr("Загрузка...")}</p>
            ) : !mine ? (
              <p className="muted">{tr("Не удалось загрузить, попробуй позже")}</p>
            ) : !rows.length ? (
              <p className="muted">{tr("Тут пусто")}</p>
            ) : (
              <ul ref={list}>
                {rows.map((r) => (
                  <li key={r.key}>
                    <button
                      className={r.key === open ? "on" : undefined}
                      onClick={() => setOpen(r.key)}
                    >
                      <span className="uk-ru">
                        <span className="tadmin-text">{r.ru}</span>
                        {mine[r.key]?.done && <span className="uk-ok" aria-label={tr("Готово")} />}
                      </span>
                      {(mine[r.key]?.value ?? ukFile[r.key]) ? (
                        <span className="uk-src muted">{mine[r.key]?.value ?? ukFile[r.key]}</span>
                      ) : (
                        <span className="uk-none">{tr("Нет перевода")}</span>
                      )}
                      {drafts.has(r.key) && <span className="uk-draft">{tr("Не сохранено")}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="tadmin-one">
            {!row ? (
              <p className="muted">{tr("Выбери строку слева")}</p>
            ) : (
              <>
                <button className="tadmin-back" onClick={() => setOpen(null)}>
                  ← {tr("Ко всем строкам")}
                </button>
                <dl className="uk-orig">
                  <dt>{tr("Русский")}</dt>
                  <dd>{row.ru}</dd>
                  <dt>{tr("Английский")}</dt>
                  <dd>{row.en}</dd>
                </dl>
                <label className="uk-field">
                  <span>{tr("Украинский")}</span>
                  <textarea
                    key={row.key}
                    autoFocus={matchMedia("(pointer: fine)").matches}
                    lang="uk"
                    spellCheck
                    value={text}
                    maxLength={UK_MAX}
                    aria-invalid={!!wrong}
                    onChange={(e) => type(row.key, e.target.value)}
                    onKeyDown={onEnter}
                  />
                </label>
                {wrong && (
                  <p className="uk-wrong" role="alert">
                    {wrong === "vars"
                      ? tr("Подстановки в скобках должны остаться как в оригинале: {list}", {
                          list: row.key.match(/\{\w+\}/g)?.join(" ") ?? tr("нет"),
                        })
                      : tr("Знаки < и > в переводе нельзя")}
                  </p>
                )}
                {work && ukFile[row.key] && work.value !== ukFile[row.key] && (
                  <p className="muted">{tr("Было до правок: {text}", { text: ukFile[row.key] })}</p>
                )}
                <div className="dialog-actions">
                  {work && work.value !== ukFile[row.key] && (
                    <button disabled={busy} onClick={() => save(row.key, "", false)}>
                      {tr("Вернуть как было")}
                    </button>
                  )}
                  {work?.done && (
                    <button disabled={busy} onClick={() => save(row.key, work.value, false)}>
                      {tr("Снять отметку")}
                    </button>
                  )}
                  <button
                    className="primary"
                    title="Ctrl + Enter"
                    disabled={!canDone}
                    onClick={() => save(row.key, text.trim(), true)}
                  >
                    {tr("Готово")}
                  </button>
                </div>
                <p className="muted">
                  {tr("Правку сразу увидят все, кто откроет сайт на украинском.")}
                </p>
              </>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
