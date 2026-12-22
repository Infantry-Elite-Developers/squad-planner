import { useEffect, useRef, useState } from "react";
import { locale, tr } from "../i18n";
import { MAPS } from "../map/maps";
import { readDrafts, removeDraft, type Draft } from "../drafts";
import { TrashIcon } from "./Icons";
import type { Shared } from "../save";

type Props = {
  owner: string;
  onLoad: (plan: Shared) => void;
  onClose: () => void;
};

export default function Drafts({ owner, onLoad, onClose }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState(() => readDrafts(owner));
  const [selected, setSelected] = useState<{ draft: Draft; remove: boolean }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    box.current?.showModal();
  }, []);
  const name = (d: Draft) => MAPS.find((m) => m.id === d.plan.m)?.name;
  function confirm() {
    if (!selected) return;
    if (selected.remove) {
      if (!removeDraft(owner, selected.draft.plan.m)) return setFailed(true);
      setList(readDrafts(owner));
      setSelected(undefined);
    } else {
      onLoad(selected.draft.plan);
      box.current?.close();
    }
  }
  return (
    <dialog
      className="support-dialog drafts"
      ref={box}
      aria-label={tr("Черновики")}
      onClose={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.currentTarget === e.target) box.current?.close();
      }}
    >
      <section>
        <button
          className="support-close"
          aria-label={tr("Закрыть")}
          onClick={() => box.current?.close()}
        >
          ×
        </button>
        <h2>{tr("Черновики")}</h2>
        {selected ? (
          <>
            <p>
              {selected.remove
                ? tr("Удалить черновик карты {map}?", { map: name(selected.draft)! })
                : tr("Черновик заменит текущий план на карте {map}.", {
                    map: name(selected.draft)!,
                  })}
            </p>
            <div className="dialog-actions">
              <button onClick={() => setSelected(undefined)}>{tr("Отмена")}</button>
              <button className={selected.remove ? "danger" : "primary"} onClick={confirm}>
                {selected.remove ? tr("Удалить") : tr("Восстановить")}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              {tr(
                "Последняя правка каждой карты сохраняется в этом браузере. Миномёты из закрытых вкладок возвращаются только при восстановлении.",
              )}
            </p>
            {!list.length && <span>{tr("Пока нет черновиков")}</span>}
            {list.map((d) => (
              <div key={d.plan.m} className="draft-row">
                <button onClick={() => setSelected({ draft: d, remove: false })}>
                  <strong>{name(d)}</strong>
                  <small>
                    {new Date(d.time).toLocaleString(locale, {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}{" "}
                    ·{" "}
                    {tr("Орудий {g} · целей {t}", {
                      g: d.plan.mg?.length ?? 0,
                      t: d.plan.mt?.length ?? 0,
                    })}
                  </small>
                </button>
                <button
                  aria-label={tr("Удалить")}
                  onClick={() => setSelected({ draft: d, remove: true })}
                >
                  <TrashIcon />
                </button>
              </div>
            ))}
          </>
        )}
        {failed && <p role="alert">{tr("Ошибка хранилища браузера")}</p>}
      </section>
    </dialog>
  );
}
