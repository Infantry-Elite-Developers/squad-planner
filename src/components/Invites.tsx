import { useEffect, useState } from "react";
import { tr } from "../i18n";
import { MAPS } from "../map/maps";
import {
  acceptInvite,
  acceptLink,
  dismissInvite,
  getLink,
  listInvites,
  type Invite,
} from "../tactics";

const EVERY = 60000;
const LINK = /^#invite=([\w-]{24})$/;

type Props = {
  live: string | null;
  onJoin: (n: Invite) => void;
};

type Card = Invite & { token?: string };

export default function Invites({ live, onJoin }: Props) {
  const [list, setList] = useState<Card[]>([]);
  const [link, setLink] = useState<Card | null>(null);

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
    const es = new EventSource("/api/events");
    es.addEventListener("invite", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      clearInterval(t);
      es.close();
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  useEffect(() => {
    const check = () => {
      const m = location.hash.match(LINK);
      if (!m) return;
      history.replaceState(null, "", location.pathname + location.search);
      getLink(m[1]).then(
        (l) => setLink({ ...l, at: Date.now(), token: m[1] }),
        () => setLink({ id: "", name: "", map: "", layer: "", by: "", at: 0, token: "" }),
      );
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);

  const shown = [...(link ? [link] : []), ...list.filter((n) => n.id !== live)];
  if (!shown.length) return null;

  const drop = (n: Card) => {
    if (n.token !== undefined) return setLink(null);
    setList((l) => l.filter((x) => x.id !== n.id));
  };
  const decline = (n: Card) => {
    drop(n);
    if (n.token === undefined) dismissInvite(n.id).catch(() => undefined);
  };
  const accept = (n: Card) => {
    drop(n);
    (n.token ? acceptLink(n.token) : acceptInvite(n.id)).then(
      () => onJoin(n),
      () => undefined,
    );
  };

  return (
    <div className="invites">
      {shown.slice(0, 3).map((n) =>
        n.token === "" ? (
          <div key="dead" className="invite">
            <span className="muted">{tr("Приглашение")}</span>
            <b>{tr("Ссылка устарела")}</b>
            <span className="muted">{tr("Попроси новую: ссылка работает 24 часа.")}</span>
            <div className="invite-act">
              <button onClick={() => setLink(null)}>{tr("Понятно")}</button>
            </div>
          </div>
        ) : (
          <div key={n.token ?? n.id} className="invite">
            <span className="muted">{tr("Приглашение")}</span>
            <span>
              <b>{n.by}</b> {tr("приглашает редактировать")}
            </span>
            <b className="invite-name">{n.name}</b>
            <span className="muted">
              {MAPS.find((m) => m.id === n.map)?.name ?? n.map}
              {n.layer && `, ${n.layer.split("_")[1] ?? n.layer}`}
            </span>
            <div className="invite-act">
              <button className="primary" onClick={() => accept(n)}>
                {tr("Принять")}
              </button>
              <button onClick={() => decline(n)}>{tr("Отклонить")}</button>
            </div>
          </div>
        ),
      )}
    </div>
  );
}
