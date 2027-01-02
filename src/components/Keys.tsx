import { Fragment, type ReactNode } from "react";
import { tr } from "../i18n";
import type { Hint, Key } from "../hints";

const CAP: Partial<Record<Key, string>> = {
  ctrl: /Mac/.test(navigator.platform) ? "⌘" : "Ctrl",
  shift: "Shift",
  esc: "Esc",
  enter: "Enter",
  del: "Del",
  bksp: "Backspace",
};

const NAME: Partial<Record<Key, string>> = {
  lmb: tr("ЛКМ"),
  rmb: tr("ПКМ"),
  wheel: tr("Колесо"),
  dbl: tr("Двойной клик"),
  drag: tr("Тянуть"),
  tap: tr("Тап"),
  hold: tr("Долгое нажатие"),
  swipe: tr("Провести пальцем"),
  pinch: tr("Два пальца"),
};

export const keyName = (k: Key) => NAME[k] ?? CAP[k] ?? k;

const keysText = (k: Key[]) =>
  k
    .map((x) => (x === "/" ? "/" : keyName(x)))
    .join("+")
    .replaceAll("+/+", " / ");

export const plain = (rows: Hint[]) =>
  rows
    .map(([k, t]) => (k.length ? `${keysText(k)}: ${t[0].toLowerCase()}${t.slice(1)}` : t))
    .join(". ");

const mouse = (on: "l" | "r" | "w") => (
  <>
    <path d="M5.5 6.5a4.5 4.5 0 0 1 9 0v7a4.5 4.5 0 0 1-9 0z" />
    <path d={on === "w" ? "M5.5 8h9" : "M5.5 8h9M10 2v6"} />
    {on === "l" && <path className="on" d="M5.5 8V6.5A4.5 4.5 0 0 1 10 2v6z" />}
    {on === "r" && <path className="on" d="M14.5 8V6.5A4.5 4.5 0 0 0 10 2v6z" />}
    {on === "w" && <rect className="on" x="8.75" y="3" width="2.5" height="4.5" rx="1.25" />}
  </>
);

const ICONS: Partial<Record<Key, [number, ReactNode]>> = {
  lmb: [20, mouse("l")],
  rmb: [20, mouse("r")],
  wheel: [
    30,
    <>
      {mouse("w")}
      <path d="M24 3.5v13M21 6.5l3-3 3 3M21 13.5l3 3 3-3" />
    </>,
  ],
  dbl: [
    30,
    <>
      {mouse("l")}
      <text x="17" y="14">
        ×2
      </text>
    </>,
  ],
  drag: [
    30,
    <>
      {mouse("l")}
      <path d="M18 10h10M25 7l3 3-3 3" />
    </>,
  ],
  tap: [
    20,
    <>
      <circle cx="10" cy="10" r="6.5" />
      <circle className="on" cx="10" cy="10" r="2.5" />
    </>,
  ],
  hold: [
    20,
    <>
      <circle cx="10" cy="10" r="8.5" strokeDasharray="2.5 2.5" />
      <circle cx="10" cy="10" r="5" />
      <circle className="on" cx="10" cy="10" r="2.5" />
    </>,
  ],
  swipe: [
    30,
    <>
      <circle className="on" cx="5" cy="10" r="2.5" />
      <path d="M11 10h16M24 7l3 3-3 3" />
    </>,
  ],
  pinch: [
    20,
    <>
      <circle className="on" cx="7.5" cy="12.5" r="2.2" />
      <circle className="on" cx="12.5" cy="7.5" r="2.2" />
      <path d="M4.5 15.5 2 18M2 14.5V18h3.5M15.5 4.5 18 2M14.5 2H18v3.5" />
    </>,
  ],
};

export function Keys({ k }: { k: Key[] }) {
  return (
    <span className="kb" title={keysText(k)}>
      {k.map((key, i) => {
        if (key === "/")
          return (
            <i key={i} className="kb-or">
              /
            </i>
          );
        const icon = ICONS[key];
        return (
          <Fragment key={i}>
            {i > 0 && k[i - 1] !== "/" && <i className="kb-plus">+</i>}
            {icon ? (
              <svg
                className="kb-ic"
                viewBox={`0 0 ${icon[0]} 20`}
                width={icon[0]}
                height={20}
                role="img"
                aria-label={keyName(key)}
              >
                {icon[1]}
              </svg>
            ) : (
              <kbd>{CAP[key] ?? key}</kbd>
            )}
          </Fragment>
        );
      })}
    </span>
  );
}

export function HintRows({ rows }: { rows: Hint[] }) {
  return (
    <ul className="hint-rows">
      {rows.map(([k, t], i) => (
        <li key={i}>
          <span className="hint-keys">{k.length > 0 && <Keys k={k} />}</span>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}
