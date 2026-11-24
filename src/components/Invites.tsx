import { useEffect, useState } from "react";
import { tr } from "../i18n";
import { MAPS } from "../map/maps";
import { dismissInvite, listInvites, type Invite } from "../tactics";

const EVERY = 20000;

type Props = {
  live: string | null;
  onJoin: (n: Invite) => void;
};

export default function Invites({ live, onJoin }: Props) {
  const [list, setList] = useState<Invite[]>([]);

  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      listInvites().then(
        (l) => alive && setList(l),
        () => undefined,
      );
    };
    load();
    const t = setInterval(load, EVERY);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  const shown = list.filter((n) => n.id !== live);
  if (!shown.length) return null;

  const close = (n: Invite) => {
    setList((l) => l.filter((x) => x.id !== n.id));
    dismissInvite(n.id).catch(() => undefined);
  };

  return (
    <div className="invites">
      {shown.slice(0, 3).map((n) => (
        <div key={n.id} className="invite">
          <span className="muted">{tr("Приглашение")}</span>
          <span>
            <b>{n.by}</b> {tr("приглашает редактировать")}
          </span>
          <b className="invite-name">{n.name}</b>
          <span className="muted">
            {MAPS.find((m) => m.id === n.map)?.name ?? n.map}, {n.layer.split("_")[1] ?? n.layer}
          </span>
          <div className="invite-act">
            <button
              className="primary"
              onClick={() => {
                close(n);
                onJoin(n);
              }}
            >
              {tr("Открыть онлайн")}
            </button>
            <button onClick={() => close(n)}>{tr("Позже")}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
