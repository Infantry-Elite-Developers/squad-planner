import { tr } from "../i18n";

type Props = {
  mortar: boolean;
  count: number;
  onChange: (mortar: boolean) => void;
  onWarm: () => void;
};

export default function ModeSwitch({ mortar, count, onChange, onWarm }: Props) {
  return (
    <div className="mode-sw" role="group" aria-label={tr("Режим")}>
      <button
        className={mortar ? "" : "on"}
        aria-pressed={!mortar}
        title={tr("Рисовать план: значки, стрелки, маршруты")}
        onClick={() => onChange(false)}
      >
        {tr("План")}
      </button>
      <button
        className={mortar ? "on" : ""}
        aria-pressed={mortar}
        title={tr("Прицел для миномёта и арты: азимут, дальность и угол с учётом высот")}
        onPointerEnter={onWarm}
        onFocus={onWarm}
        onClick={() => onChange(true)}
      >
        {tr("Миномёт")}
        {!mortar && count > 0 && <b>{count}</b>}
      </button>
    </div>
  );
}
