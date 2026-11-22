import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export type Plan = { v: 1; m: string; l: string; o: unknown[]; d: unknown[] };

export type Tactic = {
  id: string;
  map: string;
  layer: string;
  name: string;
  author: string | null;
  by: string | null;
  public: boolean;
  created: number;
  updated: number;
  editors: Person[];
};

export type Person = { id: string; name: string };

export type User = { id: string; name: string; avatar: string | null; admin: boolean };

export const SHARE_TTL = 30 * 24 * 3600 * 1000;

const COLS = "t.id, t.map, t.layer, t.name, t.author, u.name as by, t.public, t.created, t.updated";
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
    create table if not exists shares (
      id text primary key,
      plan text not null,
      author text,
      created integer not null,
      used integer not null
    );
    create index if not exists shares_used on shares (used);
    create table if not exists docs (
      tactic text primary key,
      state blob not null
    );
    create table if not exists sessions (
      id text primary key,
      user text not null,
      admin integer not null,
      expires integer not null
    );
  `);
  const cols = db.prepare("pragma table_info(tactics)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "public"))
    db.exec("alter table tactics add column public integer not null default 0");
  const q = {
    own: db.prepare(
      `select ${COLS} from ${FROM} where t.map = ? and (t.author = ? or exists (select 1 from editors e where e.tactic = t.id and e.user = ?)) order by t.updated desc`,
    ),
    pub: db.prepare(
      `select ${COLS} from ${FROM} where t.map = ? and t.public = 1 order by t.updated desc`,
    ),
    publish: db.prepare("update tactics set public = ? where id = ?"),
    get: db.prepare(`select ${COLS}, t.plan from ${FROM} where t.id = ?`),
    add: db.prepare(
      "insert into tactics (id, map, layer, name, plan, author, created, updated) values (?, ?, ?, ?, ?, ?, ?, ?)",
    ),
    name: db.prepare("update tactics set name = ?, updated = ? where id = ?"),
    plan: db.prepare("update tactics set map = ?, layer = ?, plan = ?, updated = ? where id = ?"),
    del: db.prepare("delete from tactics where id = ?"),
    team: db.prepare(
      "select e.tactic, u.id, u.name from editors e join tactics t on t.id = e.tactic join users u on u.id = e.user where t.map = ?",
    ),
    teamOf: db.prepare(
      "select u.id, u.name from editors e join users u on u.id = e.user where e.tactic = ?",
    ),
    isEditor: db.prepare("select 1 from editors where tactic = ? and user = ?"),
    addEditor: db.prepare("insert or ignore into editors (tactic, user) values (?, ?)"),
    delEditor: db.prepare("delete from editors where tactic = ? and user = ?"),
    dropTeam: db.prepare("delete from editors where tactic = ?"),
    users: db.prepare("select id, name, avatar from users order by name collate nocase"),
    hasUser: db.prepare("select 1 from users where id = ?"),
    doc: db.prepare("select state from docs where tactic = ?"),
    saveDoc: db.prepare(
      "insert into docs (tactic, state) values (?, ?) on conflict (tactic) do update set state = excluded.state",
    ),
    dropDoc: db.prepare("delete from docs where tactic = ?"),
    share: db.prepare(
      "insert into shares (id, plan, author, created, used) values (?, ?, ?, ?, ?) on conflict (id) do update set used = excluded.used",
    ),
    shared: db.prepare("select plan from shares where id = ? and used > ?"),
    touch: db.prepare("update shares set used = ? where id = ?"),
    stale: db.prepare("delete from shares where used <= ?"),
    shares: db.prepare("select count(*) as n from shares"),
    map: db.prepare("select map from tactics where id = ?"),
    owner: db.prepare("select author from tactics where id = ?"),
    count: db.prepare("select count(*) as n from tactics"),
    mine: db.prepare("select count(*) as n from tactics where author = ?"),
    user: db.prepare(
      "insert into users (id, name, avatar) values (?, ?, ?) on conflict (id) do update set name = excluded.name, avatar = excluded.avatar",
    ),
    login: db.prepare("insert into sessions (id, user, admin, expires) values (?, ?, ?, ?)"),
    session: db.prepare(
      "select u.id, u.name, u.avatar, s.admin from sessions s join users u on u.id = s.user where s.id = ? and s.expires > ?",
    ),
    logout: db.prepare("delete from sessions where id = ?"),
    expire: db.prepare("delete from sessions where expires <= ?"),
  };

  const get = (id: string) => {
    const r = q.get.get(id) as (Omit<Tactic, "editors"> & { plan: string }) | undefined;
    return (
      r && {
        ...r,
        public: !!r.public,
        editors: q.teamOf.all(id) as Person[],
        plan: JSON.parse(r.plan) as Plan,
      }
    );
  };
  const n = (r: unknown) => Number((r as { n: number }).n);

  return {
    list(map: string, user: string, scope: "mine" | "public") {
      const team = q.team.all(map) as (Person & { tactic: string })[];
      const rows = scope === "public" ? q.pub.all(map) : q.own.all(map, user, user);
      return (rows as unknown as Omit<Tactic, "editors">[]).map((t) => ({
        ...t,
        public: !!t.public,
        editors: team.filter((e) => e.tactic === t.id).map(({ id, name }) => ({ id, name })),
      }));
    },
    get,
    publish: (id: string, v: boolean) => void q.publish.run(v ? 1 : 0, id),
    add(name: string, plan: Plan, author: string) {
      const id = crypto.randomUUID();
      const now = Date.now();
      q.add.run(id, plan.m, plan.l, name, JSON.stringify(plan), author, now, now);
      return get(id)!;
    },
    edit(id: string, name?: string, plan?: Plan) {
      const now = Date.now();
      if (name !== undefined) q.name.run(name, now, id);
      if (plan) q.plan.run(plan.m, plan.l, JSON.stringify(plan), now, id);
      return get(id);
    },
    remove(id: string) {
      q.dropTeam.run(id);
      q.dropDoc.run(id);
      return Number(q.del.run(id).changes) > 0;
    },
    isEditor: (id: string, user: string) => !!q.isEditor.get(id, user),
    addEditor: (id: string, user: string) => void q.addEditor.run(id, user),
    delEditor: (id: string, user: string) => void q.delEditor.run(id, user),
    users: () => q.users.all() as Omit<User, "admin">[],
    hasUser: (id: string) => !!q.hasUser.get(id),
    map: (id: string) => (q.map.get(id) as { map: string } | undefined)?.map,
    doc: (id: string) => (q.doc.get(id) as { state: Uint8Array } | undefined)?.state,
    saveDoc(id: string, state: Uint8Array, plan: Plan) {
      q.saveDoc.run(id, state);
      q.plan.run(plan.m, plan.l, JSON.stringify(plan), Date.now(), id);
    },
    dropDoc: (id: string) => void q.dropDoc.run(id),
    share(plan: Plan, author: string) {
      const json = JSON.stringify(plan);
      const id = createHash("sha256").update(json).digest("base64url").slice(0, 10);
      const now = Date.now();
      q.stale.run(now - SHARE_TTL);
      q.share.run(id, json, author, now, now);
      return id;
    },
    shared: (id: string) => {
      const now = Date.now();
      const r = q.shared.get(id, now - SHARE_TTL) as { plan: string } | undefined;
      if (r) q.touch.run(now, id);
      return r && (JSON.parse(r.plan) as Plan);
    },
    shares: () => n(q.shares.get()),
    canEdit: (id: string, u: User) => {
      const owner = (q.owner.get(id) as { author: string | null } | undefined)?.author;
      return owner !== undefined && (owner === u.id || u.admin || !!q.isEditor.get(id, u.id));
    },
    owner: (id: string) => (q.owner.get(id) as { author: string | null } | undefined)?.author,
    count: (author?: string) => n(author ? q.mine.get(author) : q.count.get()),
    login(u: Omit<User, "admin">, admin: boolean, expires: number) {
      const sid = randomBytes(32).toString("base64url");
      q.expire.run(Date.now());
      q.user.run(u.id, u.name, u.avatar);
      q.login.run(sid, u.id, admin ? 1 : 0, expires);
      return sid;
    },
    session(sid: string): User | undefined {
      const r = q.session.get(sid, Date.now()) as
        (Omit<User, "admin"> & { admin: number }) | undefined;
      return r && { ...r, admin: r.admin === 1 };
    },
    logout: (sid: string) => void q.logout.run(sid),
    close: () => db.close(),
  };
}

export type Db = ReturnType<typeof open>;
