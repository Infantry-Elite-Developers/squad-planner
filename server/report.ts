import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyBaseLogger, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { TEAM } from "../shared/credits.ts";
import type { Db } from "./db.ts";

const API = "https://discord.com/api/v10";
const CDN = "https://cdn.discordapp.com";

type Body = {
  text: string;
  map?: string;
  layer?: string;
  build?: string;
  share?: string;
  diag?: string[];
  trail?: string[];
  errors?: string[];
};

const code = (lines: string[]) =>
  "```\n" + lines.join("\n").replace(/`/g, "ˋ").slice(0, 1000) + "\n```";

const tail = (lines: string[]) => {
  const out = lines.map((l) => l.replace(/`/g, "ˋ"));
  while (out.length > 1 && out.join("\n").length > 1000) out.shift();
  return "```\n" + out.join("\n").slice(-1000) + "\n```";
};

const BROWSERS: [RegExp, string][] = [
  [/YaBrowser\/(\d+)/, "Yandex"],
  [/Edg\w*\/(\d+)/, "Edge"],
  [/OPR\/(\d+)/, "Opera"],
  [/Firefox\/(\d+)/, "Firefox"],
  [/Chrome\/(\d+)/, "Chrome"],
  [/Version\/(\d+)[^ ]* (?:Mobile\/\S+ )?Safari/, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/Android/, "Android"],
  [/iPhone|iPad|iPod/, "iOS"],
  [/Windows/, "Windows"],
  [/Mac OS X/, "macOS"],
  [/Linux/, "Linux"],
];

export function browser(ua: string) {
  const b = BROWSERS.find(([re]) => re.test(ua));
  const os = SYSTEMS.find(([re]) => re.test(ua))?.[1];
  if (!b && !os) return ua.slice(0, 100) || "?";
  const name = b ? `${b[1]} ${b[0].exec(ua)![1]}` : "?";
  return os ? `${name} · ${os}` : name;
}

export const LEVELS = {
  low: { name: "Мелочь", color: 0x3d9bff },
  mid: { name: "Мешает работать", color: 0xf0a020 },
  high: { name: "Не работает", color: 0xe5484d },
} as const;
type Level = keyof typeof LEVELS;

const devs = () => {
  const own = (process.env.REPORT_PING ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^\d+$/.test(s));
  return own.length ? own : TEAM.filter((p) => p.role === "Разработчик").map((p) => p.id);
};

const admins = () =>
  (process.env.DISCORD_ADMINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^\d+$/.test(s));

export const STATUS = {
  open: { name: "Открыта", color: 0 },
  work: { name: "В работе", color: 0x8b5cf6 },
  done: { name: "Готово", color: 0x2fbf71 },
  nobug: { name: "Не баг", color: 0x6b7280 },
} as const;
type Status = keyof typeof STATUS;

const BUTTONS: Record<Status, { label: string; style: number }> = {
  work: { label: "В работу", style: 1 },
  done: { label: "Готово", style: 3 },
  nobug: { label: "Не баг", style: 2 },
  open: { label: "Открыть снова", style: 2 },
};
const NEXT: Record<Status, Status[]> = {
  open: ["work", "done", "nobug"],
  work: ["done", "nobug"],
  done: ["open"],
  nobug: ["open"],
};
const buttons = (id: number, status: Status) => [
  {
    type: 1,
    components: NEXT[status].map((s) => ({
      type: 2,
      style: BUTTONS[s].style,
      label: BUTTONS[s].label,
      custom_id: `sqp:${s}:${id}`,
    })),
  },
];

type Card = {
  color: number;
  fields: { name: string; value: string; inline?: boolean }[];
  [k: string]: unknown;
};

export const isStaff = (u: { id: string; admin: boolean }) =>
  u.admin || devs().includes(u.id) || admins().includes(u.id);

const GUEST_HOUR = 20;
const SLOW = 1500;
const PATIENCE = 8000;
const AGAIN = [2, 10, 60, 300, 1800].map((s) => s * 1000);
const KEEP = 7 * 24 * 3600_000;

export const hookKey = () => {
  const own = process.env.REPORT_HOOK_KEY;
  if (own) return own;
  const bot = process.env.DISCORD_BOT;
  return bot ? createHmac("sha256", bot).update("squad-planner:report-hook").digest("hex") : "";
};

export function reportRoute(app: FastifyInstance, db: Db) {
  const history = (id: number) =>
    db.history(id).map(({ by, name, ...e }) => ({
      ...e,
      name: name ?? TEAM.find((p) => p.id === by)?.name ?? null,
    }));
  const text = (max: number) => ({ type: "string", maxLength: max });
  const guests: number[] = [];

  app.post<{ Body: Body & { level?: Level } }>(
    "/api/report",
    {
      bodyLimit: 8 * 1024,
      config: {
        rateLimit: {
          max: (_req: unknown, key: string) => (key.startsWith("s:") ? 3 : 2),
          timeWindow: "10 minutes",
        },
      },
      schema: {
        body: {
          type: "object",
          required: ["text"],
          properties: {
            text: { type: "string", minLength: 3, maxLength: 1500 },
            level: { type: "string", enum: ["low", "mid", "high"] },
            map: text(60),
            layer: text(80),
            build: text(60),
            share: { type: "string", pattern: "^[A-Za-z0-9_-]{10}$" },
            diag: { type: "array", maxItems: 8, items: { type: "string", maxLength: 200 } },
            trail: { type: "array", maxItems: 20, items: { type: "string", maxLength: 160 } },
            errors: { type: "array", maxItems: 3, items: { type: "string", maxLength: 300 } },
          },
        },
      },
    },
    async (req, reply) => {
      const channel = process.env.REPORT_CHANNEL;
      const bot = process.env.DISCORD_BOT;
      if (!channel || !bot) return reply.code(503).send({ error: "reports off" });
      const u = req.user;
      const now = Date.now();
      if (!u) {
        while (guests.length && now - guests[0] > 3600_000) guests.shift();
        if (guests.length >= GUEST_HOUR) return reply.code(429).send({ error: "busy" });
        guests.push(now);
      }
      const { text: body, map, layer, build, share, diag = [], trail = [], errors = [] } = req.body;
      const level: Level = req.body.level ?? "mid";
      const lv = LEVELS[level];
      const { id, key } = db.report(u?.id ?? "", level, body);
      const role = !u ? "гость" : u.admin ? "админ" : u.clan ? "клан" : null;
      const site = process.env.PUBLIC_URL?.replace(/\/$/, "");
      const host = site ? new URL(site).host : "squad planner";
      const place = [map, layer && map ? layer.replace(/^[^_]*_/, "").replace(/_/g, " ") : layer]
        .filter(Boolean)
        .join(" · ");
      const fields = [
        { name: "Статус", value: STATUS.open.name, inline: true },
        { name: "Время", value: `<t:${Math.floor(now / 1000)}:f>`, inline: true },
        { name: "Важность", value: lv.name, inline: true },
        place && { name: "Карта", value: place, inline: true },
        build && { name: "Сборка", value: build, inline: true },
        { name: "Браузер", value: browser(String(req.headers["user-agent"] ?? "")), inline: true },
        share && {
          name: "План",
          value: site ? `[открыть](${site}/#s=${share})` : `#s=${share}`,
          inline: false,
        },
        trail.length > 0 && { name: "Что было до отправки", value: tail(trail), inline: false },
        diag.length > 0 && { name: "Обстановка", value: code(diag), inline: false },
        errors.length > 0 && { name: "Последние ошибки", value: code(errors), inline: false },
      ].filter(Boolean) as Card["fields"];
      const avatar = u?.avatar
        ? `${CDN}/avatars/${u.id}/${u.avatar}.${u.avatar.startsWith("a_") ? "gif" : "png"}`
        : undefined;
      const card: Card = {
        title: `Проблема #${id}`,
        author: { name: u?.name ?? "Гость", icon_url: avatar },
        description: body,
        color: lv.color,
        fields,
        footer: { text: [host, `ID ${id}`, role].filter(Boolean).join(" · ") },
        timestamp: new Date(now).toISOString(),
      };

      db.setCard(id, null, card);
      await sync(id, req.log);
      req.log.info({ src: "srv", ev: "report", user: u?.id ?? "guest", id }, "report saved");
      return reply.code(201).send({ id, key });
    },
  );

  app.post<{ Body: { items?: { id: number; key: string }[] } }>(
    "/api/reports/check",
    {
      schema: {
        body: {
          type: "object",
          properties: {
            items: {
              type: "array",
              maxItems: 30,
              items: {
                type: "object",
                required: ["id", "key"],
                properties: { id: { type: "integer" }, key: { type: "string", maxLength: 40 } },
              },
            },
          },
        },
      },
    },
    async (req) =>
      db
        .tickets(req.body.items ?? [], req.user?.id ?? null)
        .map((t) => ({ ...t, log: history(t.id) })),
  );

  const queue = new Map<number, Promise<void>>();
  const timers = new Map<number, NodeJS.Timeout>();
  let closed = false;
  app.addHook("onClose", async () => {
    closed = true;
    for (const t of timers.values()) clearTimeout(t);
  });
  app.addHook("onReady", async () => {
    for (const id of db.unsent(Date.now() - KEEP)) void sync(id, app.log);
  });
  const deliver = (id: number, log: FastifyBaseLogger, tries: number) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    const again = (wait = 0) => {
      if (closed || tries >= AGAIN.length) return;
      const t = setTimeout(
        () => void deliver(id, log, tries + 1),
        Math.max(wait, AGAIN[tries]),
      ).unref();
      clearTimeout(timers.get(id));
      timers.set(id, t);
    };
    const run = async () => {
      const channel = process.env.REPORT_CHANNEL;
      const bot = process.env.DISCORD_BOT;
      const t = db.ticket(id);
      if (!channel || !bot || !t?.card) return;
      try {
        const status = (t.status in STATUS ? t.status : "open") as Status;
        const st = STATUS[status];
        const card = JSON.parse(t.card) as Card;
        card.color =
          status === "open"
            ? LEVELS[(t.level as Level) in LEVELS ? (t.level as Level) : "mid"].color
            : st.color;
        const value =
          status === "open" || !t.by
            ? st.name
            : `${st.name} · <@${t.by}> · <t:${Math.floor((t.changed ?? Date.now()) / 1000)}:R>`;
        card.fields = card.fields
          .filter((f) => f.name !== "Ответ разработчика")
          .map((f) => (f.name === "Статус" ? { ...f, value } : f));
        if (t.reply)
          card.fields.push({ name: "Ответ разработчика", value: t.reply, inline: false });
        const ping = devs().filter((d) => d !== t.user);
        const level = LEVELS[(t.level as Level) in LEVELS ? (t.level as Level) : "mid"].name;
        const body = { embeds: [card], components: buttons(id, status) };
        const r = await fetch(`${API}/channels/${channel}/messages${t.msg ? `/${t.msg}` : ""}`, {
          method: t.msg ? "PATCH" : "POST",
          headers: { authorization: `Bot ${bot}`, "content-type": "application/json" },
          body: JSON.stringify(
            t.msg
              ? body
              : {
                  ...body,
                  content: [...ping.map((d) => `<@${d}>`), `Проблема #${id} · ${level}`].join(" "),
                  allowed_mentions: { parse: [], users: ping },
                  nonce: `report-${id}`,
                  enforce_nonce: true,
                },
          ),
          signal: AbortSignal.timeout(PATIENCE),
        });
        if (r.ok) {
          const msg = t.msg ?? ((await r.json()) as { id?: string }).id;
          if (msg) db.setCard(id, msg, card);
          return;
        }
        log.warn({ src: "srv", ev: "report-card", status: r.status, id }, "card not updated");
        if (r.status === 429 || r.status >= 500)
          again((Number(r.headers.get("retry-after")) || 0) * 1000);
      } catch (e) {
        log.warn({ src: "srv", ev: "report-card", id, err: String(e) }, "card not updated");
        again();
      }
    };
    const next = (queue.get(id) ?? Promise.resolve()).then(run);
    queue.set(id, next);
    void next.then(() => {
      if (queue.get(id) === next) queue.delete(id);
    });
    return next;
  };
  const sync = (id: number, log: FastifyBaseLogger) => {
    let timer: NodeJS.Timeout | undefined;
    const slow = new Promise<void>((ok) => {
      timer = setTimeout(ok, SLOW);
    });
    return Promise.race([deliver(id, log, 0), slow]).finally(() => clearTimeout(timer));
  };

  type Moved =
    | { ok: true }
    | { ok: false; code: 404 }
    | { ok: false; code: 409; status: Status; name: string };

  async function move(
    id: number,
    action: Status,
    by: string,
    text: string | undefined,
    from: Status | undefined,
    via: "site" | "discord",
    log: FastifyBaseLogger,
  ): Promise<Moved> {
    const t = db.ticket(id);
    if (!t) return { ok: false, code: 404 };
    const cur = (t.status in STATUS ? t.status : "open") as Status;
    const answer = action === "done" ? text?.trim() || null : action === "open" ? null : t.reply;
    if (
      (from && from !== cur) ||
      !NEXT[cur].includes(action) ||
      !db.setStatus(id, cur, action, by, answer, via)
    ) {
      void sync(id, log);
      const who = db.fullTicket(id);
      const name = who?.byName ?? TEAM.find((p) => p.id === who?.by)?.name ?? "";
      log.info({ src: "srv", ev: "report-status", id, action, by, cur }, "report status conflict");
      return { ok: false, code: 409, status: cur, name };
    }
    log.info({ src: "srv", ev: "report-status", id, action, by }, "report status");
    await sync(id, log);
    return { ok: true };
  }

  const answer = (reply: FastifyReply, id: number, m: Moved, action: Status) => {
    if (m.ok) return { ok: true, status: action };
    if (m.code === 404) return reply.code(404).send({ error: "not found" });
    const st = STATUS[m.status].name;
    return reply.code(409).send({
      error: "conflict",
      status: m.status,
      by: m.name || null,
      message: `Тикет #${id} уже: ${st}${m.name && m.status !== "open" ? ` (${m.name})` : ""}. Карточка обновлена`,
    });
  };

  const staffOnly = (req: FastifyRequest, reply: FastifyReply) =>
    req.user && isStaff(req.user) ? null : reply.code(403).send({ error: "staff only" });

  app.get<{ Querystring: { status?: string; q?: string } }>(
    "/api/reports",
    {
      schema: {
        querystring: {
          type: "object",
          properties: {
            status: { type: "string", enum: ["all", "open", "work", "done", "nobug"] },
            q: { type: "string", maxLength: 100 },
          },
        },
      },
    },
    async (req, reply) =>
      staffOnly(req, reply) ?? db.allTickets(req.query.status ?? "all", req.query.q ?? ""),
  );

  app.get<{ Params: { id: number } }>(
    "/api/reports/:id",
    {
      schema: {
        params: { type: "object", required: ["id"], properties: { id: { type: "integer" } } },
      },
    },
    async (req, reply) => {
      const deny = staffOnly(req, reply);
      if (deny) return deny;
      const t = db.fullTicket(req.params.id);
      if (!t) return reply.code(404).send({ error: "not found" });
      const card = t.card ? (JSON.parse(t.card) as Card) : null;
      const { card: _skip, key: _key, ...rest } = t;
      return { ...rest, fields: card?.fields ?? [], log: history(t.id) };
    },
  );

  app.post<{ Params: { id: number }; Body: { action: Status; reply?: string; from?: Status } }>(
    "/api/reports/:id/status",
    {
      config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
      schema: {
        params: { type: "object", required: ["id"], properties: { id: { type: "integer" } } },
        body: {
          type: "object",
          required: ["action"],
          properties: {
            action: { type: "string", enum: ["open", "work", "done", "nobug"] },
            reply: { type: "string", maxLength: 300 },
            from: { type: "string", enum: ["open", "work", "done", "nobug"] },
          },
        },
      },
    },
    async (req, reply) => {
      const deny = staffOnly(req, reply);
      if (deny) return deny;
      const { id } = req.params;
      const { action, from } = req.body;
      return answer(
        reply,
        id,
        await move(id, action, req.user!.id, req.body.reply, from, "site", req.log),
        action,
      );
    },
  );

  app.post<{ Body: { id: number; action: Status; by: string; reply?: string } }>(
    "/api/reports/hook",
    {
      config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["id", "action", "by"],
          properties: {
            id: { type: "integer" },
            action: { type: "string", enum: ["open", "work", "done", "nobug"] },
            by: { type: "string", pattern: "^\\d+$" },
            reply: { type: "string", maxLength: 300 },
          },
        },
      },
    },
    async (req, reply) => {
      const secret = hookKey();
      const got = String(req.headers["x-bot-key"] ?? "");
      const a = Buffer.from(got);
      const b = Buffer.from(secret);
      if (!secret || a.length !== b.length || !timingSafeEqual(a, b))
        return reply.code(401).send({ error: "bad key" });
      const { id, action, by } = req.body;
      if (![...devs(), ...admins()].includes(by))
        return reply.code(403).send({ error: "not a developer" });
      return answer(
        reply,
        id,
        await move(id, action, by, req.body.reply, undefined, "discord", req.log),
        action,
      );
    },
  );
}
