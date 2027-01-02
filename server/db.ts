import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { organizations } from "./organizations-db.ts";

export type Ticket = {
  id: number;
  user: string;
  level: string;
  body: string;
  at: number;
  key: string;
  status: string;
  reply: string | null;
  by: string | null;
  changed: number | null;
  msg: string | null;
  card: string | null;
};
export type Brief = Pick<Ticket, "id" | "status" | "reply" | "at" | "changed" | "body">;

export type Plan = { v: 1; m: string; l: string; o: unknown[]; d: unknown[] };

export type Vis = "private" | "clan" | "public";

export type Tactic = {
  id: string;
  map: string;
  layer: string;
  name: string;
  author: string | null;
  by: string | null;
  pic: string | null;
  vis: Vis;
  organization: string | null;
  created: number;
  updated: number;
  editors: Person[];
  invited: Person[];
};

export type Person = { id: string; name: string; avatar: string | null };

export type Version = { id: number; at: number; by: string | null };

export type Invite = {
  id: string;
  name: string;
  map: string;
  layer: string;
  by: string;
  at: number;
};

export type User = {
  id: string;
  name: string;
  avatar: string | null;
  admin: boolean;
  clan: boolean;
  watch: boolean;
};

export type Kind = "guest" | "user" | "clan" | "admin";

export const SHARE_TTL = 7 * 24 * 3600 * 1000;
export const SHARE_MAX = 30 * 24 * 3600 * 1000;
export const LINK_TTL = 24 * 3600 * 1000;
export const TRASH_TTL = 30 * 24 * 3600 * 1000;
const KEEP = 30;
const ROOM_SNAP = 10 * 60 * 1000;

const shareId = (json: string) =>
  createHash("sha256").update(json).digest("base64url").slice(0, 10);

const COLS =
  "t.id, t.map, t.layer, t.name, t.author, u.name as by, u.avatar as pic, t.vis, t.organization, t.created, t.updated";
const FROM = "tactics t left join users u on u.id = t.author";

export function open(file: string) {
  const db = new DatabaseSync(file);
  db.exec(`
    pragma journal_mode = wal;
    create table if not exists tactics (
      id text primary key,
      map text not null,
      layer text not null,
      name text not null,
      plan text not null,
      author text,
      created integer not null,
      updated integer not null
    );
    create index if not exists tactics_map on tactics (map, updated desc);
    create index if not exists tactics_author on tactics (author);
    create table if not exists users (
      id text primary key,
      name text not null,
      avatar text
    );
    create table if not exists editors (
      tactic text not null,
      user text not null,
      primary key (tactic, user)
    );
    create table if not exists revoked_editors (
      tactic text not null,
      user text not null,
      primary key (tactic, user)
    );
    create table if not exists shares (
      id text primary key,
      plan text not null,
      author text,
      created integer not null,
      used integer not null
    );
    create index if not exists shares_used on shares (used);
    create index if not exists shares_author on shares (author);
    create index if not exists shares_created on shares (created);
    create table if not exists docs (
      tactic text primary key,
      state blob not null
    );
    create table if not exists versions (
      id integer primary key autoincrement,
      tactic text not null,
      plan text not null,
      editor text,
      at integer not null,
      taken integer not null
    );
    create index if not exists versions_tactic on versions (tactic, id desc);
    create table if not exists invites (
      tactic text not null,
      user text not null,
      by text not null,
      at integer not null,
      primary key (tactic, user)
    );
    create table if not exists reports (
      id integer primary key autoincrement,
      user text not null,
      level text not null,
      body text not null,
      at integer not null
    );
    create table if not exists links (
      token text primary key,
      tactic text not null,
      by text not null,
      expires integer not null
    );
    create table if not exists sessions (
      id text primary key,
      user text not null,
      admin integer not null,
      expires integer not null
    );
    create table if not exists visits (
      day text not null,
      who text not null,
      dev text not null,
      kind text not null,
      hits integer not null,
      first integer not null,
      last integer not null,
      primary key (day, who)
    );
    create index if not exists visits_who on visits (who, day);
    create table if not exists uk (
      key text primary key,
      value text not null,
      done integer not null,
      by text not null,
      at integer not null
    );
    create table if not exists salts (
      day text primary key,
      salt text not null
    );
  `);
  const ucols = db.prepare("pragma table_info(users)").all() as {
    name: string;
  }[];
  if (!ucols.some((c) => c.name === "joined"))
    db.exec("alter table users add column joined integer");
  if (!ucols.some((c) => c.name === "clan"))
    db.exec("alter table users add column clan integer not null default 0");
  const cols = db.prepare("pragma table_info(tactics)").all() as {
    name: string;
  }[];
  for (const [col, def] of [
    ["public", "integer not null default 0"],
    ["editor", "text"],
    ["deleted", "integer"],
    ["organization", "text"],
  ])
    if (!cols.some((c) => c.name === col)) db.exec(`alter table tactics add column ${col} ${def}`);
  if (!cols.some((c) => c.name === "vis")) {
    db.exec(`alter table tactics add column vis text not null default 'private'`);
    db.exec(`update tactics set vis = 'clan' where public = 1`);
  }
  const rcols = db.prepare("pragma table_info(reports)").all() as { name: string }[];
  for (const [col, def] of [
    ["key", "text not null default ''"],
    ["status", "text not null default 'open'"],
    ["reply", "text"],
    ["by", "text"],
    ["changed", "integer"],
    ["msg", "text"],
    ["card", "text"],
  ])
    if (!rcols.some((c) => c.name === col)) db.exec(`alter table reports add column ${col} ${def}`);
  if (!db.prepare("select 1 from sqlite_master where type = 'table' and name = 'report_log'").get())
    db.exec(`
      create table report_log (
        id integer primary key autoincrement,
        report integer not null,
        status text not null,
        by text not null default '',
        reply text,
        at integer not null,
        via text not null default ''
      );
      create index report_log_report on report_log (report, id);
      insert into report_log (report, status, by, at) select id, 'open', user, at from reports order by id;
      insert into report_log (report, status, by, reply, at)
        select id, status, coalesce(by, ''), reply, coalesce(changed, at) from reports where status <> 'open' order by id;
    `);
  const scols = db.prepare("pragma table_info(sessions)").all() as {
    name: string;
  }[];
  if (!scols.some((c) => c.name === "clan"))
    db.exec(`alter table sessions add column clan integer not null default 0`);
  if (!scols.some((c) => c.name === "watch"))
    db.exec(`alter table sessions add column watch integer not null default 0`);
  if (!scols.some((c) => c.name === "token")) db.exec(`alter table sessions add column token text`);
  if (!scols.some((c) => c.name === "checked"))
    db.exec(`alter table sessions add column checked integer not null default 0`);
  const { user_version } = db.prepare("pragma user_version").get() as { user_version: number };
  if (user_version < 1)
    db.exec(
      "begin immediate; update sessions set clan = 0, checked = 0; pragma user_version = 1; commit",
    );
  if (user_version < 2)
    db.exec(
      "begin immediate; update users set clan = 1 where id in (select user from sessions where clan or admin); pragma user_version = 2; commit",
    );
  const orgs = organizations(db);
  db.exec("create index if not exists tactics_organization on tactics (organization, map)");
  const q = {
    organization: db.prepare(
      `select ${COLS} from ${FROM} where t.organization = ? and (? = '' or t.map = ?) and t.deleted is null order by t.updated desc`,
    ),
    orgOf: db.prepare("select organization from tactics where id = ?"),
    orgTactics: db.prepare("select id from tactics where organization = ? and deleted is null"),
    ukEdits: db.prepare("select key, value, done from uk order by at"),
    saveUk: db.prepare(
      "insert into uk (key, value, done, by, at) values (?, ?, ?, ?, ?) on conflict (key) do update set value = excluded.value, done = excluded.done, by = excluded.by, at = excluded.at",
    ),
    dropUk: db.prepare("delete from uk where key = ?"),
    own: db.prepare(
      `select ${COLS} from ${FROM} where (? = '' or t.map = ?) and t.deleted is null and t.organization is null and (t.author = ? or exists (select 1 from editors e where e.tactic = t.id and e.user = ?)) order by t.updated desc`,
    ),
    clan: db.prepare(
      `select ${COLS} from ${FROM} where (? = '' or t.map = ?) and t.deleted is null and t.vis = 'clan' order by t.updated desc`,
    ),
    pub: db.prepare(
      `select ${COLS} from ${FROM} where (? = '' or t.map = ?) and t.deleted is null and t.vis = 'public' order by t.updated desc`,
    ),
    setVis: db.prepare("update tactics set vis = ? where id = ?"),
    get: db.prepare(`select ${COLS}, t.plan from ${FROM} where t.id = ? and t.deleted is null`),
    trash: db.prepare(
      `select ${COLS}, t.deleted from ${FROM} where (? = '' or t.map = ?) and t.deleted is not null and (t.author = ? or ?) order by t.deleted desc`,
    ),
    bin: db.prepare("update tactics set deleted = ? where id = ?"),
    gone: db.prepare("select id from tactics where deleted <= ?"),
    ownerAny: db.prepare("select author, deleted from tactics where id = ?"),
    snap: db.prepare(
      "insert into versions (tactic, plan, editor, at, taken) select id, plan, editor, updated, ? from tactics where id = ?",
    ),
    prune: db.prepare(
      "delete from versions where tactic = ? and id not in (select id from versions where tactic = ? order by id desc limit ?)",
    ),
    taken: db.prepare("select max(taken) as t from versions where tactic = ?"),
    versions: db.prepare(
      "select v.id, v.at, u.name as by from versions v left join users u on u.id = v.editor where v.tactic = ? order by v.id desc",
    ),
    version: db.prepare("select plan from versions where id = ? and tactic = ?"),
    dropVersions: db.prepare("delete from versions where tactic = ?"),
    add: db.prepare(
      "insert into tactics (id, map, layer, name, plan, author, editor, vis, organization, created, updated) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ),
    name: db.prepare("update tactics set name = ?, updated = ? where id = ?"),
    plan: db.prepare(
      "update tactics set map = ?, layer = ?, plan = ?, updated = ?, editor = coalesce(?, editor) where id = ?",
    ),
    del: db.prepare("delete from tactics where id = ?"),
    team: db.prepare(
      "select e.tactic, u.id, u.name, u.avatar from editors e join tactics t on t.id = e.tactic join users u on u.id = e.user where ? = '' or t.map = ?",
    ),
    teamOf: db.prepare(
      "select u.id, u.name, u.avatar from editors e join users u on u.id = e.user where e.tactic = ?",
    ),
    isEditor: db.prepare("select 1 from editors where tactic = ? and user = ?"),
    addEditor: db.prepare("insert or ignore into editors (tactic, user) values (?, ?)"),
    delEditor: db.prepare("delete from editors where tactic = ? and user = ?"),
    dropTeam: db.prepare("delete from editors where tactic = ?"),
    revokeEditor: db.prepare("insert or ignore into revoked_editors (tactic, user) values (?, ?)"),
    clearEditorRevocation: db.prepare("delete from revoked_editors where tactic = ? and user = ?"),
    isRevokedEditor: db.prepare("select 1 from revoked_editors where tactic = ? and user = ?"),
    dropRevokedEditors: db.prepare("delete from revoked_editors where tactic = ?"),
    invite: db.prepare(
      "insert into invites (tactic, user, by, at) values (?, ?, ?, ?) on conflict (tactic, user) do update set by = excluded.by, at = excluded.at",
    ),
    invites: db.prepare(
      "select i.tactic as id, t.name, t.map, t.layer, u.name as by, i.at from invites i join tactics t on t.id = i.tactic join users u on u.id = i.by where i.user = ? and t.deleted is null and t.author <> i.user and not exists (select 1 from editors e where e.tactic = i.tactic and e.user = i.user) order by i.at desc limit 10",
    ),
    dismiss: db.prepare("delete from invites where tactic = ? and user = ?"),
    hasInvite: db.prepare("select 1 from invites where tactic = ? and user = ?"),
    invited: db.prepare(
      "select i.tactic, u.id, u.name, u.avatar from invites i join tactics t on t.id = i.tactic join users u on u.id = i.user where ? = '' or t.map = ?",
    ),
    invitedOf: db.prepare(
      "select u.id, u.name, u.avatar from invites i join users u on u.id = i.user where i.tactic = ?",
    ),
    addLink: db.prepare("insert into links (token, tactic, by, expires) values (?, ?, ?, ?)"),
    link: db.prepare(
      "select l.tactic as id, t.name, t.map, t.layer, u.name as by from links l join tactics t on t.id = l.tactic join users u on u.id = l.by where l.token = ? and l.expires > ? and t.deleted is null",
    ),
    staleLinks: db.prepare("delete from links where expires <= ?"),
    dropLinks: db.prepare("delete from links where tactic = ?"),
    dropInvites: db.prepare("delete from invites where tactic = ?"),
    users: db.prepare("select id, name, avatar from users order by name collate nocase"),
    hasUser: db.prepare("select 1 from users where id = ?"),
    person: db.prepare("select name, avatar from users where id = ?"),
    doc: db.prepare("select state from docs where tactic = ?"),
    docSize: db.prepare(
      "select length(cast(plan as blob)) as plan, coalesce((select length(state) from docs where tactic = tactics.id), 0) as state from tactics where id = ?",
    ),
    saveDoc: db.prepare(
      "insert into docs (tactic, state) values (?, ?) on conflict (tactic) do update set state = excluded.state",
    ),
    dropDoc: db.prepare("delete from docs where tactic = ?"),
    share: db.prepare(
      "insert into shares (id, plan, author, created, used) values (?, ?, ?, ?, ?) on conflict (id) do update set used = excluded.used, created = excluded.created",
    ),
    shared: db.prepare("select plan from shares where id = ? and used > ? and created > ?"),
    touch: db.prepare("update shares set used = ? where id = ?"),
    stale: db.prepare("delete from shares where used <= ? or created <= ?"),
    shares: db.prepare("select count(*) as n from shares"),
    sharesOf: db.prepare("select count(*) as n from shares where author = ?"),
    map: db.prepare("select map from tactics where id = ?"),
    owner: db.prepare("select author from tactics where id = ? and deleted is null"),
    size: db.prepare(
      `select
        (select coalesce(sum(length(cast(plan as blob))), 0) from tactics where author = ?) +
        (select coalesce(sum(length(d.state)), 0) from docs d join tactics t on t.id = d.tactic where t.author = ?) +
        (select coalesce(sum(length(cast(v.plan as blob))), 0) from versions v join tactics t on t.id = v.tactic where t.author = ?) +
        (select coalesce(sum(length(cast(plan as blob))), 0) from shares where author = ?) as n`,
    ),
    oldest: db.prepare(
      "select v.id, length(cast(v.plan as blob)) as n from versions v join tactics t on t.id = v.tactic where t.author = ? order by v.id",
    ),
    dropVersion: db.prepare("delete from versions where id = ?"),
    clanOf: db.prepare("select clan as n from users where id = ?"),
    setMember: db.prepare("update users set clan = ? where id = ?"),
    report: db.prepare("insert into reports (user, level, body, at, key) values (?, ?, ?, ?, ?)"),
    setCard: db.prepare("update reports set msg = ?, card = ? where id = ?"),
    addLog: db.prepare(
      "insert into report_log (report, status, by, reply, at, via) values (?, ?, ?, ?, ?, ?)",
    ),
    logOf: db.prepare(
      "select l.status, l.by, u.name, l.reply, l.at, l.via from report_log l left join users u on u.id = l.by where l.report = ? order by l.id",
    ),
    ticket: db.prepare("select * from reports where id = ?"),
    fullTicket: db.prepare(
      "select r.*, u.name as author, u.avatar as pic, b.name as byName from reports r left join users u on u.id = r.user left join users b on b.id = r.by where r.id = ?",
    ),
    allTickets: db.prepare(
      "select r.id, r.status, r.level, substr(r.body, 1, 160) as body, r.at, r.changed, r.reply, r.user, u.name as author, b.name as byName from reports r left join users u on u.id = r.user left join users b on b.id = r.by where (? = 'all' or r.status = ?) and (? = '' or r.body like ? escape '\\') order by r.id desc limit 200",
    ),
    setStatus: db.prepare(
      "update reports set status = ?, by = ?, reply = ?, changed = ? where id = ? and status = ?",
    ),
    ticketsOf: db.prepare(
      "select id, status, reply, at, changed, substr(body, 1, 120) as body from reports where user = ? order by id desc limit 30",
    ),
    ticketBy: db.prepare(
      "select id, status, reply, at, changed, substr(body, 1, 120) as body from reports where id = ? and key = ? and key <> ''",
    ),
    visOf: db.prepare("select vis from tactics where id = ? and deleted is null"),
    count: db.prepare("select count(*) as n from tactics where deleted is null"),
    mine: db.prepare("select count(*) as n from tactics where author = ? and deleted is null"),
    user: db.prepare(
      "insert into users (id, name, avatar, joined) values (?, ?, ?, ?) on conflict (id) do update set name = excluded.name, avatar = excluded.avatar",
    ),
    salt: db.prepare("select salt from salts where day = ?"),
    addSalt: db.prepare("insert into salts (day, salt) values (?, ?) on conflict (day) do nothing"),
    oldSalts: db.prepare("delete from salts where day < ?"),
    visit: db.prepare(
      "insert into visits (day, who, dev, kind, hits, first, last) values (?, ?, ?, ?, 1, ?, ?) on conflict (day, who) do update set dev = excluded.dev, kind = excluded.kind, hits = hits + 1, last = excluded.last",
    ),
    visitDays: db.prepare(
      `select day,
        sum(kind = 'guest' and dev not in (select o.dev from visits o where o.day = v.day and o.kind <> 'guest')) as guests,
        sum(kind = 'user') as users,
        sum(kind in ('clan', 'admin')) as clan,
        sum(hits) as hits
      from visits v where day >= ? group by day`,
    ),
    visitors: db.prepare(
      "select count(distinct who) as n from visits where kind <> 'guest' and day >= ? and day < ?",
    ),
    visitRows: db.prepare("select day, who, dev, kind, first, last from visits where day >= ?"),
    newUsers: db.prepare("select count(*) as n from users where joined >= ?"),
    since: db.prepare("select min(day) as day from visits"),
    people: db.prepare(
      `select u.id, u.name, u.avatar, u.joined,
        (select max(v.last) from visits v where v.who = u.id) as last,
        (select v.kind from visits v where v.who = u.id order by v.day desc limit 1) as kind,
        (select count(*) from visits v where v.who = u.id and v.day >= ?) as days,
        (select count(*) from tactics t where t.author = u.id and t.deleted is null) as tactics
      from users u order by last desc nulls last, u.name collate nocase`,
    ),
    library: db.prepare(
      `select
        count(*) as total,
        coalesce(sum(vis = 'clan'), 0) as clan,
        coalesce(sum(vis = 'private'), 0) as private,
        coalesce(sum(vis = 'public'), 0) as public,
        coalesce(sum(created >= ?), 0) as fresh
      from tactics where deleted is null`,
    ),
    login: db.prepare(
      "insert into sessions (id, user, admin, clan, watch, token, checked, expires) values (?, ?, ?, ?, ?, ?, ?, ?)",
    ),
    sessionMeta: db.prepare("select token, checked from sessions where id = ?"),
    setClan: db.prepare("update sessions set clan = ? where user = ?"),
    setRoles: db.prepare(
      "update sessions set admin = ?, clan = ?, watch = ?, checked = ? where id = ?",
    ),
    session: db.prepare(
      "select u.id, u.name, u.avatar, s.admin, s.clan, s.watch from sessions s join users u on u.id = s.user where s.id = ? and s.expires > ?",
    ),
    logout: db.prepare("delete from sessions where id = ?"),
    expire: db.prepare("delete from sessions where expires <= ?"),
  };

  const get = (id: string) => {
    const r = q.get.get(id) as (Omit<Tactic, "editors" | "invited"> & { plan: string }) | undefined;
    return (
      r && {
        ...r,
        editors: q.teamOf.all(id) as Person[],
        invited: q.invitedOf.all(id) as Person[],
        plan: JSON.parse(r.plan) as Plan,
      }
    );
  };
  const n = (r: unknown) => Number((r as { n: number }).n);
  const snap = (id: string) => {
    q.snap.run(Date.now(), id);
    q.prune.run(id, id, KEEP);
  };
  const purge = (id: string) => {
    q.dropTeam.run(id);
    q.dropRevokedEditors.run(id);
    q.dropInvites.run(id);
    q.dropLinks.run(id);
    q.dropDoc.run(id);
    q.dropVersions.run(id);
    q.del.run(id);
  };
  const organizationOf = (id: string) =>
    (q.orgOf.get(id) as { organization: string | null } | undefined)?.organization ?? null;
  const canAccessOrganization = (id: string, user: string) => {
    const org = organizationOf(id);
    return !org || orgs.isMember(org, user);
  };
  const canEdit = (id: string, u: User | null) => {
    if (!u || !canAccessOrganization(id, u.id)) return false;
    const owner = (q.owner.get(id) as { author: string | null } | undefined)?.author;
    return owner !== undefined && (owner === u.id || u.admin || !!q.isEditor.get(id, u.id));
  };

  return {
    orgs,
    organizationOf,
    canAccessOrganization,
    organizationTactics: (org: string) => q.orgTactics.all(org) as { id: string }[],
    deleteOrganization(id: string, owner: string) {
      db.exec("begin immediate");
      try {
        const tactics = db.prepare("select id from tactics where organization = ?").all(id) as {
          id: string;
        }[];
        for (const tactic of tactics) purge(tactic.id);
        orgs.delete(id, owner);
        db.exec("commit");
        return tactics;
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    },
    list(map: string, user: string | null, scope: "mine" | "clan" | "public", org?: string) {
      if (scope === "mine" && !user) return [];
      const team = q.team.all(map, map) as (Person & { tactic: string })[];
      const asked = q.invited.all(map, map) as (Person & { tactic: string })[];
      const of = (l: (Person & { tactic: string })[], id: string) =>
        l.filter((e) => e.tactic === id).map(({ id, name, avatar }) => ({ id, name, avatar }));
      const rows = org
        ? q.organization.all(org, map, map)
        : scope === "public"
          ? q.pub.all(map, map)
          : scope === "clan"
            ? q.clan.all(map, map)
            : q.own.all(map, map, user, user);
      return (rows as unknown as Omit<Tactic, "editors" | "invited">[]).map((t) => ({
        ...t,
        editors: of(team, t.id),
        invited: of(asked, t.id),
      }));
    },
    get,
    setVis: (id: string, v: Vis) => void q.setVis.run(v, id),
    add(
      name: string,
      plan: Plan,
      author: string,
      vis: Vis = "private",
      organization: string | null = null,
    ) {
      const id = crypto.randomUUID();
      const now = Date.now();
      q.add.run(
        id,
        plan.m,
        plan.l,
        name,
        JSON.stringify(plan),
        author,
        author,
        vis,
        organization,
        now,
        now,
      );
      return get(id)!;
    },
    edit(id: string, name?: string, plan?: Plan, user?: string) {
      const now = Date.now();
      if (name !== undefined) q.name.run(name, now, id);
      if (plan) {
        snap(id);
        q.plan.run(plan.m, plan.l, JSON.stringify(plan), now, user ?? null, id);
      }
      return get(id);
    },
    remove(id: string) {
      const now = Date.now();
      for (const r of q.gone.all(now - TRASH_TTL) as { id: string }[]) purge(r.id);
      return Number(q.bin.run(now, id).changes) > 0;
    },
    restore: (id: string) => void q.bin.run(null, id),
    trash: (map: string, u: User) =>
      (q.trash.all(map, map, u.id, u.admin ? 1 : 0) as unknown as Omit<Tactic, "editors">[])
        .filter((t) => canAccessOrganization(t.id, u.id))
        .map((t) => ({ ...t, editors: [] })),
    canRestore(id: string, u: User) {
      const r = q.ownerAny.get(id) as { author: string | null; deleted: number | null } | undefined;
      return (
        !!r &&
        canAccessOrganization(id, u.id) &&
        r.deleted !== null &&
        (r.author === u.id || u.admin)
      );
    },
    versions: (id: string) => q.versions.all(id) as unknown as Version[],
    version(id: string, vid: number) {
      const r = q.version.get(vid, id) as { plan: string } | undefined;
      return r && (JSON.parse(r.plan) as Plan);
    },
    isEditor: (id: string, user: string) => !!q.isEditor.get(id, user),
    isRevokedEditor: (id: string, user: string) => !!q.isRevokedEditor.get(id, user),
    addEditor(id: string, user: string) {
      q.addEditor.run(id, user);
      q.clearEditorRevocation.run(id, user);
    },
    delEditor(id: string, user: string) {
      q.revokeEditor.run(id, user);
      q.delEditor.run(id, user);
    },
    invite: (id: string, user: string, by: string) => void q.invite.run(id, user, by, Date.now()),
    invites: (user: string) =>
      (q.invites.all(user) as unknown as Invite[]).filter((t) => canAccessOrganization(t.id, user)),
    hasInvite: (id: string, user: string) => !!q.hasInvite.get(id, user),
    makeLink(id: string, by: string) {
      const now = Date.now();
      q.staleLinks.run(now);
      const token = randomBytes(18).toString("base64url");
      q.addLink.run(token, id, by, now + LINK_TTL);
      return { token, expires: now + LINK_TTL };
    },
    link: (token: string) => q.link.get(token, Date.now()) as Omit<Invite, "at"> | undefined,
    dismiss: (id: string, user: string) => void q.dismiss.run(id, user),
    users: () => q.users.all() as Omit<User, "admin" | "clan" | "watch">[],
    hasUser: (id: string) => !!q.hasUser.get(id),
    person: (id: string) => q.person.get(id) as { name: string; avatar: string | null } | undefined,
    saveUser: (u: Omit<User, "admin" | "clan" | "watch">) =>
      void q.user.run(u.id, u.name, u.avatar, Date.now()),
    salt(day: string) {
      q.oldSalts.run(day);
      q.addSalt.run(day, randomBytes(16).toString("base64url"));
      return (q.salt.get(day) as { salt: string }).salt;
    },
    visit: (day: string, who: string, dev: string, kind: Kind, at: number) =>
      void q.visit.run(day, who, dev, kind, at, at),
    visitDays: (from: string) =>
      q.visitDays.all(from) as {
        day: string;
        guests: number;
        users: number;
        clan: number;
        hits: number;
      }[],
    visitors: (from: string, to: string) => n(q.visitors.get(from, to)),
    visitRows: (from: string) =>
      q.visitRows.all(from) as {
        day: string;
        who: string;
        dev: string;
        kind: Kind;
        first: number;
        last: number;
      }[],
    newUsers: (since: number) => n(q.newUsers.get(since)),
    since: () => (q.since.get() as { day: string | null }).day,
    people: (from: string) =>
      q.people.all(from) as {
        id: string;
        name: string;
        avatar: string | null;
        joined: number | null;
        last: number | null;
        kind: Kind | null;
        days: number;
        tactics: number;
      }[],
    library: (since: number) =>
      q.library.get(since) as {
        total: number;
        clan: number;
        private: number;
        public: number;
        fresh: number;
      },
    map: (id: string) => (q.map.get(id) as { map: string } | undefined)?.map,
    doc: (id: string) => (q.doc.get(id) as { state: Uint8Array } | undefined)?.state,
    saveDoc(
      id: string,
      state: Uint8Array,
      plan: Plan,
      user: string | undefined,
      fits: (growth: number) => boolean,
    ) {
      const json = JSON.stringify(plan);
      db.exec("begin immediate");
      try {
        const old = q.docSize.get(id) as { plan: number; state: number };
        const growth = Buffer.byteLength(json) + state.byteLength - old.plan - old.state;
        if (!fits(growth)) {
          db.exec("rollback");
          return false;
        }
        const last = (q.taken.get(id) as { t: number | null }).t ?? 0;
        if (Date.now() - last > ROOM_SNAP && fits(growth + old.plan)) snap(id);
        q.saveDoc.run(id, state);
        q.plan.run(plan.m, plan.l, json, Date.now(), user ?? null, id);
        db.exec("commit");
        return true;
      } catch (err) {
        db.exec("rollback");
        throw err;
      }
    },
    dropDoc: (id: string) => void q.dropDoc.run(id),
    known: (plan: Plan) =>
      !!q.shared.get(shareId(JSON.stringify(plan)), Date.now() - SHARE_TTL, Date.now() - SHARE_MAX),
    share(plan: Plan, author: string) {
      const json = JSON.stringify(plan);
      const id = shareId(json);
      const now = Date.now();
      q.stale.run(now - SHARE_TTL, now - SHARE_MAX);
      q.share.run(id, json, author, now, now);
      return id;
    },
    shared: (id: string) => {
      const now = Date.now();
      const r = q.shared.get(id, now - SHARE_TTL, now - SHARE_MAX) as { plan: string } | undefined;
      if (r) q.touch.run(now, id);
      return r && (JSON.parse(r.plan) as Plan);
    },
    shares: () => n(q.shares.get()),
    sharesOf(user: string) {
      const now = Date.now();
      q.stale.run(now - SHARE_TTL, now - SHARE_MAX);
      return n(q.sharesOf.get(user));
    },
    usage: (user: string) => n(q.size.get(user, user, user, user)),
    report(user: string, level: string, body: string) {
      const key = randomBytes(9).toString("base64url");
      const now = Date.now();
      const id = Number(q.report.run(user, level, body, now, key).lastInsertRowid);
      q.addLog.run(id, "open", user, null, now, "site");
      return { id, key };
    },
    setCard: (id: number, msg: string, card: object) =>
      void q.setCard.run(msg, JSON.stringify(card), id),
    ticket: (id: number) => q.ticket.get(id) as Ticket | undefined,
    fullTicket: (id: number) =>
      q.fullTicket.get(id) as
        (Ticket & { author: string | null; pic: string | null; byName: string | null }) | undefined,
    allTickets(status: string, text: string) {
      const like = `%${text.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
      return q.allTickets.all(status, status, text, like);
    },
    setStatus(
      id: number,
      from: string,
      status: string,
      by: string,
      reply: string | null,
      via: string,
    ) {
      const now = Date.now();
      if (Number(q.setStatus.run(status, by, reply, now, id, from).changes) !== 1) return false;
      q.addLog.run(id, status, by, reply, now, via);
      return true;
    },
    history: (id: number) =>
      q.logOf.all(id) as {
        status: string;
        by: string;
        name: string | null;
        reply: string | null;
        at: number;
        via: string;
      }[],
    tickets(items: { id: number; key: string }[], user: string | null) {
      const out = new Map<number, Brief>();
      if (user) for (const r of q.ticketsOf.all(user) as Brief[]) out.set(r.id, r);
      for (const it of items) {
        const r = q.ticketBy.get(it.id, it.key) as Brief | undefined;
        if (r) out.set(r.id, r);
      }
      return [...out.values()].sort((a, b) => b.id - a.id);
    },
    isClan: (user: string) => (q.clanOf.get(user) as { n: number } | undefined)?.n === 1,
    authorOf: (id: string) =>
      (q.owner.get(id) as { author: string | null } | undefined)?.author ?? null,
    makeRoom(user: string, need: number, cap: number) {
      let over = n(q.size.get(user, user, user, user)) + need - cap;
      if (over <= 0) return true;
      const old = q.oldest.all(user) as { id: number; n: number }[];
      if (old.reduce((a, v) => a + v.n, 0) < over) return false;
      for (const v of old) {
        q.dropVersion.run(v.id);
        over -= v.n;
        if (over <= 0) return true;
      }
      return false;
    },
    canEdit,
    canView(id: string, u: User | null) {
      const r = q.visOf.get(id) as { vis: Vis } | undefined;
      if (!r) return false;
      const org = organizationOf(id);
      if (org) return !!u && orgs.isMember(org, u.id);
      if (r.vis === "public") return true;
      if (!u) return false;
      if (r.vis === "clan" && (u.clan || u.admin)) return true;
      return canEdit(id, u);
    },
    owner: (id: string) => (q.owner.get(id) as { author: string | null } | undefined)?.author,
    count: (author?: string) => n(author ? q.mine.get(author) : q.count.get()),
    login(
      u: Omit<User, "admin" | "clan" | "watch">,
      admin: boolean,
      clan: boolean,
      expires: number,
      token?: string,
      watch = false,
    ) {
      const sid = randomBytes(32).toString("base64url");
      const now = Date.now();
      q.expire.run(now);
      q.user.run(u.id, u.name, u.avatar, now);
      q.setClan.run(clan ? 1 : 0, u.id);
      q.setMember.run(clan || admin ? 1 : 0, u.id);
      q.login.run(
        sid,
        u.id,
        admin ? 1 : 0,
        clan ? 1 : 0,
        watch ? 1 : 0,
        token ?? null,
        now,
        expires,
      );
      return sid;
    },
    sessionMeta: (sid: string) =>
      q.sessionMeta.get(sid) as { token: string | null; checked: number } | undefined,
    setRoles(sid: string, user: string, admin: boolean, clan: boolean, watch: boolean, at: number) {
      q.setClan.run(clan ? 1 : 0, user);
      q.setMember.run(clan || admin ? 1 : 0, user);
      q.setRoles.run(admin ? 1 : 0, clan ? 1 : 0, watch ? 1 : 0, at, sid);
    },
    session(sid: string): User | undefined {
      const r = q.session.get(sid, Date.now()) as
        | (Omit<User, "admin" | "clan" | "watch"> & { admin: number; clan: number; watch: number })
        | undefined;
      return r && { ...r, admin: r.admin === 1, clan: r.clan === 1, watch: r.watch === 1 };
    },
    logout: (sid: string) => void q.logout.run(sid),
    ukEdits: () => q.ukEdits.all() as { key: string; value: string; done: number }[],
    saveUk: (key: string, value: string, done: boolean, by: string) =>
      void q.saveUk.run(key, value, done ? 1 : 0, by, Date.now()),
    dropUk: (key: string) => void q.dropUk.run(key),
    ping: () => !!db.prepare("select 1 as n").get(),
    close: () => db.close(),
  };
}

export type Db = ReturnType<typeof open>;
