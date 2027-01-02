import type { DatabaseSync } from "node:sqlite";
import type { Person, User } from "./db.ts";

export const clanOrganization = { id: "clan", name: "ПЕХ ЭЛИТА", owner: null };

type Application = {
  id: number;
  applicant: string;
  name: string;
  description: string;
  status: "pending" | "approved" | "rejected";
  reply: string | null;
};

export function organizations(db: DatabaseSync) {
  db.exec(`
    create table if not exists organization_applications (
      id integer primary key,
      applicant text not null,
      name text not null,
      description text not null,
      status text not null default 'pending',
      reply text,
      reviewer text
    );
    create unique index if not exists organization_application_active
      on organization_applications(applicant) where status in ('pending', 'approved');
    create table if not exists organizations (
      id text primary key,
      name text not null,
      owner text not null unique
    );
    create table if not exists organization_members (
      organization text not null references organizations(id),
      user text not null references users(id),
      primary key (organization, user)
    );
    create table if not exists organization_invites (
      organization text not null references organizations(id) on delete cascade,
      user text not null references users(id),
      invited_by text not null references users(id),
      primary key (organization, user)
    );
    create index if not exists organization_member_user on organization_members(user);
    create table if not exists organization_links (
      token text primary key,
      organization text not null unique references organizations(id) on delete cascade,
      expires integer not null
    );
  `);

  const mine = db.prepare(
    "select id, applicant, name, description, status, reply from organization_applications where applicant = ? and status != 'deleted' order by id desc limit 1",
  );
  const submit = db.prepare(
    "insert into organization_applications (applicant, name, description) values (?, ?, ?) on conflict do nothing",
  );
  const application = db.prepare("select * from organization_applications where id = ?");
  const review = db.prepare(
    "update organization_applications set status = ?, reply = ?, reviewer = ? where id = ?",
  );
  const create = db.prepare("insert into organizations (id, name, owner) values (?, ?, ?)");
  const add = db.prepare(
    "insert or ignore into organization_members (organization, user) values (?, ?)",
  );
  const invite = db.prepare(
    "insert into organization_invites (organization, user, invited_by) values (?, ?, ?) on conflict do nothing",
  );
  const invitations = db.prepare(
    "select i.organization as id, o.name, i.invited_by as invitedBy from organization_invites i join organizations o on o.id = i.organization where i.user = ? order by o.name",
  );
  const outgoingInvitations = db.prepare(`select u.id, u.name, u.avatar from organization_invites i
    join users u on u.id=i.user where i.organization=? order by u.name`);
  const hasInvite = db.prepare(
    "select 1 from organization_invites where organization = ? and user = ?",
  );
  const acceptInvite = db.prepare(
    "delete from organization_invites where organization = ? and user = ?",
  );
  const saveLink = db.prepare(`insert into organization_links values (?, ?, ?)
    on conflict(organization) do update set token=excluded.token, expires=excluded.expires`);
  const findLink = db.prepare(`select o.id, o.name from organization_links l
    join organizations o on o.id=l.organization where l.token=? and l.expires>?`);
  const dropLink = db.prepare("delete from organization_links where organization = ?");
  const owned = db.prepare("select 1 from organizations where id = ? and owner = ?");
  const has = db.prepare("select 1 from organization_members where organization = ? and user = ?");
  const get = db.prepare("select id, name, owner from organizations where id = ?");
  const list = db.prepare(`select o.id, o.name, o.owner from organizations o
    join organization_members m on m.organization = o.id where m.user = ? order by o.name`);
  const allOrganizations = db.prepare(`select o.id, o.name, o.owner, count(m.user) as count
    from organizations o left join organization_members m on m.organization = o.id
    group by o.id order by o.name`);
  const allMembers = db.prepare(`select u.id, u.name, u.avatar from organization_members m
    join users u on u.id=m.user where m.organization=? order by u.name`);
  const clanMembers = db.prepare(`select u.id, u.name, u.avatar from users u
    where exists (select 1 from sessions s where s.user=u.id and s.expires>? and s.clan = 1)
    order by u.name`);
  const members = db.prepare(`select u.id, u.name, u.avatar from organization_members m
    join users u on u.id = m.user where m.organization = ? order by u.name`);
  const remove = db.prepare("delete from organization_members where organization = ? and user = ?");
  const removeMembers = db.prepare("delete from organization_members where organization = ?");
  const removeInvites = db.prepare("delete from organization_invites where organization = ?");
  const removeOrganization = db.prepare("delete from organizations where id = ?");
  const closeApplication = db.prepare(
    "update organization_applications set status = 'deleted' where applicant = ? and status = 'approved'",
  );
  const pending = db.prepare(`select a.*, u.name as applicantName from organization_applications a
    join users u on u.id = a.applicant where a.status = 'pending' order by a.id`);

  return {
    mine: (user: string) => mine.get(user) as Application | undefined,
    submit(user: string, name: string, description: string) {
      const row = submit.run(user, name, description);
      return row.changes ? Number(row.lastInsertRowid) : null;
    },
    pending: () => pending.all(),
    review(id: number, decision: "approved" | "rejected", reply: string, reviewer: string) {
      db.exec("begin immediate");
      try {
        const row = application.get(id) as Application | undefined;
        if (row?.status !== "pending") {
          db.exec("rollback");
          return false;
        }
        if (decision === "approved") {
          const org = crypto.randomUUID();
          create.run(org, row.name, row.applicant);
          add.run(org, row.applicant);
        }
        review.run(decision, reply, reviewer, id);
        db.exec("commit");
        return true;
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    },
    get: (id: string) => get.get(id) as { id: string; name: string; owner: string } | undefined,
    list: (user: User) => [
      ...(user.clan ? [clanOrganization] : []),
      ...(list.all(user.id) as { id: string; name: string; owner: string }[]),
    ],
    all: (clan: Person[]) => {
      const rows = allOrganizations.all() as {
        id: string;
        name: string;
        owner: string;
        count: number;
      }[];
      return [
        { ...clanOrganization, count: clan.length, members: clan },
        ...rows.map((o) => ({ ...o, members: allMembers.all(o.id) as Person[] })),
      ];
    },
    isMember: (id: string, user: string) => !!has.get(id, user),
    members: (id: string) =>
      (id === "clan" ? clanMembers.all(Date.now()) : members.all(id)) as Person[],
    add(id: string, user: string, invitedBy: string) {
      return Number(invite.run(id, user, invitedBy).changes) > 0;
    },
    invitations: (user: string) => invitations.all(user),
    outgoingInvitations: (id: string) => outgoingInvitations.all(id) as Person[],
    cancelInvite: (id: string, user: string) => Number(acceptInvite.run(id, user).changes) > 0,
    makeLink(id: string) {
      const token = crypto.randomUUID();
      saveLink.run(token, id, Date.now() + 86400000);
      return { token };
    },
    link: (token: string) =>
      findLink.get(token, Date.now()) as { id: string; name: string } | undefined,
    join(id: string, user: string) {
      add.run(id, user);
      acceptInvite.run(id, user);
    },
    accept: (id: string, user: string) => {
      if (!hasInvite.get(id, user)) return false;
      add.run(id, user);
      acceptInvite.run(id, user);
      return true;
    },
    decline: (id: string, user: string) => Number(acceptInvite.run(id, user).changes) > 0,
    remove(id: string, user: string) {
      remove.run(id, user);
      dropLink.run(id);
    },
    owns: (id: string | null, user: string) => !!id && !!owned.get(id, user),
    delete(id: string, owner: string) {
      removeInvites.run(id);
      removeMembers.run(id);
      removeOrganization.run(id);
      closeApplication.run(owner);
    },
  };
}
