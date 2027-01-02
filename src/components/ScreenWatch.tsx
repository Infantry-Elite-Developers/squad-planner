import { tr } from "../i18n";
import { canWatch } from "../screen/useScreen";

export type Watching = {
  on: boolean;
  state: "wait" | "blind" | "view" | "rough" | "exact" | "moved";
  other: { map: string; layer: string | null; name: string } | null;
  start: () => void;
  stop: () => void;
  open: () => void;
  back: () => void;
};

const says: Record<Watching["state"], () => string> = {
  wait: () => tr("Сядь за орудие и открой карту в игре"),
  blind: () => tr("Не вижу название карты: сдвинь или приблизь карту в игре"),
  view: () => tr("Здесь только просмотр: орудие не поставить"),
  rough: () => tr("Место примерное: приблизь или отдали карту в игре"),
  exact: () => tr("Орудие стоит там же, где в игре"),
  moved: () => tr("Орудие сдвинуто: в игре оно в другом месте"),
};

export default function ScreenWatch({ on, state, other, start, stop, open, back }: Watching) {
  if (!canWatch) return null;
  if (!on)
    return (
      <div className="watch">
        <button
          onClick={start}
          title={tr("Выбери окно Squad, и орудие само встанет на своё место")}
        >
          {tr("Следить за игрой")}
        </button>
      </div>
    );
  return (
    <div className="watch">
      <span className="muted" role="status">
        {other ? tr("В игре {name}. Открыть?", { name: other.name }) : says[state]()}
      </span>
      {other && <button onClick={open}>{tr("Открыть")}</button>}
      {!other && state === "moved" && <button onClick={back}>{tr("Вернуть")}</button>}
      <button onClick={stop}>{tr("Закончить")}</button>
    </div>
  );
}
