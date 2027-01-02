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

  for (const e of db.ukEdits()) if (e.value === uk.get(e.key)) db.baseUk(e.key, e.value);

  const stale = (e: { key: string; value: string; base: string | null }) =>
    e.value === e.base && e.base !== uk.get(e.key);
  const edits = () => db.ukEdits().filter((e) => known.has(e.key) && !stale(e));

  app.get("/api/uk", async (_req, reply) => {
    reply.header("cache-control", "no-cache");
    return Object.fromEntries(
      edits()
        .filter((e) => e.value !== uk.get(e.key))
        .map((e) => [e.key, e.value]),
    );
  });

  app.get("/api/uk/work", async (req, reply) => {
    if (!isTranslator(req.user!)) return reply.code(403).send({ error: "translators only" });
    return Object.fromEntries(edits().map((e) => [e.key, { value: e.value, done: e.done === 1 }]));
  });

  app.post<{ Body: { key: string; value: string; done: boolean } }>(
    "/api/uk",
    {
      config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["key", "value", "done"],
          additionalProperties: false,
          properties: {
            key: { type: "string", minLength: 1, maxLength: UK_MAX },
            value: { type: "string", maxLength: UK_MAX },
            done: { type: "boolean" },
          },
        },
      },
    },
    async (req, reply) => {
      const me = req.user!;
      if (!isTranslator(me)) return reply.code(403).send({ error: "translators only" });
      const { key, done } = req.body;
      const value = req.body.value.trim();
      if (!known.has(key)) return reply.code(404).send({ error: "unknown string" });
      if (!value || (!done && value === uk.get(key))) db.dropUk(key);
      else {
        const bad = ukError(key, value);
        if (bad) return reply.code(400).send({ error: bad });
        db.saveUk(key, value, done, me.id, uk.get(key) ?? null);
      }
      req.log.info(
        { src: "srv", ev: "uk", user: me.id, key, value, done },
        "ukrainian string changed",
      );
      return reply.code(204).send();
    },
  );
}
