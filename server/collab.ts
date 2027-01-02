import { Hocuspocus } from "@hocuspocus/server";
import * as Y from "yjs";
import { fromPlan, read, toPlan, write, type Plan } from "../shared/doc.ts";
import { okPing } from "../shared/ping.ts";
import { refreshSession } from "./auth.ts";
import type { Db, User } from "./db.ts";

type Ctx = { user: User; sid?: string };
export type Rooms = Hocuspocus<Ctx>;

export function rooms(
  db: Db,
  debounce = 2000,
  room: (id: string, need: number) => boolean = () => true,
) {
  let stopping = false;
  const live = new Hocuspocus<Ctx>({
    quiet: true,
    debounce,
    maxDebounce: debounce * 5,
    async beforeHandleAwareness({ context, states }) {
      const u = context?.user;
      for (const st of states.values()) {
        if (u) st.user = { id: u.id, name: u.name, avatar: u.avatar };
        if (st.ping && !okPing(st.ping)) st.ping = null;
      }
    },
    async onAuthenticate({ context, documentName, connectionConfig }) {
      const { user, blind } = await current(db, context);
      if (!user) throw { reason: "forbidden" };
      if (!db.canEdit(documentName, user)) {
        if (!db.canView(documentName, user)) throw { reason: blind ? "unavailable" : "forbidden" };
        connectionConfig.readOnly = true;
      }
      return { user };
    },
    async onLoadDocument({ documentName, document }) {
      const state = db.doc(documentName);
      if (state) Y.applyUpdate(document, state);
      else {
        const t = db.get(documentName);
        if (t) write(document, fromPlan(t.plan as unknown as Plan));
      }
    },
    async onStoreDocument({ documentName, document, lastContext }) {
      if (stopping) return;
      if (!store(db, documentName, document, room, lastContext?.user?.id))
        for (const conn of document.connections.keys())
          conn.close({ code: 4409, reason: "quota" } as CloseEvent);
    },
  });
  return {
    live,
    stop() {
      stopping = true;
      live.documents.forEach((doc, id) => {
        if (!doc.isLoading) store(db, id, doc, room);
      });
      live.flushPendingStores();
    },
  };
}

function store(
  db: Db,
  id: string,
  doc: Y.Doc,
  room: (id: string, need: number) => boolean,
  user?: string,
) {
  const map = db.map(id);
  if (!map) return true;
  const plan = toPlan(map, read(doc));
  return db.saveDoc(id, Y.encodeStateAsUpdate(doc), plan, user, (growth) => room(id, growth));
}

export async function replace(r: Rooms, db: Db, id: string, plan: Plan) {
  if (!r.documents.has(id)) return db.dropDoc(id);
  const c = await r.openDirectConnection(id);
  await c.transact((doc) => write(doc, fromPlan(plan)));
  await c.disconnect();
}

export async function sweep(r: Rooms, db: Db) {
  const fresh = new Map<string, User | null>();
  for (const [id, doc] of r.documents)
    for (const conn of doc.connections.keys()) {
      const sid = conn.context?.sid;
      if (!sid) continue;
      if (!fresh.has(sid)) {
        const u = db.session(sid);
        const checked = u ? await refreshSession(db, sid, u) : null;
        fresh.set(sid, checked === "unavailable" ? null : checked);
      }
      const u = fresh.get(sid);
      if (u) conn.context.user = u;
      if (!u || !db.canView(id, u) || (!conn.readOnly && !db.canEdit(id, u)))
        conn.close({ code: 4403, reason: "denied" } as CloseEvent);
    }
}

export const kick = (r: Rooms, id: string, reason: string, user?: string) =>
  r.documents.get(id)?.connections.forEach((_, conn) => {
    if (!user || conn.context?.user?.id === user) conn.close({ code: 4403, reason } as CloseEvent);
  });

export const recheck = (r: Rooms, db: Db, id: string) =>
  r.documents.get(id)?.connections.forEach((_, conn) => {
    if (!db.canView(id, conn.context?.user ?? null))
      conn.close({ code: 4403, reason: "hidden" } as CloseEvent);
  });

async function current(db: Db, { user, sid }: Ctx) {
  if (!sid) return { user, blind: false };
  const now = db.session(sid);
  const checked = now ? await refreshSession(db, sid, now) : null;
  if (checked !== "unavailable") return { user: checked, blind: false };
  return { user: { ...now!, admin: false, clan: false }, blind: true };
}
