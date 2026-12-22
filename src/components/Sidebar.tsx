import { tr } from "../i18n";
import { useRef, type MouseEvent, type ReactNode } from "react";
import { gridRef } from "../map/grid";
import { iconUrl, sideInfo, type Placed, type Side } from "../objects";
import { Name } from "../labels";
import type { Loss } from "../losses";
import type { Teams as TeamsState } from "../units";
import { LockIcon } from "./Icons";
import Support from "./Support";
import Teams from "./Teams";

type Props = {
  objects: Placed[];
  selected: Set<string>;
  onSelect: (ids: string[], add: boolean) => void;
  colors: Record<number, string>;
  layers?: ReactNode;
  tactics?: ReactNode;
  teams: TeamsState;
  onTeams: (teams: TeamsState) => void;
  losses: Loss[];
  onLosses: (losses: Loss[]) => void;
  lock: boolean;
  side: Side;
  onSide: (side: Side) => void;
  layer: string;
  us: 0 | 1;
  onPlace: (type: string, side: Side, name: string) => void;
  onRemove: (id: string) => void;
  open?: boolean;
  onClose?: () => void;
  shut?: boolean;
  tab: Tab;
  onTab: (t: Tab) => void;
  editor?: ReactNode;
  onLicense: () => void;
};

export type Tab = "teams" | "objects" | "tactics" | "layers";

const TABS: { id: Tab; name: string }[] = [
  { id: "teams", name: tr("Фракции") },
  { id: "objects", name: tr("Объекты") },
  { id: "tactics", name: tr("Тактики") },
  { id: "layers", name: tr("Вид карты") },
];

export default function Sidebar({
  objects,
  selected,
  onSelect,
  colors,
  layers,
  tactics,
  teams,
  onTeams,
  losses,
  onLosses,
  lock,
  side,
  onSide,
  layer,
  us,
  onPlace,
  onRemove,
  open,
  onClose,
  shut,
  tab,
  onTab: setTab,
  editor,
  onLicense,
}: Props) {
  const grab = useRef<number | null>(null);
  const lastId = useRef<string | null>(null);

  const pick = (id: string, list: Placed[], e: MouseEvent) => {
    const add = e.ctrlKey || e.metaKey;
    if (e.shiftKey && lastId.current) {
      const a = list.findIndex((o) => o.id === lastId.current);
      const b = list.findIndex((o) => o.id === id);
      if (a >= 0 && b >= 0) {
        onSelect(
          list.slice(Math.min(a, b), Math.max(a, b) + 1).map((o) => o.id),
          add,
        );
        return;
      }
    }
    lastId.current = id;
    onSelect([id], add);
  };

  return (
    <aside className={`panel sidebar${open ? " open" : ""}${shut ? " shut" : ""}`}>
      <button
        className="sheet-grip"
        aria-label={tr("Закрыть")}
        onClick={onClose}
        onTouchStart={(e) => (grab.current = e.touches[0].clientY)}
        onTouchEnd={(e) => {
          const y = grab.current;
          grab.current = null;
          if (y !== null && e.changedTouches[0].clientY - y > 40) onClose?.();
        }}
      >
        <i />
      </button>
      {editor}
      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab${t.id === tab ? " active" : ""}${t.id === "layers" ? " m-only" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.id === "objects" ? `${t.name} (${objects.length})` : t.name}
          </button>
        ))}
      </div>
      {tab === "teams" && (
        <Teams
          teams={teams}
          tab={side === "red" || side === "orange" ? "red" : "blue"}
          onTab={onSide}
          layer={layer}
          us={us}
          onChange={onTeams}
          losses={losses}
          onLosses={onLosses}
          lock={lock}
          onPlace={onPlace}
        />
      )}
      {tab === "layers" && <section className="m-layers">{layers}</section>}
      <div style={{ display: tab === "tactics" ? "contents" : "none" }}>{tactics}</div>
      {tab === "objects" && (
        <section>
          {objects.length === 0 ? (
            <p className="muted">{tr("Пока ничего нет")}</p>
          ) : (
            (["blue", "red"] as const).map((s) => {
              const list = objects.filter((o) => (o.side === "red") === (s === "red"));
              if (!list.length) return null;
              return (
                <div key={s}>
                  <h4
                    className="placed-h"
                    title={tr("Выделить все")}
                    onClick={(e) =>
                      onSelect(
                        list.map((o) => o.id),
                        e.ctrlKey || e.metaKey,
                      )
                    }
                  >
                    {sideInfo(s).name} <span className="muted">{list.length}</span>
                  </h4>
                  <ul className="placed">
                    {list.map((o) => (
                      <li
                        key={o.id}
                        className={selected.has(o.id) ? "active" : undefined}
                        onClick={(e) => pick(o.id, list, e)}
                      >
                        <img src={iconUrl(o.type, o.side)} alt="" />
                        <span className="grow">
                          <Name o={o} />
                        </span>
                        {o.g && o.g > 0 ? (
                          <span className="sqd-n" style={{ background: colors[o.g] }}>
                            {o.g}
                          </span>
                        ) : null}
                        <span className="muted">{gridRef(o.x, o.y)}</span>
                        <button
                          title={tr("Удалить")}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemove(o.id);
                          }}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </section>
      )}
      <footer className="side-foot">
        <Support />
        <button
          onClick={onLicense}
          title={tr(
            "Код планера закрытый, все права защищены: копировать его, ставить у себя и учить на нём нейросети без письменного разрешения нельзя.",
          )}
        >
          <LockIcon />
          {tr("Лицензия")} · {tr("копировать запрещено")}
        </button>
      </footer>
    </aside>
  );
}
