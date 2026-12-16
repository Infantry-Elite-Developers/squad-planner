import { useState } from "react";
import { tr } from "../i18n";
import type { Drawing } from "../drawings";
import { SQUAD_COLORS, type Placed, objectInfo, isGroundVehicle } from "../objects";

type Props = {
  nums: number[];
  names: Record<number, string>;
  colors: Record<number, string>;
  objects: Placed[];
  lines: Drawing[];
  active: number | null;
  onActive: (n: number | null) => void;
  onAdd: () => void;
  onRename: (n: number, name: string) => void;
  onColor: (n: number, color: string) => void;
  onRemove: (n: number) => void;
  onSelect: (n: number) => void;
  onLineUp: (n: number, step: number, bendAfter?: number, bendDir?: 1 | -1, soft?: boolean) => void;
  onSpearhead: (n: number, step: number, byClass?: boolean, soft?: boolean) => void;
};

const Cross = () => (
  <svg viewBox="0 0 10 10" aria-hidden="true">
    <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" />
  </svg>
);

export default function Squads({
  nums,
  names,
  colors,
  objects,
  lines,
  active,
  onActive,
  onAdd,
  onRename,
  onColor,
  onRemove,
  onSelect,
  onLineUp,
  onSpearhead,
}: Props) {
  const [open, setOpen] = useState(false);
  const [forms, setForms] = useState(false);
  const [form, setForm] = useState<"line" | "carousel" | "spear">("line");
  const [lineStep, setLineStep] = useState(15);
  const [carStep, setCarStep] = useState(3);
  const [bendIdx, setBendIdx] = useState(0);
  const [bendDir, setBendDir] = useState<1 | -1>(1);
  const [spearStep, setSpearStep] = useState(20);
  const [spearSort, setSpearSort] = useState(true);

  const count = (n: number) =>
    objects.filter((o) => o.g === n).length + lines.filter((d) => d.g === n).length;

  const infCount = active
    ? objects.filter((o) => o.g === active && objectInfo(o.type).group === "infantry").length
    : 0;
  const vehCount = active
    ? objects.filter((o) => o.g === active && isGroundVehicle(o.type)).length
    : 0;

  const canSpear = vehCount >= 1 && vehCount + infCount >= 2;
  const liveSpear = (step: number, byClass: boolean) => {
    if (active && canSpear) onSpearhead(active, step, byClass, true);
  };

  const maxBendIdx = Math.max(0, infCount - 2);
  const curBendIdx = Math.min(bendIdx, maxBendIdx);
  const bendAfter = curBendIdx === 0 ? 0 : curBendIdx + 1;
  const liveLineUp = (step: number, bend = 0, dir: 1 | -1 = 1) => {
    if (active && infCount >= 2) onLineUp(active, step, bend, dir, true);
  };

  return (
    <section>
      <div className="sqd-head">
        <button className="sqd-chip" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span
            className={active ? "sqd-n" : "sqd-n none"}
            style={{ background: active ? colors[active] : undefined }}
          >
            {active || <Cross />}
          </span>
          <span className="grow">
            {active ? names[active] || tr("Отряд {n}", { n: active }) : tr("Без отряда")}
          </span>
          {active ? <span className="muted">{count(active)}</span> : null}
          <svg className={open ? "up" : undefined} viewBox="0 0 10 6">
            <path d="M1 1l4 4 4-4" />
          </svg>
        </button>
        {active ? (
          <button className="sqd-out" title={tr("Без отряда (Esc)")} onClick={() => onActive(null)}>
            <Cross />
          </button>
        ) : null}
      </div>
      {open && (
        <>
          <div className="squads">
            <button
              className={active ? "sqd" : "sqd active"}
              title={tr("Новые значки ставятся без отряда")}
              onClick={() => onActive(null)}
            >
              <span className="sqd-n none">
                <Cross />
              </span>
              <span className="grow">{tr("Без отряда")}</span>
            </button>
            {nums.map((n) => (
              <button
                key={n}
                className={n === active ? "sqd active" : "sqd"}
                title={n === active ? tr("Снять выбор отряда") : tr("Ставить за этот отряд")}
                onClick={() => onActive(n === active ? null : n)}
              >
                <span className="sqd-n" style={{ background: colors[n] }}>
                  {n}
                </span>
                <span className="grow">{names[n] || tr("Отряд {n}", { n })}</span>
                <span className="muted">{count(n)}</span>
              </button>
            ))}
            <button className="sqd add" disabled={nums.length >= 9} onClick={onAdd}>
              {tr("+ Отряд")}
            </button>
          </div>
          {active ? (
            <>
              <div className="sqd-edit">
                <input
                  value={names[active] ?? ""}
                  maxLength={24}
                  placeholder={tr("Отряд {n}", { n: active })}
                  onChange={(e) => onRename(active, e.target.value)}
                />
                <button title={tr("Выделить отряд на карте")} onClick={() => onSelect(active)}>
                  ◎
                </button>
                <button
                  title={tr("Удалить отряд (значки останутся)")}
                  onClick={() => onRemove(active)}
                >
                  ×
                </button>
              </div>
              <div className="sqd-cols">
                {SQUAD_COLORS.map((c) => (
                  <button
                    key={c}
                    className={c === colors[active] ? "sqd-col on" : "sqd-col"}
                    style={{ background: c }}
                    title={tr("Цвет отряда")}
                    onClick={() => onColor(active, c)}
                  />
                ))}
                <input
                  type="color"
                  title={tr("Свой цвет")}
                  value={colors[active]}
                  onChange={(e) => onColor(active, e.target.value)}
                />
              </div>
              <button className="sqd-fold" aria-expanded={forms} onClick={() => setForms(!forms)}>
                <span className="grow">{tr("Построения")}</span>
                <svg className={forms ? "up" : undefined} viewBox="0 0 10 6">
                  <path d="M1 1l4 4 4-4" />
                </svg>
              </button>
              {forms && (
                <div className="sqd-act">
                  <div className="sqd-tabs">
                    <button
                      className={form === "line" ? "active" : undefined}
                      onClick={() => setForm("line")}
                    >
                      {tr("Стрелковая цепь")}
                    </button>
                    <button
                      className={form === "carousel" ? "active" : undefined}
                      onClick={() => setForm("carousel")}
                    >
                      {tr("Огневая карусель")}
                    </button>
                    <button
                      className={form === "spear" ? "active" : undefined}
                      onClick={() => setForm("spear")}
                    >
                      {tr("Бронестрела")}
                    </button>
                  </div>
                  {form === "line" && (
                    <>
                      <button
                        disabled={infCount < 2}
                        title={
                          infCount < 2
                            ? tr("Нужно минимум 2 пехотинца в отряде")
                            : tr("Выстроить пехоту отряда в линию с шагом {n} м", { n: lineStep })
                        }
                        onClick={() => onLineUp(active, lineStep)}
                      >
                        {tr("Создать построение")}
                      </button>
                      <label className="sqd-step">
                        <span>
                          {tr("Дистанция")}{" "}
                          <b>
                            {lineStep} {tr("м")}
                          </b>
                        </span>
                        <input
                          type="range"
                          min={10}
                          max={60}
                          step={1}
                          value={lineStep}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setLineStep(v);
                            liveLineUp(v);
                          }}
                        />
                      </label>
                    </>
                  )}
                  {form === "carousel" && (
                    <>
                      <button
                        disabled={infCount < 2}
                        title={
                          infCount < 2
                            ? tr("Нужно минимум 2 пехотинца в отряде")
                            : tr("Выстроить пехоту в огневую карусель с шагом {n} м", {
                                n: carStep,
                              })
                        }
                        onClick={() => onLineUp(active, carStep, bendAfter, bendDir)}
                      >
                        {tr("Создать построение")}
                      </button>
                      <label className="sqd-step">
                        <span>
                          {tr("Дистанция")}{" "}
                          <b>
                            {carStep} {tr("м")}
                          </b>
                        </span>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          step={1}
                          value={carStep}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setCarStep(v);
                            liveLineUp(v, bendAfter, bendDir);
                          }}
                        />
                      </label>
                      <label className="sqd-step">
                        <span>
                          {tr("Изгиб 90°")}{" "}
                          <b>{bendAfter ? tr("после {n}-го", { n: bendAfter }) : tr("нет")}</b>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={maxBendIdx}
                          step={1}
                          disabled={maxBendIdx === 0}
                          value={curBendIdx}
                          onChange={(e) => {
                            const idx = Number(e.target.value);
                            setBendIdx(idx);
                            liveLineUp(carStep, idx === 0 ? 0 : idx + 1, bendDir);
                          }}
                        />
                      </label>
                      {bendAfter > 0 && (
                        <div className="sqd-tabs">
                          <button
                            className={bendDir === -1 ? "active" : undefined}
                            onClick={() => {
                              setBendDir(-1);
                              liveLineUp(carStep, bendAfter, -1);
                            }}
                          >
                            {tr("↶ Влево")}
                          </button>
                          <button
                            className={bendDir === 1 ? "active" : undefined}
                            onClick={() => {
                              setBendDir(1);
                              liveLineUp(carStep, bendAfter, 1);
                            }}
                          >
                            {tr("↷ Вправо")}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                  {form === "spear" && (
                    <>
                      <button
                        disabled={!canSpear}
                        title={
                          !canSpear
                            ? tr("Нужна минимум 1 техника и ещё хотя бы 1 юнит")
                            : tr("Выстроить технику колонной с шагом {n} м, пехоту позади", {
                                n: spearStep,
                              })
                        }
                        onClick={() => onSpearhead(active, spearStep, spearSort)}
                      >
                        {tr("Создать построение")}
                      </button>
                      <label className="sqd-step">
                        <span>
                          {tr("Дистанция")}{" "}
                          <b>
                            {spearStep} {tr("м")}
                          </b>
                        </span>
                        <input
                          type="range"
                          min={15}
                          max={30}
                          step={1}
                          value={spearStep}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setSpearStep(v);
                            liveSpear(v, spearSort);
                          }}
                        />
                      </label>
                      <label className="sqd-check">
                        <input
                          type="checkbox"
                          checked={spearSort}
                          onChange={(e) => {
                            const v = e.target.checked;
                            setSpearSort(v);
                            liveSpear(spearStep, v);
                          }}
                        />
                        <span>{tr("По порядку (танки → логистика)")}</span>
                      </label>
                    </>
                  )}
                </div>
              )}
            </>
          ) : null}
          <p className="muted tip" style={{ marginTop: 6 }}>
            {active
              ? tr("Значки и линии ставятся за отряд {n}", { n: active })
              : tr("Выбери отряд, чтобы ставить за него технику и линии")}
          </p>
        </>
      )}
    </section>
  );
}
