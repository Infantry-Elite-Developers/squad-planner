import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Db } from "./db.ts";
import { isStaff } from "./report.ts";

const HOUR = 3600 * 1000;
const MSK = 3 * HOUR;
const DAY = 24 * HOUR;

export const dayOf = (t: number) => new Date(t + MSK).toISOString().slice(0, 10);
const hourOf = (t: number) => new Date(t + MSK).toISOString().slice(0, 13);
const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`) - MSK;

function lastDay(db: Db, now: number) {
  const end = Math.floor(now / HOUR) * HOUR + HOUR;
  const from = end - DAY;
  const prev = from - DAY;
  const rows = db.visitRows(dayOf(prev));
  const known = new Set(rows.filter((r) => r.kind !== "guest").map((r) => `${r.day} ${r.dev}`));
  const seen = rows.filter((r) => r.kind !== "guest" || !known.has(`${r.day} ${r.dev}`));
  const count = (a: number, b: number, logged: boolean) =>
    new Set(
      seen
        .filter((r) => r.first < b && r.last >= a && (!logged || r.kind !== "guest"))
        .map((r) => r.who),
    ).size;
  const days = Array.from({ length: 24 }, (_, i) => {
    const at = from + i * HOUR;
    const came = seen.filter((r) => r.first >= at && r.first < at + HOUR);
    return {
      day: hourOf(at),
      guests: came.filter((r) => r.kind === "guest").length,
      users: came.filter((r) => r.kind === "user").length,
      clan: came.filter((r) => r.kind === "clan" || r.kind === "admin").length,
      hits: 0,
    };
  });
  return {
    unit: "hour" as const,
    from,
    since: db.since(),
    days,
    visitors: { now: count(from, end, false), before: count(prev, from, false) },
    people: {
      now: count(from, end, true),
      before: count(prev, from, true),
      fresh: db.newUsers(from),
    },
    tactics: db.library(from),
    users: db.people(dayOf(from)),
  };
}

export function statsRoute(app: FastifyInstance, db: Db) {
  let salt = { day: "", value: "" };
  app.addHook("onSend", async (req, reply, payload) => {
    if (req.method !== "GET" || req.routeOptions.url !== "/api/me") return payload;
    if (reply.statusCode !== 200 && reply.statusCode !== 401) return payload;
    try {
      const now = Date.now();
      const day = dayOf(now);
      if (salt.day !== day) salt = { day, value: db.salt(day) };
      const dev = createHash("sha256")
        .update(`${salt.value}|${req.ip}|${req.headers["user-agent"] ?? ""}`)
        .digest("base64url")
        .slice(0, 22);
      const u = reply.statusCode === 200 ? req.user : null;
      if (u) db.visit(day, u.id, dev, u.admin ? "admin" : u.clan ? "clan" : "user", now);
      else db.visit(day, `g:${dev}`, dev, "guest", now);
    } catch (err) {
      req.log.error({ src: "srv", ev: "visit", err }, "visit not counted");
    }
    return payload;
  });

  app.get<{ Querystring: { days?: number } }>(
    "/api/stats",
    {
      schema: {
        querystring: {
          type: "object",
          properties: { days: { type: "integer", minimum: 1, maximum: 365 } },
        },
      },
    },
    async (req, reply) => {
      if (!isStaff(req.user!)) return reply.code(403).send({ error: "staff only" });
      const n = req.query.days ?? 30;
      const now = Date.now();
      if (n === 1) return lastDay(db, now);
      const today = startOf(dayOf(now));
      const from = dayOf(today - (n - 1) * DAY);
      const before = dayOf(today - (2 * n - 1) * DAY);
      const rows = new Map(db.visitDays(before).map((r) => [r.day, r]));
      const days = Array.from({ length: 2 * n }, (_, i) => {
        const day = dayOf(today - (2 * n - 1 - i) * DAY);
        const r = rows.get(day);
        return {
          day,
          guests: r?.guests ?? 0,
          users: r?.users ?? 0,
          clan: r?.clan ?? 0,
          hits: r?.hits ?? 0,
        };
      });
      const tomorrow = dayOf(today + DAY);
      return {
        since: db.since(),
        days,
        people: {
          now: db.visitors(from, tomorrow),
          before: db.visitors(before, from),
          fresh: db.newUsers(startOf(from)),
        },
        tactics: db.library(startOf(from)),
        users: db.people(from),
      };
    },
  );
}
