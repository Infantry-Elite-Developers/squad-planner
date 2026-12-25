import type { FastifyInstance } from "fastify";
import { readFileSync } from "node:fs";
import { UK_MAX, ukError } from "../shared/uk.ts";
import type { Db } from "./db.ts";

const read = (name: string) =>
  new Map<string, string>(
    Object.entries(
      JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), "utf8")),
    ),
  );

export const isTranslator = (u: { id: string }) =>
  (process.env.DISCORD_TRANSLATORS ?? "")
    .split(",")
    .map((s) => s.trim())
    .includes(u.id);

export function ukRoute(app: FastifyInstance, db: Db) {
  const uk = read("uk");
  const known = new Set([...uk.keys(), ...read("en").keys()]);

  app.get("/api/uk", async (_req, reply) => {
    reply.header("cache-control", "no-cache");
    return Object.fromEntries(
      db
        .ukEdits()
        .filter((e) => known.has(e.key))
        .map((e) => [e.key, e.value]),
    );
  });

  app.post<{ Body: { key: string; value: string } }>(
    "/api/uk",
    {
      config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["key", "value"],
          additionalProperties: false,
          properties: {
            key: { type: "string", minLength: 1, maxLength: UK_MAX },
            value: { type: "string", maxLength: UK_MAX },
          },
        },
      },
    },
    async (req, reply) => {
      const me = req.user!;
      if (!isTranslator(me)) return reply.code(403).send({ error: "translators only" });
      const { key } = req.body;
      const value = req.body.value.trim();
      if (!known.has(key)) return reply.code(404).send({ error: "unknown string" });
      if (!value || value === uk.get(key)) db.dropUk(key);
      else {
        const bad = ukError(key, value);
        if (bad) return reply.code(400).send({ error: bad });
        db.saveUk(key, value, me.id);
      }
      req.log.info({ src: "srv", ev: "uk", user: me.id, key, value }, "ukrainian string changed");
      return reply.code(204).send();
    },
  );
}
