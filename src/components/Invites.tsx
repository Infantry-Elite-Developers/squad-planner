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
import type { Flash } from "../useToast";

const EVERY = 60000;
const LINK = /^#invite=([\w-]{24})$/;

type Props = {
  live: string | null;
  flash: Flash;
  onJoin: (n: Invite) => void;
};

type Card = Invite & { token?: string; down?: boolean };

const DEAD: Card = { id: "", name: "", map: "", layer: "", by: "", at: 0, token: "" };
const clear = () => history.replaceState(null, "", location.pathname + location.search);
const gone = (e: Error) => e.message === "404";

export default function Invites({ live, flash, onJoin }: Props) {
  const [list, setList] = useState<Card[]>([]);
  const [link, setLink] = useState<Card | null>(null);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(0);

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
    let alive = true;
    const check = () => {
      const { hash } = location;
      const m = hash.match(LINK);
      if (!m) return;
      const stale = () => !alive || location.hash !== hash;
      getLink(m[1]).then(
        (l) => {
          if (stale()) return;
          clear();
          setLink({ ...l, at: Date.now(), token: m[1] });
        },
        (e: Error) => {
          if (stale()) return;
          if (!gone(e)) return setLink({ ...DEAD, down: true });
          clear();
          setLink(DEAD);
        },
      );
    };
    check();
    window.addEventListener("hashchange", check);
    return () => {
      alive = false;
      window.removeEventListener("hashchange", check);
    };
  }, [again]);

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
    setBusy(true);
    (n.token ? acceptLink(n.token) : acceptInvite(n.id))
      .then(
        () => {
          drop(n);
          onJoin(n);
        },
        (e: Error) => {
          if (!gone(e)) return flash(tr("Не получилось, попробуй ещё раз"));
          drop(n);
          if (n.token) setLink(DEAD);
          else flash(tr("Приглашение больше не действует"));
        },
      )
      .finally(() => setBusy(false));
  };

  const retry = () => {
    setLink(null);
    setAgain((v) => v + 1);
  };

  return (
    <div className="invites">
      {shown.slice(0, 3).map((n) =>
        n.down ? (
          <div key="down" className="invite">
            <span className="muted">{tr("Приглашение")}</span>
            <b>{tr("Не удалось загрузить приглашение")}</b>
            <div className="invite-act">
              <button className="primary" disabled={busy} onClick={retry}>
                {tr("Повторить")}
              </button>
              <button
                onClick={() => {
                  clear();
                  setLink(null);
                }}
              >
                {tr("Закрыть")}
              </button>
            </div>
          </div>
        ) : n.token === "" ? (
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
              <button className="primary" disabled={busy} onClick={() => accept(n)}>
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
