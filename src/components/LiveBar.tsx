import { avatar, type Me } from "../auth";
import { tr } from "../i18n";
import { color, type Peer, type Room, type Status } from "../live";

type Props = { room: Room; me: Me; peers: Peer[]; status: Status; onLeave: () => void };

export default function LiveBar({ room, me, peers, status, onLeave }: Props) {
  const all = [{ id: me.id, name: me.name, avatar: me.avatar }, ...peers];
  const people = all.filter((p, i) => all.findIndex((x) => x.id === p.id) === i);
  return (
    <div className="isl live-bar">
      <span className={`live-dot ${status}`} />
      <span className={`live-txt${status === "on" && !room.view ? " calm" : ""}`}>
        {status === "on"
          ? room.view
            ? tr("Онлайн, только просмотр")
            : tr("Онлайн")
          : status === "off"
            ? tr("Нет связи, переподключаюсь...")
            : tr("Подключаюсь...")}
      </span>
      <b className="live-name">{room.name}</b>
      <span className="live-peers">
        {people.map((p) => (
          <img
            key={p.id}
            src={avatar(p)}
            alt=""
            title={p.name}
            style={{ borderColor: color(p.id) }}
          />
        ))}
      </span>
      <button onClick={onLeave}>{tr("Выйти")}</button>
    </div>
  );
}
