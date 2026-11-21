import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export type Plan = { v: 1; m: string; l: string; o: unknown[]; d: unknown[] };

export type Tactic = {
  id: string;
  map: string;
  layer: string;
  name: string;
  author: string | null;
  by: string | null;
  created: number;
  updated: number;
};

export type User = { id: string; name: string; avatar: string | null; admin: boolean };

const COLS = "t.id, t.map, t.layer, t.name, t.author, u.name as by, t.created, t.updated";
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
    create table if not exists sessions (
      id text primary key,
      user text not null,
      admin integer not null,
      expires integer not null
    );
  `);
  const q = {
    list: db.prepare(`select ${COLS} from ${FROM} where t.map = ? order by t.updated desc`),
    get: db.prepare(`select ${COLS}, t.plan from ${FROM} where t.id = ?`),
    add: db.prepare(
      "insert into tactics (id, map, layer, name, plan, author, created, updated) values (?, ?, ?, ?, ?, ?, ?, ?)",
    ),
    name: db.prepare("update tactics set name = ?, updated = ? where id = ?"),
    plan: db.prepare("update tactics set map = ?, layer = ?, plan = ?, updated = ? where id = ?"),
    del: db.prepare("delete from tactics where id = ?"),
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
    const r = q.get.get(id) as (Tactic & { plan: string }) | undefined;
    return r && { ...r, plan: JSON.parse(r.plan) as Plan };
  };
  const n = (r: unknown) => Number((r as { n: number }).n);

  return {
    list: (map: string) => q.list.all(map) as Tactic[],
    get,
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
    remove: (id: string) => Number(q.del.run(id).changes) > 0,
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
