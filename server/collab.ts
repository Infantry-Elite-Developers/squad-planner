import { Hocuspocus } from "@hocuspocus/server";
import * as Y from "yjs";
import { fromPlan, read, toPlan, write, type Plan } from "../shared/doc.ts";
import { okPing } from "../shared/ping.ts";
import { refreshSession } from "./auth.ts";
import type { Db, Plan as Stored, User } from "./db.ts";

type Ctx = { user: User; sid?: string };
export type Rooms = Hocuspocus<Ctx>;

const pending = new WeakMap<Y.Doc, string | undefined>();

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
      if (db.canEdit(documentName, context.user)) return;
      if (!db.canView(documentName, context.user)) throw { reason: "forbidden" };
      connectionConfig.readOnly = true;
    },
    async onLoadDocument({ documentName, document }) {
      const state = db.doc(documentName);
      if (state) Y.applyUpdate(document, state);
      else {
        const t = db.get(documentName);
        if (!t) return;
        write(document, fromPlan(t.plan as unknown as Plan));
        db.keepDoc(documentName, Y.encodeStateAsUpdate(document));
      }
    },
    async onChange({ document, context }) {
      pending.set(document, context?.user?.id);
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
  const by = user ?? pending.get(doc);
  const ok = db.saveDoc(id, Y.encodeStateAsUpdate(doc), plan, by, (need) => room(id, need));
  if (ok) pending.delete(doc);
  return ok;
}

export async function replace(
  r: Rooms,
  db: Db,
  id: string,
  plan: Stored,
  user: User,
  name?: string,
) {
  if (!r.documents.has(id) && !r.loadingDocuments.has(id) && !db.doc(id))
    return db.edit(id, name, plan, user.id);
  const c = await r.openDirectConnection(id, { user });
  const doc = c.document!;
  if (pending.has(doc)) store(db, id, doc, () => true);
  db.edit(id, name, plan, user.id);
  await c.transact((d) => write(d, fromPlan(plan as unknown as Plan)));
  db.keepDoc(id, Y.encodeStateAsUpdate(doc));
  await c.disconnect();
  return db.get(id);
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
