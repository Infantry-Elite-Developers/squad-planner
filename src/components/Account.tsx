import { useState } from "react";
import { avatar, logout, type Me } from "../auth";
import { tr } from "../i18n";

export default function Account({ me }: { me: Me }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="acct">
      <button
        className="acct-btn"
        title={me.name}
        aria-label={me.name}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <img src={avatar(me)} alt="" />
      </button>
      {open && (
        <div className="acct-pop">
          <b>{me.name}</b>
          {me.admin && <span>{tr("Админ")}</span>}
          <button onClick={logout}>{tr("Выйти")}</button>
        </div>
      )}
    </div>
  );
}
