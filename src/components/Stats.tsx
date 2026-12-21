import { useEffect, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { avatar } from "../auth";
import { locale, tr } from "../i18n";
import { getStats, type Kind, type StatDay, type Stats as Data } from "../tactics";

const RANGES = [1, 7, 30, 90];
const SERIES = [
  { key: "clan", name: tr("Клан") },
  { key: "users", name: tr("Вошли без клана") },
  { key: "guests", name: tr("Гости") },
] as const;
const ROLE: Record<Kind, string> = {
  admin: tr("Админ"),
  clan: tr("Клан"),
  user: tr("Вошёл"),
  guest: tr("Гость"),
};

const total = (d: StatDay) => d.guests + d.users + d.clan;
const num = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: n < 10 ? 1 : 0 });
const date = (day: string, long = false) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, {
    timeZone: "UTC",
    day: "numeric",
    month: long ? "long" : "short",
    ...(long ? { weekday: "short" as const } : {}),
  });
const hourOf = (key: string) => Number(key.slice(11, 13));
const slot = (key: string) => `${hourOf(key)}:00–${(hourOf(key) + 1) % 24}:00`;
const mskDay = (t: number) => new Date(t + 3 * 3600 * 1000).toISOString().slice(0, 10);
const seen = (t: number) => {
  const d = new Date(t);
  const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const ago = Math.round(
    (new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5,
  );
  if (ago === 0) return tr("сегодня, {t}", { t: time });
  if (ago === 1) return tr("вчера, {t}", { t: time });
  return d.toLocaleString(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};
const ceil = (max: number) => {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((m) => m * step).find((v) => v >= max) ?? 10 * step;
};

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="stats-tile">
      <span className="stats-tile-label">{label}</span>
      <b className="stats-tile-value">{value}</b>
      <span className="stats-tile-note">{note}</span>
    </div>
  );
}

function Chart({
  days,
  since,
  hourly,
}: {
  days: StatDay[];
  since: string | null;
  hourly: boolean;
}) {
  const [pick, setPick] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const top = ceil(Math.max(1, ...days.map(total)));
  const before = (d: StatDay) => since === null || d.day < since;
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") setPick((p) => Math.max(0, (p ?? days.length) - 1));
    else if (e.key === "ArrowRight") setPick((p) => Math.min(days.length - 1, (p ?? -1) + 1));
    else return;
    e.preventDefault();
  };
  const d = pick === null ? null : days[pick];
  const at = pick === null ? 0 : (pick + 0.5) / days.length;
  const short = (x: StatDay) => (hourly ? `${hourOf(x.day)}:00` : date(x.day));
  const long = (x: StatDay) => (hourly ? slot(x.day) : date(x.day, true));
  return (
    <section className="stats-card">
      <div className="stats-card-head">
        <h3>{hourly ? tr("Заходы по часам") : tr("Посещения по дням")}</h3>
        <button className="stats-swap" onClick={() => setTable(!table)}>
          {table ? tr("Графиком") : tr("Таблицей")}
        </button>
      </div>
      <ul className="stats-legend">
        {SERIES.map((s) => (
          <li key={s.key}>
            <i className={`st-${s.key}`} />
            {s.name}
          </li>
        ))}
      </ul>
      {table ? (
        <div className="stats-table">
          <table>
            <thead>
              <tr>
                <th>{hourly ? tr("Час") : tr("День")}</th>
                {SERIES.map((s) => (
                  <th key={s.key}>{s.name}</th>
                ))}
                <th>{tr("Всего")}</th>
                {!hourly && <th>{tr("Открытий")}</th>}
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((x) => (
                <tr key={x.day}>
                  <td>{short(x)}</td>
                  {before(x) ? (
                    <td colSpan={hourly ? 4 : 5} className="muted">
                      {tr("ещё не считали")}
                    </td>
                  ) : (
                    <>
                      {SERIES.map((s) => (
                        <td key={s.key}>{x[s.key]}</td>
                      ))}
                      <td>{total(x)}</td>
                      {!hourly && <td>{x.hits}</td>}
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="stats-plot"
          tabIndex={0}
          role="img"
          aria-label={
            hourly
              ? tr("Заходы по часам, стрелки влево и вправо выбирают час")
              : tr("Посещения по дням, стрелки влево и вправо выбирают день")
          }
          onKeyDown={key}
          onFocus={() => setPick((p) => p ?? days.length - 1)}
          onBlur={() => setPick(null)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setPick(null)}
        >
          <div className="stats-grid">
            {[0, top / 2, top].map((t) => (
              <div key={t} style={{ bottom: `${(t / top) * 100}%` }}>
                <span>{num(t)}</span>
              </div>
            ))}
          </div>
          <div className="stats-cols">
            {days.map((x, i) => (
              <div
                key={x.day}
                className={`stats-col${i === pick ? " on" : ""}${before(x) ? " pre" : ""}`}
                onPointerEnter={() => setPick(i)}
                onPointerDown={() => setPick(i)}
              >
                <div className="stats-bar" style={{ height: `${(total(x) / top) * 100}%` }}>
                  {SERIES.map(
                    (s) =>
                      x[s.key] > 0 && (
                        <i key={s.key} className={`st-${s.key}`} style={{ flexGrow: x[s.key] }} />
                      ),
                  )}
                </div>
              </div>
            ))}
          </div>
          {d && (
            <div
              className="stats-tip"
              style={{
                left: `${at * 100}%`,
                transform: `translateX(${at < 0.25 ? -10 : at > 0.75 ? -90 : -50}%)`,
              }}
            >
              <b>{long(d)}</b>
              {before(d) ? (
                <span className="muted">{tr("ещё не считали")}</span>
              ) : (
                <>
                  {SERIES.map((s) => (
                    <span key={s.key} className="stats-tip-row">
                      <i className={`st-${s.key}`} />
                      <strong>{d[s.key]}</strong>
                      {s.name}
                    </span>
                  ))}
                  <span className="stats-tip-row">
                    <i />
                    <strong>{total(d)}</strong>
                    {tr("всего")}
                  </span>
                  {!hourly && (
                    <span className="muted">{tr("Открытий сайта: {n}", { n: d.hits })}</span>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
      {!table && (
        <div className="stats-x">
          <span>{short(days[0])}</span>
          <span>{short(days[days.length - 1])}</span>
        </div>
      )}
      <p className="stats-note">
        {since === null
          ? tr("Заходов пока нет: счёт начнётся с первого открытия сайта.")
          : since > days[0].day
            ? tr("Считаем с {d}, раньше заходы не записывались.", { d: date(since, true) })
            : hourly
              ? tr(
                  "Человек попадает в час, когда первый раз за день открыл сайт. Гостя после полуночи сервер не узнаёт и считает заново.",
                )
              : tr(
                  "Человек считается один раз в день. Гость, который потом вошёл, считается вошедшим.",
                )}
      </p>
    </section>
  );
}

export default function Stats({ onClose }: { onClose: () => void }) {
  const [range, setRange] = useState(30);
  const [data, setData] = useState<Data | null | "err">(null);
  const [busy, setBusy] = useState(true);

  const choose = (r: number) => {
    if (r === range) return;
    setBusy(true);
    setRange(r);
  };

  useEffect(() => {
    let alive = true;
    getStats(range)
      .then(
        (d) => alive && setData(d),
        () => alive && setData("err"),
      )
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
  }, [range]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const body = () => {
    if (data === null) return <p className="muted">{tr("Загрузка...")}</p>;
    if (data === "err")
      return <p className="muted">{tr("Не удалось загрузить, попробуй позже")}</p>;
    const hourly = data.unit === "hour";
    const from = data.from ?? 0;
    const n = hourly ? data.days.length : data.days.length / 2;
    const now = hourly ? data.days : data.days.slice(n);
    const prev = hourly ? [] : data.days.slice(0, n);
    const since = data.since;
    const counted = (list: StatDay[]) => list.filter((d) => since !== null && d.day >= since);
    const avg = (list: StatDay[]) => {
      const c = counted(list);
      return c.length ? c.reduce((a, d) => a + total(d), 0) / c.length : null;
    };
    const full = since !== null && since <= (hourly ? mskDay(from - 864e5) : prev[0].day);
    const change = (a: number | null, b: number | null) => {
      if (!full || a === null || !b) return null;
      const p = Math.round(((a - b) / b) * 100);
      const s = p > 0 ? "↑" : "↓";
      if (hourly)
        return p === 0
          ? tr("как в прошлые сутки")
          : tr("{s} {p}% к прошлым суткам", { s, p: Math.abs(p) });
      return p === 0
        ? tr("как в прошлые {n} дней", { n })
        : tr("{s} {p}% к прошлым {n} дням", { s, p: Math.abs(p), n });
    };
    const daily = hourly ? (data.visitors?.now ?? 0) : avg(now);
    const users = hourly ? data.users.filter((u) => u.last !== null && u.last >= from) : data.users;
    const row = hourly ? "stats-row four" : "stats-row";
    return (
      <>
        <div className="stats-tiles">
          <Tile
            label={hourly ? tr("Посетителей за сутки") : tr("Посетителей в день")}
            value={daily === null ? "—" : num(daily)}
            note={
              hourly
                ? (change(daily, data.visitors?.before ?? null) ?? tr("за последние 24 часа"))
                : (change(daily, avg(prev)) ?? tr("в среднем за {n} дней", { n }))
            }
          />
          <Tile
            label={tr("Вошли через Discord")}
            value={num(data.people.now)}
            note={[
              tr("новых: {n}", { n: data.people.fresh }),
              change(data.people.now, data.people.before),
            ]
              .filter(Boolean)
              .join(" · ")}
          />
          <Tile
            label={tr("Новых тактик")}
            value={num(data.tactics.fresh)}
            note={tr("в библиотеке всего {n}", { n: data.tactics.total })}
          />
        </div>
        <Chart days={now} since={since} hourly={hourly} />
        <section className="stats-card">
          <div className="stats-card-head">
            <h3>{tr("Кто заходил")}</h3>
            <span className="muted">
              {hourly
                ? tr("Заходили за сутки: {n}", { n: users.length })
                : tr("Вошедших всего: {n}", { n: users.length })}
            </span>
          </div>
          <div className="stats-people">
            <div className={`${row} head`}>
              <span>{tr("Игрок")}</span>
              <span>{tr("Роль")}</span>
              <span>{tr("Последний заход")}</span>
              {!hourly && <span>{tr("Дней из {n}", { n })}</span>}
              <span>{tr("Тактик")}</span>
            </div>
            {users.map((u) => (
              <div className={row} key={u.id}>
                <span className="stats-who">
                  <img src={avatar(u)} alt="" width={24} height={24} loading="lazy" />
                  <b>{u.name}</b>
                </span>
                <span data-label={tr("Роль")}>{u.kind ? ROLE[u.kind] : "—"}</span>
                <span data-label={tr("Заходил")}>
                  {u.last ? seen(u.last) : tr("не заходил с начала учёта")}
                </span>
                {!hourly && (
                  <span data-label={tr("Дней из {n}", { n })} className="num">
                    {u.days}
                  </span>
                )}
                <span data-label={tr("Тактик")} className="num">
                  {u.tactics}
                </span>
              </div>
            ))}
          </div>
        </section>
      </>
    );
  };

  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog tadmin stats"
        role="dialog"
        aria-modal="true"
        aria-label={tr("Статистика")}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="tadmin-head">
          <h2>{tr("Статистика")}</h2>
          <button className="tadmin-x" aria-label={tr("Закрыть")} onClick={onClose}>
            ×
          </button>
        </div>
        <div className="tadmin-filters">
          {RANGES.map((r) => (
            <button key={r} className={r === range ? "mv active" : "mv"} onClick={() => choose(r)}>
              {r === 1 ? tr("Сутки") : tr("{n} дней", { n: r })}
            </button>
          ))}
        </div>
        <div className={busy && data ? "stats-body busy" : "stats-body"}>{body()}</div>
      </div>
    </div>,
    document.body,
  );
}
