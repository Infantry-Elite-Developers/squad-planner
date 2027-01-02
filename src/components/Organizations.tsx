import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { avatar, type Me } from "../auth";
import { tr } from "../i18n";
import ConfirmDialog from "./ConfirmDialog";
import { InboxIcon, LinkIcon, PlusIcon, ShieldIcon, UsersIcon } from "./Icons";
import {
  applyOrganization,
  cancelOrganizationInvite,
  changeOrganizationMember,
  deleteOrganization,
  inviteOrganizationMember,
  organizationApplications,
  organizationInvitations,
  organizationMembers,
  reviewOrganization,
  type Application,
  type Organization,
  type Person,
  organizationUsers,
  respondOrganizationInvite,
  getOrganizations,
  allOrganizations,
  makeOrganizationLink,
  organizationLink,
} from "../tactics";

function Player({ person }: { person: Person }) {
  const status = tr(person.online ? "Онлайн" : "Офлайн");
  return (
    <span className="org-player" data-online={!!person.online} title={status}>
      <img
        className="tac-ava"
        alt=""
        src={avatar({ id: person.id, avatar: person.avatar ?? null })}
      />
      <span className="org-player-dot" role="img" aria-label={status} />
      <span>{person.name}</span>
    </span>
  );
}

const tokenOf = () => location.hash.match(/^#organization=([a-f0-9-]{36})$/)?.[1];

type Props = { me: Me; onClose: () => void };

export default function Organizations({ me, onClose }: Props) {
  const [view, setView] = useState<"manage" | "review" | "directory">("manage");
  const [deleting, setDeleting] = useState<Organization>();
  const [data, setData] = useState<Awaited<ReturnType<typeof getOrganizations>>>();
  const [directory, setDirectory] = useState<Awaited<ReturnType<typeof allOrganizations>>>();
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [shareLink, setShareLink] = useState("");
  const [token, setToken] = useState(tokenOf);
  const [linked, setLinked] = useState<string>();
  const [linkDown, setLinkDown] = useState(false);
  const [linkTry, setLinkTry] = useState(0);
  const reload = () => setRevision((value) => value + 1);
  const organizations = data?.organizations ?? [];
  const application = data?.application;
  useEffect(() => {
    let active = true;
    const request =
      view === "directory"
        ? allOrganizations().then((rows) => {
            if (active) {
              setDirectory(rows);
              setLoadError(false);
            }
          })
        : getOrganizations().then((rows) => {
            if (active) {
              setData(rows);
              setLoadError(false);
            }
          });
    void request.catch(() => {
      if (active) setLoadError(true);
    });
    return () => {
      active = false;
    };
  }, [revision, view]);
  useEffect(() => {
    const check = () => {
      const next = tokenOf();
      if (!next) return;
      setLinked(undefined);
      setLinkDown(false);
      setToken(next);
      setLinkTry((n) => n + 1);
    };
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  useEffect(() => {
    if (!token) return;
    let active = true;
    void organizationLink(token).then(
      (org) => {
        if (active) setLinked(org.name);
      },
      (e: Error) => {
        if (!active) return;
        if (e.message === "404" || e.message === "400") setLinked("");
        else setLinkDown(true);
      },
    );
    return () => {
      active = false;
    };
  }, [token, linkTry]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleting) onClose();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose, deleting]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState<Application[] | "error" | null>(null);
  const [retry, setRetry] = useState(0);
  const [applying, setApplying] = useState(false);
  const [memberOf, setMemberOf] = useState("");
  const [members, setMembers] = useState<Person[]>([]);
  const [users, setUsers] = useState<Person[]>([]);
  const [outgoing, setOutgoing] = useState<Person[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ view: typeof view; text: string }>();
  const message = feedback?.view === view ? feedback.text : "";
  const setMessage = useCallback((text: string) => setFeedback({ view, text }), [view]);
  const managed = organizations.find((org) => org.id === memberOf);
  const canManage = !!managed?.owner && (managed.owner === me.id || me.admin);
  const managedId = managed?.id;

  useEffect(() => {
    if (!me.admin || view !== "review") return;
    let active = true;
    void organizationApplications().then(
      (rows) => {
        if (active) setPending(rows);
      },
      () => {
        if (active) setPending("error");
      },
    );
    return () => {
      active = false;
    };
  }, [me.admin, view, retry]);

  useEffect(() => {
    if (!managedId) return;
    let active = true;
    if (canManage)
      void organizationUsers(managedId).then(
        (people) => {
          if (active) setUsers(people);
        },
        () => {
          if (active) setMessage(tr("Не удалось загрузить участников"));
        },
      );
    const refresh = () => {
      void organizationMembers(managedId).then(
        (people) => {
          if (active) setMembers(people);
        },
        () => {
          if (active) setMessage(tr("Не удалось загрузить участников"));
        },
      );
      if (canManage)
        void organizationInvitations(managedId).then(
          (people) => {
            if (active) setOutgoing(people);
          },
          () => {
            if (active) setMessage(tr("Не удалось загрузить приглашения"));
          },
        );
    };
    refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [managedId, canManage, setMessage]);

  useEffect(() => {
    if (view !== "directory" || !me.admin) return;
    let active = true;
    const timer = window.setInterval(() => {
      void allOrganizations().then(
        (rows) => {
          if (active) setDirectory(rows);
        },
        () => {},
      );
    }, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [view, me.admin]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch {
      setMessage(tr("Не удалось выполнить действие"));
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <>
      <div className="backdrop" onMouseDown={onClose}>
        <section
          className="dialog tadmin org-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={tr("Мои организации")}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <header className="tadmin-head">
            <div className="org-heading">
              <span className="org-emblem" aria-hidden="true">
                <UsersIcon />
              </span>
              <h2>{tr("Мои организации")}</h2>
            </div>
            <button autoFocus className="tadmin-x" aria-label={tr("Закрыть")} onClick={onClose}>
              ×
            </button>
          </header>
          {me.admin && (
            <nav className="tadmin-filters">
              {(["manage", "review", "directory"] as const).map((item) => (
                <button
                  key={item}
                  className={view === item ? "mv active" : "mv"}
                  aria-pressed={view === item}
                  onClick={() => {
                    if (item === view) return;
                    setFeedback(undefined);
                    setView(item);
                  }}
                >
                  {item === "manage" ? (
                    <UsersIcon />
                  ) : item === "review" ? (
                    <InboxIcon />
                  ) : (
                    <UsersIcon />
                  )}
                  {tr(
                    item === "manage"
                      ? "Мои организации"
                      : item === "review"
                        ? "Заявки организаций"
                        : "Все организации",
                  )}
                </button>
              ))}
            </nav>
          )}
          <div className="tadmin-body tac-organizations">
            {loadError && (
              <p role="status">
                {tr("Не удалось загрузить организации")}{" "}
                <button onClick={reload}>{tr("Повторить")}</button>
              </p>
            )}
            {token && (
              <article className="tac-org-card org-invite">
                <b className="org-card-title">
                  <LinkIcon />
                  {linkDown
                    ? tr("Не удалось загрузить приглашение")
                    : linked === ""
                      ? tr("Ссылка устарела")
                      : (linked ?? tr("Загрузка..."))}
                </b>
                {linkDown && (
                  <button
                    onClick={() => {
                      setLinkDown(false);
                      setLinkTry((n) => n + 1);
                    }}
                  >
                    {tr("Повторить")}
                  </button>
                )}
                {linked && (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await organizationLink(token, true);
                        history.replaceState(null, "", location.pathname + location.search);
                        setToken(undefined);
                        reload();
                        setMessage(tr("Ты вступил в организацию"));
                      })
                    }
                  >
                    {tr("Вступить в организацию")}
                  </button>
                )}
              </article>
            )}
            {view === "directory" &&
              me.admin &&
              (directory?.map((org) => (
                <details className="tac-org-card" key={org.id}>
                  <summary>
                    <span>{org.name}</span>
                    <span className="tac-chip">
                      <UsersIcon />
                      {org.count}
                    </span>
                  </summary>
                  <ul className="tac-people">
                    {org.members.map((person) => (
                      <li key={person.id}>
                        <Player person={person} />
                      </li>
                    ))}
                  </ul>
                  {org.owner && (
                    <button className="org-delete" disabled={busy} onClick={() => setDeleting(org)}>
                      {tr("Удалить организацию")}
                    </button>
                  )}
                </details>
              )) ??
                (!loadError && <p>{tr("Загрузка...")}</p>))}
            {view === "manage" &&
              data?.invitations.map((invite) => (
                <article className="tac-org-card org-invite" key={invite.id}>
                  <b className="org-card-title">
                    <InboxIcon />
                    {invite.name}
                  </b>
                  <div className="dialog-actions">
                    {[false, true].map((accept) => (
                      <button
                        key={String(accept)}
                        disabled={busy}
                        className={accept ? "primary" : undefined}
                        onClick={() =>
                          void run(async () => {
                            await respondOrganizationInvite(invite.id, accept);
                            reload();
                          })
                        }
                      >
                        {tr(accept ? "Принять" : "Отклонить")}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            {message && (
              <p className="org-feedback" role="status">
                {message}
              </p>
            )}
            {view === "manage" && !data && !loadError && <p>{tr("Загрузка...")}</p>}
            {view === "manage" && data && (
              <>
                {!organizations.length && (
                  <div className="org-empty">
                    <UsersIcon />
                    <p>{tr("Ты пока не состоишь в организациях")}</p>
                  </div>
                )}
                {organizations.map((org) => (
                  <article className="org-membership" key={org.id}>
                    <button
                      className="org-membership-toggle"
                      aria-expanded={memberOf === org.id}
                      onClick={() => {
                        const next = memberOf === org.id ? "" : org.id;
                        setMemberOf(next);
                        setMembers([]);
                        setUsers([]);
                        setOutgoing([]);
                        setSearch("");
                        setShareLink("");
                      }}
                    >
                      <span className="org-emblem" aria-hidden="true">
                        <ShieldIcon />
                      </span>
                      <strong>{org.name}</strong>
                      <span className="org-chevron" aria-hidden="true">
                        ›
                      </span>
                    </button>
                    {managed?.id === org.id && (
                      <div className="org-membership-body">
                        <ul className="tac-people">
                          {members.map((person) => (
                            <li key={person.id}>
                              <Player person={person} />
                              {canManage && person.id !== managed.owner && (
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    void run(async () =>
                                      setMembers(
                                        await changeOrganizationMember(
                                          managed.id,
                                          person.id,
                                          false,
                                        ),
                                      ),
                                    )
                                  }
                                >
                                  {tr("Исключить")}
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                        {canManage && (
                          <div className="org-invite-tools">
                            <input
                              aria-label={tr("Поиск участников")}
                              placeholder={tr("Поиск участников")}
                              value={search}
                              onChange={(event) => setSearch(event.target.value)}
                            />
                            <ul className="tac-people tac-org-results">
                              {users
                                .filter(
                                  (person) =>
                                    person.id !== me.id &&
                                    !members.some((member) => member.id === person.id) &&
                                    person.name.toLowerCase().includes(search.trim().toLowerCase()),
                                )
                                .map((person) => {
                                  const invited = outgoing.some((item) => item.id === person.id);
                                  return (
                                    <li key={person.id}>
                                      <img
                                        className="tac-ava"
                                        alt=""
                                        src={avatar({
                                          id: person.id,
                                          avatar: person.avatar ?? null,
                                        })}
                                      />
                                      <span className="grow">{person.name}</span>
                                      <button
                                        disabled={busy}
                                        onClick={() =>
                                          void run(async () => {
                                            if (invited) {
                                              await cancelOrganizationInvite(managed.id, person.id);
                                              setOutgoing((previous) =>
                                                previous.filter((item) => item.id !== person.id),
                                              );
                                            } else {
                                              await inviteOrganizationMember(managed.id, person.id);
                                              setOutgoing((previous) => [...previous, person]);
                                            }
                                          })
                                        }
                                      >
                                        {tr(invited ? "Отменить приглашение" : "Пригласить")}
                                      </button>
                                    </li>
                                  );
                                })}
                            </ul>
                            <button
                              className="org-link-button"
                              disabled={busy}
                              onClick={() =>
                                void run(async () => {
                                  const { token } = await makeOrganizationLink(managed.id);
                                  setShareLink(
                                    location.origin + location.pathname + "#organization=" + token,
                                  );
                                })
                              }
                            >
                              <LinkIcon />
                              {tr("Создать ссылку на 24 часа")}
                            </button>
                            {shareLink && (
                              <div className="tac-save">
                                <input
                                  readOnly
                                  aria-label={tr("Ссылка для вступления")}
                                  value={shareLink}
                                  onFocus={(event) => event.target.select()}
                                />
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    void run(async () => {
                                      await navigator.clipboard.writeText(shareLink);
                                      setMessage(tr("Ссылка скопирована"));
                                    })
                                  }
                                >
                                  {tr("Копировать")}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                        {canManage && (
                          <button
                            className="org-delete"
                            disabled={busy}
                            onClick={() => setDeleting(org)}
                          >
                            {tr("Удалить организацию")}
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
                {application?.status === "pending" && (
                  <div className="tac-org-card">
                    <div className="tac-org-row">
                      <b>{application.name}</b>
                      <span className="tac-chip wait">{tr("На рассмотрении")}</span>
                    </div>
                    {application.reply && <p>{application.reply}</p>}
                  </div>
                )}
                {(!application || application.status === "rejected") && !applying && (
                  <button className="primary org-create-button" onClick={() => setApplying(true)}>
                    <PlusIcon />
                    {tr("Создать организацию")}
                  </button>
                )}
                {(!application || application.status === "rejected") && applying && (
                  <form
                    className="tac-org-card"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void run(async () => {
                        const result = await applyOrganization(name.trim(), description.trim());
                        setName("");
                        setDescription("");
                        setApplying(false);
                        setMessage(
                          tr(
                            result.notified || result.notification === "disabled"
                              ? "Заявка отправлена"
                              : "Заявка сохранена. Уведомление в Discord не доставлено.",
                          ),
                        );
                        reload();
                      });
                    }}
                  >
                    <b>{tr("Заявка на создание организации")}</b>
                    <input
                      autoFocus
                      required
                      maxLength={64}
                      aria-label={tr("Название организации")}
                      placeholder={tr("Название организации")}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                    <textarea
                      required
                      maxLength={1000}
                      aria-label={tr("Об организации")}
                      placeholder={tr("Об организации")}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                    />
                    <div className="dialog-actions">
                      <button type="button" disabled={busy} onClick={() => setApplying(false)}>
                        {tr("Отмена")}
                      </button>
                      <button
                        className="primary"
                        disabled={busy || !name.trim() || !description.trim()}
                      >
                        {tr("Отправить заявку")}
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
            {me.admin && view === "review" && (
              <>
                {pending === null && <p role="status">{tr("Загрузка...")}</p>}
                {pending === "error" && (
                  <p role="status">
                    {tr("Не удалось загрузить заявки")}{" "}
                    <button
                      onClick={() => {
                        setPending(null);
                        setRetry(retry + 1);
                      }}
                    >
                      {tr("Повторить")}
                    </button>
                  </p>
                )}
                {Array.isArray(pending) && !pending.length && (
                  <div className="org-empty">
                    <InboxIcon />
                    <p>{tr("Нет заявок на рассмотрении")}</p>
                  </div>
                )}
                {Array.isArray(pending) &&
                  pending.map((row) => (
                    <article className="tac-org-card" key={row.id}>
                      <b>{row.name}</b>
                      <span className="muted">{row.applicantName}</span>
                      <p>{row.description}</p>
                      <textarea
                        aria-label={tr("Ответ заявителю")}
                        placeholder={tr("Ответ заявителю")}
                        maxLength={500}
                        value={answers[row.id] ?? ""}
                        onChange={(event) =>
                          setAnswers({ ...answers, [row.id]: event.target.value })
                        }
                      />
                      <div className="dialog-actions">
                        {(["approved", "rejected"] as const).map((status) => (
                          <button
                            key={status}
                            className={status === "approved" ? "primary" : "danger"}
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await reviewOrganization(row.id, status, answers[row.id] ?? "");
                                setPending(pending.filter((item) => item.id !== row.id));
                                setMessage(tr(status === "approved" ? "Одобрена" : "Отклонена"));
                                reload();
                              })
                            }
                          >
                            {tr(status === "approved" ? "Одобрить" : "Отклонить")}
                          </button>
                        ))}
                      </div>
                    </article>
                  ))}
              </>
            )}
          </div>
        </section>
      </div>
      {deleting && (
        <ConfirmDialog
          title={tr("Удалить организацию")}
          text={tr(
            "Организация «{name}», её тактики и приглашения будут удалены без возможности восстановления.",
            { name: deleting.name },
          )}
          confirm={tr("Удалить")}
          onCancel={() => setDeleting(undefined)}
          onConfirm={() => {
            const id = deleting.id;
            setDeleting(undefined);
            void run(async () => {
              await deleteOrganization(id);
              setDirectory((rows) => rows?.filter((org) => org.id !== id));
              setData(
                (current) =>
                  current && {
                    ...current,
                    organizations: current.organizations.filter((org) => org.id !== id),
                  },
              );
              setMemberOf("");
              reload();
              setMessage(tr("Организация удалена"));
            });
          }}
        />
      )}
    </>,
    document.body,
  );
}
