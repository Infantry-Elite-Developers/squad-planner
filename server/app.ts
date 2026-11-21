import Fastify from "fastify";
import { open, type Plan } from "./db.ts";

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

export function build(file: string, logger = true) {
  const db = open(file);
  const app = Fastify({ logger, bodyLimit: 512 * 1024 });
  app.addHook("onClose", async () => db.close());

  app.get<{ Querystring: { map: string } }>(
    "/api/tactics",
    {
      schema: {
        querystring: { type: "object", required: ["map"], properties: { map: { type: "string" } } },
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
      schema: {
        body: { type: "object", required: ["name", "plan"], properties: { name, plan } },
      },
    },
    async (req, reply) => reply.code(201).send(db.add(req.body.name.trim(), req.body.plan)),
  );

  app.patch<Id & { Body: { name?: string; plan?: Plan } }>(
    "/api/tactics/:id",
    {
      schema: {
        params: byId,
        body: { type: "object", minProperties: 1, properties: { name, plan } },
      },
    },
    async (req, reply) => {
      const t = db.edit(req.params.id, req.body.name?.trim(), req.body.plan);
      if (!t) return reply.code(404).send({ error: "not found" });
      return t;
    },
  );

  app.delete<Id>("/api/tactics/:id", { schema: { params: byId } }, async (req, reply) =>
    reply.code(db.remove(req.params.id) ? 204 : 404).send(),
  );

  return app;
}
