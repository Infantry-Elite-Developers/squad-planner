import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import Fastify, {
  type FastifyLoggerOptions,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";
import { existsSync, statSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { LEADER, TEAM } from "../shared/credits.ts";
import type { Plan as Full } from "../shared/doc.ts";
import { auth, faces, refreshSession, type Seen } from "./auth.ts";
import { kick, recheck, replace, rooms, sweep } from "./collab.ts";
import { open as openDb, type Db, type Plan, type User, type Vis } from "./db.ts";
import { organizationRoutes } from "./organizations.ts";
import { reportRoute } from "./report.ts";
import { statsRoute } from "./stats.ts";
import { streamRoute } from "./stream.ts";
import { ukRoute } from "./uk.ts";
import { watchRoute } from "./watch.ts";

declare module "fastify" {
  interface FastifyRequest {
    user: User | null;
  }
}

const name = { type: "string", minLength: 1, maxLength: 80, pattern: "\\S" };
const vis = { type: "string", enum: ["private", "clan", "public"] };
const plan = {
  type: "object",
  required: ["v", "m", "l", "o", "d"],
  properties: {
    v: { const: 1 },
    m: { type: "string", minLength: 1, maxLength: 64 },
    l: { type: "string", maxLength: 128 },
    o: { type: "array" },
    d: { type: "array" },
  },
};
const byId = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string", format: "uuid" } },
};

type Id = { Params: { id: string } };

const writes = { rateLimit: { max: 20, timeWindow: "1 minute" } };

const sameSite = (req: FastifyRequest) => {
  try {
    return new URL(req.headers.origin ?? "").host === req.headers.host;
  } catch {
    return false;
  }
};

type Member = { Params: { id: string; user: string } };

function mayEdit(db: Db, req: FastifyRequest<Id>, reply: FastifyReply, own = false) {
  const owner = db.owner(req.params.id);
  const me = req.user!;
  if (owner === undefined || !db.canAccessOrganization(req.params.id, me.id))
    return reply.code(404).send({ error: "not found" });
  if (owner === me.id || me.admin || (!own && db.isEditor(req.params.id, me.id))) return;
  return reply.code(403).send({ error: "not yours" });
}

const member = {
  type: "object",
  required: ["id", "user"],
  properties: {
    id: { type: "string", format: "uuid" },
    user: { type: "string", pattern: "^[0-9]{1,20}$" },
  },
};

export type Limits = {
  user: number;
  clan: number;
  db: number;
  links: number;
  clanLinks: number;
};
const LINKS_MAX = 20000;
const PLAIN_TACTICS = 20;
const MB = 2 ** 20;
const num = (v: string | undefined, d: number) => (Number(v) > 0 ? Number(v) : d);
const mb = (v: string | undefined, d: number) => num(v, d) * MB;
const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v));

export async function build(
  file: string,
  logger: boolean | Pick<FastifyLoggerOptions, "stream"> = true,
  max = num(process.env.TACTICS_MAX, 10000),
  mine = 100,
  debounce = 2000,
  every = 30000,
  limits: Partial<Limits> = {},
) {
  const lim: Limits = {
    user: mb(process.env.QUOTA_MB, 20),
    clan: mb(process.env.QUOTA_CLAN_MB, 200),
    db: mb(process.env.DB_MAX_MB, 4096),
    links: 50,
    clanLinks: 300,
    ...limits,
  };
  const ours = (u: User) => u.clan || u.admin;
  const part = (u: User) => (ours(u) ? 1 : 0.5);
  const own = (u: User) => (ours(u) ? mine : Math.min(mine, PLAIN_TACTICS));
  const db = openDb(file);
  const disk = () =>
    [file, `${file}-wal`].reduce((a, f) => a + (existsSync(f) ? statSync(f).size : 0), 0);
  const full = (u?: User) => disk() > lim.db * (u ? part(u) : 1);
  const cap = (user: string) => (db.isClan(user) ? lim.clan : lim.user);
  const fits = (user: string | null, need: number) => !user || db.makeRoom(user, need, cap(user));
  const space = (id: string, me: string, need: number) => {
    if (full()) return { code: 507, error: "server full" };
    const a = db.authorOf(id);
    if (!fits(a, need)) return { code: 403, error: a === me ? "quota" : "author quota" };
    return null;
  };
  const app = Fastify({
    logger:
      logger === false
        ? false
        : {
            ...(logger === true ? {} : logger),
            serializers: {
              req: (req: FastifyRequest) => ({
                method: req.method,
                url: req.routeOptions.url,
                host: req.host,
                remoteAddress: req.ip,
              }),
            },
          },
    bodyLimit: 512 * 1024,
    trustProxy: "127.0.0.1",
  });
  const roomFits = (id: string, growth: number) =>
    disk() + Math.max(0, growth) <= lim.db && fits(db.authorOf(id), growth);
  const { live, stop } = rooms(db, debounce, roomFits);
  const open = new Map<() => void, string>();
  const review = async () => {
    await sweep(live, db);
    for (const [close, sid] of open) if (!db.session(sid)) close();
  };
  const timer = setInterval(() => void review(), every);
  app.addHook("onResponse", async (req) => {
    if (req.routeOptions.url === "/api/auth/logout") await review();
  });
  app.addHook("onClose", async () => {
    clearInterval(timer);
    stop();
    db.close();
  });
  await app.register(cookie);
  await app.register(rateLimit, {
    max: (_req, key) => (key.startsWith("s:") ? 120 : 30),
    timeWindow: "1 minute",
    allowList: (req, key) => key.startsWith("s:") && ["/api/me", "/api/health"].includes(req.url),
    keyGenerator: (req) => {
      const sid = req.cookies.sid;
      return sid && db.session(sid) ? `s:${sid}` : req.ip;
    },
  });
  await app.register(websocket, { options: { maxPayload: 1024 * 1024 } });
  app.decorateRequest("user", null);
  app.addHook("onRequest", async (req, reply) => {
    if (!["GET", "HEAD"].includes(req.method) && req.url !== "/api/reports/hook" && !sameSite(req))
      return reply.code(403).send({ error: "bad origin" });
    req.user = (req.cookies.sid && db.session(req.cookies.sid)) || null;
    const checked =
      req.user && req.cookies.sid ? await refreshSession(db, req.cookies.sid, req.user) : null;
    req.user = checked === "unavailable" ? null : checked;
    const isOpen =
      req.url.startsWith("/api/auth/") ||
      [
        "/api/me",
        "/api/health",
        "/api/logs",
        "/api/credits",
        "/api/stream",
        "/api/report",
        "/api/reports/check",
        "/api/reports/hook",
      ].includes(req.url) ||
      (req.method === "GET" && (req.url === "/api/uk" || req.url.startsWith("/api/share/")));
    if (checked === "unavailable" && (!isOpen || req.url === "/api/me"))
      return reply.code(503).send({ error: "discord unavailable" });
    if (!req.user && !isOpen) return reply.code(401).send({ error: "login required" });
  });
  statsRoute(app, db);
  auth(app, db);
  streamRoute(app);
  ukRoute(app, db);
  watchRoute(app);
  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    if (err.statusCode && err.statusCode < 500) return reply.send(err);
    req.log.error({ src: "srv", user: req.user?.id, err }, "server error");
    return reply.code(err.statusCode ?? 500).send({ error: "server error" });
  });

  const text = (max: number) => ({ type: "string", maxLength: max });
  app.post<{
    Body: {
      kind: string;
      msg: string;
      stack?: string;
      url?: string;
      ua?: string;
    };
  }>(
    "/api/logs",
    {
      bodyLimit: 16 * 1024,
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["kind", "msg"],
          additionalProperties: false,
          properties: {
            kind: text(20),
            msg: text(500),
            stack: text(4000),
            url: text(200),
            ua: text(300),
          },
        },
      },
    },
    async (req, reply) => {
      req.log.warn({ src: "user", user: req.user?.id, ...req.body }, "client error");
      return reply.code(204).send();
    },
  );

  app.get<{
    Querystring: { map: string; scope: "mine" | "clan" | "public"; organization?: string };
  }>(
    "/api/tactics",
    {
      schema: {
        querystring: {
          type: "object",
          properties: {
            map: { type: "string", maxLength: 64 },
            organization: { type: "string", format: "uuid" },
            scope: {
              type: "string",
              enum: ["mine", "clan", "public"],
              default: "mine",
            },
          },
        },
      },
    },
    async (req, reply) => {
      const { map = "", scope } = req.query;
      if (scope === "clan" && !req.user!.clan) return reply.code(403).send({ error: "clan only" });
      const org = req.query.organization;
      if (org && !db.orgs.isMember(org, req.user!.id))
        return reply.code(403).send({ error: "organization only" });
      return db.list(map, req.user!.id, scope, org);
    },
  );

  app.get<Id>("/api/tactics/:id", { schema: { params: byId } }, async (req, reply) => {
    const t = db.get(req.params.id);
    if (!t || !db.canView(t.id, req.user)) return reply.code(404).send({ error: "not found" });
    return t;
  });

  app.post<{ Body: { name: string; plan: Plan; vis?: Vis; organization?: string } }>(
    "/api/tactics",
    {
      config: writes,
      schema: {
        body: {
          type: "object",
          required: ["name", "plan"],
          properties: { name, plan, vis, organization: { type: "string", format: "uuid" } },
        },
      },
    },
    async (req, reply) => {
      const org = req.body.organization;
      if (org && !db.orgs.isMember(org, req.user!.id))
        return reply.code(403).send({ error: "organization only" });
      const v = org ? "private" : (req.body.vis ?? "private");
      if (v === "clan" && !req.user!.clan) return reply.code(403).send({ error: "clan only" });
      const u = req.user!;
      if (db.count() >= max * part(u)) return reply.code(507).send({ error: "library is full" });
      if (db.count(u.id) >= own(u)) return reply.code(403).send({ error: "too many tactics" });
      if (full(u)) return reply.code(507).send({ error: "server full" });
      if (!fits(req.user!.id, bytes(req.body.plan)))
        return reply.code(403).send({ error: "quota" });
      const t = db.add(req.body.name.trim(), req.body.plan, req.user!.id, v, org ?? null);
      req.log.info(
        { src: "srv", ev: "tactic-add", user: req.user!.id, tactic: t.id },
        "tactic added",
      );
      return reply.code(201).send(t);
    },
  );
  app.patch<Id & { Body: { name?: string; plan?: Plan; vis?: Vis } }>(
    "/api/tactics/:id",
    {
      config: writes,
      schema: {
        params: byId,
        body: {
          type: "object",
          minProperties: 1,
          properties: { name, plan, vis },
        },
      },
    },
    async (req, reply) => {
      const { name, plan, vis: v } = req.body;
      const deny = mayEdit(db, req, reply, v !== undefined);
      if (deny) return deny;
      if (v === "clan" && !req.user!.clan) return reply.code(403).send({ error: "clan only" });
      if (plan) {
        const room = space(req.params.id, req.user!.id, bytes(plan));
        if (room) return reply.code(room.code).send({ error: room.error });
      }
      if (v !== undefined && db.organizationOf(req.params.id))
        return reply.code(403).send({ error: "organization visibility is fixed" });
      if (v !== undefined) {
        db.setVis(req.params.id, v);
        recheck(live, db, req.params.id);
      }
      if (plan) await replace(live, db, req.params.id, plan as unknown as Full);
      return db.edit(req.params.id, name?.trim(), plan, req.user!.id);
    },
  );

  app.delete<Id>(
    "/api/tactics/:id",
    { config: writes, schema: { params: byId } },
    async (req, reply) => {
      const deny = mayEdit(db, req, reply, true);
      if (deny) return deny;
      kick(live, req.params.id, "deleted");
      req.log.info(
        {
          src: "srv",
          ev: "tactic-delete",
          user: req.user!.id,
          tactic: req.params.id,
        },
        "tactic deleted",
      );
      return reply.code(db.remove(req.params.id) ? 204 : 404).send();
    },
  );

  const streams = new Map<string, Set<ServerResponse>>();
  let streamCount = 0;
  const push = (user: string, ev: string) =>
    streams.get(user)?.forEach((r) => r.write(`event: ${ev}\ndata: {}\n\n`));
  app.addHook("preClose", async () => {
    streams.forEach((set) => set.forEach((r) => r.end()));
    streams.clear();
  });

  app.get("/api/events", { config: { rateLimit: false } }, (req, reply) => {
    const id = req.user!.id;
    const set = streams.get(id) ?? new Set<ServerResponse>();
    if (set.size >= 8 || streamCount >= 1024)
      return reply.header("Retry-After", "30").code(429).send({ error: "too many event streams" });
    const r = reply.raw;
    reply.hijack();
    r.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });
    r.write(": hi\n\n");
    streamCount++;
    set.add(r);
    streams.set(id, set);
    const beat = setInterval(() => r.write(": ping\n\n"), 25000);
    const end = () => r.end();
    open.set(end, req.cookies.sid!);
    r.once("close", () => {
      open.delete(end);
      streamCount--;
      clearInterval(beat);
      set.delete(r);
      if (!set.size) streams.delete(id);
    });
  });

  app.get("/api/users", async (req, reply) => {
    if (!ours(req.user!)) return reply.code(403).send({ error: "clan only" });
    return db.users().map((u) => ({ ...u, online: streams.has(u.id) }));
  });

  app.post<Member>(
    "/api/tactics/:id/invites/:user",
    { config: writes, schema: { params: member } },
    async (req, reply) => {
      const deny = mayEdit(db, req, reply, true);
      if (deny) return deny;
      const { id, user } = req.params;
      if (!db.canAccessOrganization(id, user))
        return reply.code(403).send({ error: "organization only" });
      if (!db.hasUser(user)) return reply.code(404).send({ error: "no such user" });
      if (db.owner(id) !== user && !db.isEditor(id, user)) {
        db.invite(id, user, req.user!.id);
        push(user, "invite");
      }
      return db.get(id);
    },
  );

  app.delete<Member>(
    "/api/tactics/:id/invites/:user",
    { config: writes, schema: { params: member } },
    async (req, reply) => {
      const deny = mayEdit(db, req, reply, true);
      if (deny) return deny;
      db.dismiss(req.params.id, req.params.user);
      push(req.params.user, "invite");
      return db.get(req.params.id);
    },
  );

  app.post<Id>(
    "/api/invites/:id/accept",
    { config: writes, schema: { params: byId } },
    async (req, reply) => {
      const me = req.user!.id;
      if (
        !db.hasInvite(req.params.id, me) ||
        db.owner(req.params.id) === undefined ||
        !db.canAccessOrganization(req.params.id, me)
      )
        return reply.code(404).send({ error: "no such invite" });
      db.addEditor(req.params.id, me);
      db.dismiss(req.params.id, me);
      return db.get(req.params.id);
    },
  );

  app.post<Id>(
    "/api/tactics/:id/link",
    { config: writes, schema: { params: byId } },
    async (req, reply) => {
      const deny = mayEdit(db, req, reply, true);
      if (deny) return deny;
      if (db.organizationOf(req.params.id))
        return reply.code(403).send({ error: "organization only" });
      return db.makeLink(req.params.id, req.user!.id);
    },
  );

  const token = {
    type: "object",
    required: ["token"],
    properties: { token: { type: "string", pattern: "^[A-Za-z0-9_-]{24}$" } },
  };
  const inviteLink = (token: string, user: string) => {
    const link = db.link(token);
    return link && db.canAccessOrganization(link.id, user) && !db.isRevokedEditor(link.id, user)
      ? link
      : undefined;
  };

  app.get<{ Params: { token: string } }>(
    "/api/links/:token",
    { schema: { params: token } },
    async (req, reply) =>
      inviteLink(req.params.token, req.user!.id) ?? reply.code(404).send({ error: "link expired" }),
  );

  app.post<{ Params: { token: string } }>(
    "/api/links/:token/accept",
    { config: writes, schema: { params: token } },
    async (req, reply) => {
      const l = inviteLink(req.params.token, req.user!.id);
      if (!l) return reply.code(404).send({ error: "link expired" });
      if (db.owner(l.id) !== req.user!.id) {
        db.addEditor(l.id, req.user!.id);
        db.dismiss(l.id, req.user!.id);
      }
      return db.get(l.id);
    },
  );

  app.get("/api/invites", async (req) => db.invites(req.user!.id));

  app.delete<Id>("/api/invites/:id", { config: writes, schema: { params: byId } }, async (req) => {
    db.dismiss(req.params.id, req.user!.id);
    return null;
  });

  const seen: Seen = new Map();
  app.get("/api/credits", async () =>
    faces(db, [LEADER, ...TEAM].map((t) => t.id).filter(Boolean), seen),
  );

  reportRoute(app, db);
  organizationRoutes(
    app,
    db,
    (org, tactics = db.organizationTactics(org)) => {
      for (const { id } of tactics) recheck(live, db, id);
    },
    (id) => streams.has(id),
  );

  app.get("/api/usage", async (req) => ({
    used: db.usage(req.user!.id),
    quota: cap(req.user!.id),
    tactics: own(req.user!),
  }));

  app.get("/api/health", async () => ({
    ok: db.ping(),
    rooms: live.getDocumentsCount(),
    connections: live.getConnectionsCount(),
    now: Date.now(),
  }));

  app.get<{ Querystring: { map: string } }>(
    "/api/trash",
    {
      schema: {
        querystring: {
          type: "object",
          properties: { map: { type: "string", maxLength: 64 } },
        },
      },
    },
    async (req) => db.trash(req.query.map ?? "", req.user!),
  );

  app.post<Id>(
    "/api/tactics/:id/restore",
    { config: writes, schema: { params: byId } },
    async (req, reply) => {
      if (!db.canRestore(req.params.id, req.user!))
        return reply.code(404).send({ error: "not found" });
      db.restore(req.params.id);
      return db.get(req.params.id);
    },
  );

  app.get<Id>("/api/tactics/:id/versions", { schema: { params: byId } }, async (req, reply) => {
    if (!req.user) return reply.code(401).send({ error: "login required" });
    if (!db.canEdit(req.params.id, req.user)) return reply.code(404).send({ error: "not found" });
    return db.versions(req.params.id);
  });

  app.post<{ Params: { id: string; vid: number } }>(
    "/api/tactics/:id/versions/:vid/restore",
    {
      config: writes,
      schema: {
        params: {
          type: "object",
          required: ["id", "vid"],
          properties: {
            id: { type: "string", format: "uuid" },
            vid: { type: "integer" },
          },
        },
      },
    },
    async (req, reply) => {
      const { id, vid } = req.params;
      if (!db.canEdit(id, req.user!)) return reply.code(404).send({ error: "not found" });
      const plan = db.version(id, vid);
      if (!plan) return reply.code(404).send({ error: "not found" });
      const room = space(id, req.user!.id, bytes(plan));
      if (room) return reply.code(room.code).send({ error: room.error });
      await replace(live, db, id, plan as unknown as Full);
      return db.edit(id, undefined, plan, req.user!.id);
    },
  );

  app.post<{ Body: { plan: Plan } }>(
    "/api/share",
    {
      config: writes,
      schema: {
        body: { type: "object", required: ["plan"], properties: { plan } },
      },
    },
    async (req, reply) => {
      const u = req.user!;
      const plan = req.body.plan;
      if (!db.known(plan)) {
        if (db.shares() >= LINKS_MAX * part(u))
          return reply.code(507).send({ error: "too many links" });
        if (db.sharesOf(u.id) >= (ours(u) ? lim.clanLinks : lim.links))
          return reply.code(403).send({ error: "too many links" });
        if (full(u)) return reply.code(507).send({ error: "server full" });
        if (!fits(u.id, bytes(plan))) return reply.code(403).send({ error: "quota" });
      }
      return { id: db.share(plan, u.id) };
    },
  );

  app.get<Id>(
    "/api/share/:id",
    {
      schema: {
        params: {
          type: "object",
          required: ["id"],
          properties: {
            id: { type: "string", pattern: "^[A-Za-z0-9_-]{10}$" },
          },
        },
      },
    },
    async (req, reply) => {
      const plan = db.shared(req.params.id);
      if (!plan) return reply.code(404).send({ error: "not found" });
      return { plan };
    },
  );

  app.put<Member>(
    "/api/tactics/:id/editors/:user",
    { config: writes, schema: { params: member } },
    async (req, reply) => {
      const deny = mayEdit(db, req, reply, true);
      if (deny) return deny;
      const { id, user } = req.params;
      if (!db.hasUser(user)) return reply.code(404).send({ error: "no such user" });
      if (!db.canAccessOrganization(id, user))
        return reply.code(403).send({ error: "organization only" });
      if (db.owner(id) !== user) db.addEditor(id, user);
      return db.get(id);
    },
  );

  app.delete<Member>(
    "/api/tactics/:id/editors/:user",
    { config: writes, schema: { params: member } },
    async (req, reply) => {
      const { id, user } = req.params;
      const deny =
        user === req.user!.id && db.isEditor(id, user) && db.canAccessOrganization(id, user)
          ? null
          : mayEdit(db, req, reply, true);
      if (deny) return deny;
      db.delEditor(id, user);
      db.dismiss(id, user);
      kick(live, id, "removed", user);
      return db.get(id);
    },
  );

  const editors = new Map<
    string,
    { sockets: number; messages: number; bytes: number; at: number }
  >();
  const messageBurst = 240;
  const byteBurst = 8 * MB;
  let editorSockets = 0;
  app.get("/api/collab", { websocket: true }, (socket, req) => {
    if (!req.user || !sameSite(req)) return socket.close(4401, "unauthorized");
    const user = req.user.id;
    const budget = editors.get(user) ?? {
      sockets: 0,
      messages: messageBurst,
      bytes: byteBurst,
      at: performance.now(),
    };
    if (budget.sockets >= 8 || editorSockets >= 512)
      return socket.close(1013, "too many editor connections");
    editors.set(user, budget);
    budget.sockets++;
    editorSockets++;
    const conn = live.handleConnection(socket, new Request("http://localhost/api/collab"), {
      user: req.user,
      sid: req.cookies.sid,
    });
    socket.on("message", (d: Buffer) => {
      if (socket.readyState !== socket.OPEN) return;
      const now = performance.now();
      const seconds = (now - budget.at) / 1000;
      budget.at = now;
      budget.messages = Math.min(messageBurst, budget.messages + seconds * 120);
      budget.bytes = Math.min(byteBurst, budget.bytes + seconds * 4 * MB);
      if (budget.messages < 1 || budget.bytes < d.byteLength)
        return socket.close(1013, "editor traffic limit");
      budget.messages--;
      budget.bytes -= d.byteLength;
      conn.handleMessage(new Uint8Array(d));
    });
    const end = () => socket.close(4401, "unauthorized");
    open.set(end, req.cookies.sid!);
    socket.once("close", (code: number, reason: Buffer) => {
      open.delete(end);
      editorSockets--;
      if (--budget.sockets === 0) editors.delete(user);
      conn.handleClose({ code, reason: reason.toString() } as CloseEvent);
    });
    socket.on("pong", () => conn.touch());
  });

  return app;
}
