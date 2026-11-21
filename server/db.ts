import { DatabaseSync } from "node:sqlite";

export type Plan = { v: 1; m: string; l: string; o: unknown[]; d: unknown[] };

export type Tactic = {
  id: string;
  map: string;
  layer: string;
  name: string;
  author: string | null;
  created: number;
  updated: number;
};

const COLS = "id, map, layer, name, author, created, updated";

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
  `);
  const q = {
    list: db.prepare(`select ${COLS} from tactics where map = ? order by updated desc`),
    get: db.prepare(`select ${COLS}, plan from tactics where id = ?`),
    add: db.prepare(
      "insert into tactics (id, map, layer, name, plan, created, updated) values (?, ?, ?, ?, ?, ?, ?)",
    ),
    name: db.prepare("update tactics set name = ?, updated = ? where id = ?"),
    plan: db.prepare("update tactics set map = ?, layer = ?, plan = ?, updated = ? where id = ?"),
    del: db.prepare("delete from tactics where id = ?"),
    count: db.prepare("select count(*) as n from tactics"),
  };

  const get = (id: string) => {
    const r = q.get.get(id) as (Tactic & { plan: string }) | undefined;
    return r && { ...r, plan: JSON.parse(r.plan) as Plan };
  };

  return {
    list: (map: string) => q.list.all(map) as Tactic[],
    get,
    add(name: string, plan: Plan) {
      const id = crypto.randomUUID();
      const now = Date.now();
      q.add.run(id, plan.m, plan.l, name, JSON.stringify(plan), now, now);
      return get(id)!;
    },
    edit(id: string, name?: string, plan?: Plan) {
      const now = Date.now();
      if (name !== undefined) q.name.run(name, now, id);
      if (plan) q.plan.run(plan.m, plan.l, JSON.stringify(plan), now, id);
      return get(id);
    },
    remove: (id: string) => Number(q.del.run(id).changes) > 0,
    count: () => Number((q.count.get() as { n: number }).n),
    close: () => db.close(),
  };
}
