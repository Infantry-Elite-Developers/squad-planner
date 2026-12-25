import { useEffect, useMemo, useRef, useState, type KeyboardEvent as Key } from "react";
import { createPortal } from "react-dom";
import { UK_MAX, ukError } from "../../shared/uk";
import { dicts, tr } from "../i18n";
import { getUk, saveUk } from "../tactics";

type Filter = "all" | "none" | "mine";
type Row = { key: string; ru: string; en: string; find: string };

const { ru, en, ukFile } = dicts;

const ROWS: Row[] = [...new Set([...Object.keys(en), ...Object.keys(ukFile)])].map((key) => {
  const row = key in en ? { ru: key, en: en[key] } : { ru: ru[key] ?? key, en: key };
  return { key, ...row, find: `${row.ru}\n${row.en}`.toLowerCase() };
});

const FILTERS: { id: Filter; name: string }[] = [
  { id: "all", name: tr("Все") },
  { id: "none", name: tr("Без перевода") },
  { id: "mine", name: tr("Исправленные") },
];
const drafts = new Map<string, string>();

export default function UkEditor({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [edits, setEdits] = useState<Record<string, string> | null | "err">(null);
  const [filter, setFilter] = useState<Filter>("all");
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
    return ROWS.filter((r) => {
      const now = mine[r.key] ?? ukFile[r.key];
      if (filter === "none" && now) return false;
      if (filter === "mine" && !(r.key in mine)) return false;
      return !text || r.find.includes(text) || !!now?.toLowerCase().includes(text);
    });
  }, [mine, filter, q]);

  const row = open === null ? undefined : ROWS.find((r) => r.key === open);
  const now = row && mine ? (mine[row.key] ?? ukFile[row.key] ?? "") : "";
  const text = row ? (drafts.get(row.key) ?? now) : "";
  const wrong = row && text.trim() ? ukError(row.key, text) : null;
  const changed = !!text.trim() && text.trim() !== now;

  const type = (key: string, value: string) => {
    if (value === now) drafts.delete(key);
    else drafts.set(key, value);
    redraw((n) => n + 1);
  };

  const save = async (key: string, value: string, next: boolean) => {
    if (!mine || busy) return;
    const i = rows.findIndex((r) => r.key === key);
    const after = rows[i + 1]?.key ?? null;
    setBusy(true);
    try {
      await saveUk(key, value);
      drafts.delete(key);
      const { [key]: _, ...rest } = mine;
      setEdits(value && value !== ukFile[key] ? { ...rest, [key]: value } : rest);
      onDone(value ? tr("Перевод сохранён") : tr("Вернули исходный перевод"));
      if (next && after) setOpen(after);
    } catch {
      onDone(tr("Не получилось, попробуй ещё раз"));
    } finally {
      setBusy(false);
    }
  };

  const onEnter = (e: Key) => {
    if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || !row || !changed || wrong) return;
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
                      <span className="tadmin-text">
                        {mine[r.key] ?? ukFile[r.key] ?? (
                          <span className="uk-none">{tr("Нет перевода")}</span>
                        )}
                      </span>
                      <span className="uk-src muted">{r.ru}</span>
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
                {row.key in mine! && ukFile[row.key] && (
                  <p className="muted">{tr("Было до правок: {text}", { text: ukFile[row.key] })}</p>
                )}
                <div className="dialog-actions">
                  {row.key in mine! && (
                    <button disabled={busy} onClick={() => save(row.key, "", false)}>
                      {tr("Вернуть как было")}
                    </button>
                  )}
                  <button
                    className="primary"
                    title={tr("Ctrl + Enter")}
                    disabled={busy || !changed || !!wrong}
                    onClick={() => save(row.key, text.trim(), true)}
                  >
                    {tr("Сохранить и дальше")}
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
