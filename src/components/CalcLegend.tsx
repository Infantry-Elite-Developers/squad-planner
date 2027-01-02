import type { ReactNode } from "react";
import { tr } from "../i18n";

const INK = "var(--sp-calc)";
const RED = "var(--sp-danger-ink)";
const GRAY = "var(--sp-text-3)";
const GROUND = "M2 22h13l7-9 7 9h13";
const GOAL = "M35 15h6v6h-6z";

const Sample = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 44 24" width="44" height="24" fill="none" aria-hidden="true">
    {children}
  </svg>
);

const ROWS: { pic: ReactNode; text: string }[] = [
  {
    pic: (
      <ellipse
        cx="22"
        cy="12"
        rx="12"
        ry="6"
        style={{ stroke: INK, fill: INK }}
        strokeWidth="1.5"
        fillOpacity="0.15"
      />
    ),
    text: tr("Разброс: сюда ложатся снаряды, с учётом рельефа"),
  },
  {
    pic: (
      <>
        <ellipse
          cx="22"
          cy="12"
          rx="12"
          ry="6"
          style={{ stroke: INK, fill: INK }}
          strokeWidth="1"
          fillOpacity="0.15"
        />
        <ellipse
          cx="22"
          cy="12"
          rx="8.5"
          ry="4.2"
          style={{ stroke: INK, fill: INK }}
          strokeWidth="1"
          fillOpacity="0.35"
        />
      </>
    ),
    text: tr("Внутренний контур: сюда ложится половина снарядов"),
  },
  {
    pic: (
      <>
        <path d="M6 18l10-9" style={{ stroke: GRAY, fill: "none" }} strokeWidth="1.5" />
        <path
          d="M9 15h.01M12 13h.01M14 11h.01"
          style={{ stroke: RED, fill: "none" }}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <ellipse
          cx="30"
          cy="12"
          rx="9"
          ry="5"
          style={{ stroke: INK, fill: INK }}
          strokeWidth="1"
          fillOpacity="0.15"
        />
      </>
    ),
    text: tr("Красные точки: снаряды, которые заденут рельеф по пути и упадут там"),
  },
  {
    pic: (
      <ellipse
        cx="22"
        cy="12"
        rx="19"
        ry="10"
        style={{ stroke: INK, fill: "none" }}
        strokeWidth="1.5"
        strokeDasharray="5 4"
      />
    ),
    text: tr("Пунктир: снаряд может нанести 100 урона, этого хватает убить пехотинца"),
  },
  {
    pic: (
      <ellipse
        cx="22"
        cy="12"
        rx="19"
        ry="10"
        style={{ stroke: INK, fill: "none" }}
        strokeWidth="1"
        strokeDasharray="2 4"
      />
    ),
    text: tr(
      "Мелкий пунктир: 25 урона, ранит. Издалека часть контуров скрыта, они появятся при приближении",
    ),
  },
  {
    pic: (
      <path
        d="M3 22a26 26 0 0 1 38 0"
        style={{ stroke: INK, fill: "none" }}
        strokeWidth="1.5"
        strokeDasharray="5 4"
      />
    ),
    text: tr(
      "Большой круг у орудия: дальность по ровной земле. Вниз по склону дальше, вверх ближе",
    ),
  },
  {
    pic: (
      <circle
        cx="22"
        cy="12"
        r="8"
        style={{ stroke: RED, fill: "none" }}
        strokeWidth="1.5"
        strokeDasharray="4 3"
      />
    ),
    text: tr("Красный круг у орудия: ближе стрелять нельзя"),
  },
  {
    pic: (
      <>
        <path
          d="M3 8h38"
          style={{ stroke: INK, fill: "none" }}
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        <path
          d="M3 17h38"
          style={{ stroke: RED, fill: "none" }}
          strokeWidth="2"
          strokeDasharray="4 4"
        />
      </>
    ),
    text: tr("Линия от орудия к цели, красная: цель не достать"),
  },
  {
    pic: (
      <>
        <path d={GROUND} style={{ stroke: GRAY, fill: "none" }} strokeWidth="1.5" />
        <path d="M4 21C11-6 31-6 38 18" style={{ stroke: INK, fill: "none" }} strokeWidth="2" />
        <path d={GOAL} style={{ stroke: INK, fill: "none" }} strokeWidth="1.5" />
      </>
    ),
    text: tr(
      "Навесная траектория: снаряд идёт высоко и падает круто, перелетает холмы и дома, но летит дольше",
    ),
  },
  {
    pic: (
      <>
        <path d={GROUND} style={{ stroke: GRAY, fill: "none" }} strokeWidth="1.5" />
        <path d="M4 21Q12 11 19 17" style={{ stroke: INK, fill: "none" }} strokeWidth="2" />
        <path
          d="M16.5 14.5l5 5M21.5 14.5l-5 5"
          style={{ stroke: RED, fill: "none" }}
          strokeWidth="1.5"
        />
        <path d={GOAL} style={{ stroke: INK, fill: "none" }} strokeWidth="1.5" />
      </>
    ),
    text: tr(
      "Настильная: идёт низко и прилетает быстрее, но может упереться в холм или дом по пути",
    ),
  },
];

export default function CalcLegend() {
  return (
    <ul className="calc-legend">
      {ROWS.map(({ pic, text }) => (
        <li key={text}>
          <Sample>{pic}</Sample>
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}
