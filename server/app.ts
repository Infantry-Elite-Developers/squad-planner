import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { auth } from "./auth.ts";
import { open, type Db, type Plan, type User } from "./db.ts";

declare module "fastify" {
  interface FastifyRequest {
    user: User | null;
  }
}

const name = { type: "string", minLength: 1, maxLength: 80, pattern: "\\S" };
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

function mayEdit(db: Db, req: FastifyRequest<Id>, reply: FastifyReply) {
  const owner = db.owner(req.params.id);
  if (owner === undefined) return reply.code(404).send({ error: "not found" });
  if (owner !== req.user!.id && !req.user!.admin)
    return reply.code(403).send({ error: "not yours" });
}

export async function build(file: string, logger = true, max = 5000, mine = 200) {
  const db = open(file);
  const app = Fastify({ logger, bodyLimit: 512 * 1024, trustProxy: "127.0.0.1" });
  app.addHook("onClose", async () => db.close());
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
  await app.register(cookie);
  app.decorateRequest("user", null);
  app.addHook("onRequest", async (req, reply) => {
    if (!["GET", "HEAD"].includes(req.method) && !sameSite(req))
      return reply.code(403).send({ error: "bad origin" });
    req.user = (req.cookies.sid && db.session(req.cookies.sid)) || null;
    if (req.url.startsWith("/api/tactics") && !req.user)
      return reply.code(401).send({ error: "login required" });
  });
  auth(app, db);

  app.get<{ Querystring: { map: string } }>(
    "/api/tactics",
    {
      schema: {
        querystring: {
          type: "object",
          required: ["map"],
          properties: { map: { type: "string", maxLength: 64 } },
        },
      },
    },
    async (req) => db.list(req.query.map),
  );

  app.get<Id>("/api/tactics/:id", { schema: { params: byId } }, async (req, reply) => {
    const t = db.get(req.params.id);
    if (!t) return reply.code(404).send({ error: "not found" });
    return t;
  });

  app.post<{ Body: { name: string; plan: Plan } }>(
    "/api/tactics",
    {
      config: writes,
      schema: {
        body: { type: "object", required: ["name", "plan"], properties: { name, plan } },
      },
    },
    async (req, reply) => {
      if (db.count() >= max) return reply.code(507).send({ error: "library is full" });
      if (db.count(req.user!.id) >= mine)
        return reply.code(403).send({ error: "too many tactics" });
      return reply.code(201).send(db.add(req.body.name.trim(), req.body.plan, req.user!.id));
    },
  );

  app.patch<Id & { Body: { name?: string; plan?: Plan } }>(
    "/api/tactics/:id",
    {
      config: writes,
      schema: {
        params: byId,
        body: { type: "object", minProperties: 1, properties: { name, plan } },
      },
    },
    async (req, reply) =>
      mayEdit(db, req, reply) ?? db.edit(req.params.id, req.body.name?.trim(), req.body.plan),
  );

  app.delete<Id>(
    "/api/tactics/:id",
    { config: writes, schema: { params: byId } },
    async (req, reply) =>
      mayEdit(db, req, reply) ?? reply.code(db.remove(req.params.id) ? 204 : 404).send(),
  );

  return app;
}
