import type { FastifyInstance } from "fastify";
import { TEAM } from "../shared/credits.ts";
import type { Db } from "./db.ts";

const API = "https://discord.com/api/v10";
const CDN = "https://cdn.discordapp.com";
const COLOR = 0xd4a73a;

type Body = {
  text: string;
  map?: string;
  layer?: string;
  build?: string;
  share?: string;
  diag?: string[];
  errors?: string[];
};

const code = (lines: string[]) =>
  "```\n" + lines.join("\n").replace(/`/g, "ˋ").slice(0, 1000) + "\n```";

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

export function reportRoute(app: FastifyInstance, db: Db) {
  const text = (max: number) => ({ type: "string", maxLength: max });

  app.post<{ Body: Body & { level?: Level } }>(
    "/api/report",
    {
      bodyLimit: 8 * 1024,
      config: { rateLimit: { max: 3, timeWindow: "10 minutes" } },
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
            errors: { type: "array", maxItems: 3, items: { type: "string", maxLength: 300 } },
          },
        },
      },
    },
    async (req, reply) => {
      const channel = process.env.REPORT_CHANNEL;
      const bot = process.env.DISCORD_BOT;
      if (!channel || !bot) return reply.code(503).send({ error: "reports off" });
      const u = req.user!;
      const { text: body, map, layer, build, share, diag = [], errors = [] } = req.body;
      const level: Level = req.body.level ?? "mid";
      const lv = LEVELS[level];
      const id = db.report(u.id, level, body);
      const ping = devs().filter((d) => d !== u.id);
      const role = u.admin ? "админ" : u.clan ? "клан" : null;
      const site = process.env.PUBLIC_URL?.replace(/\/$/, "");
      const host = site ? new URL(site).host : "squad planner";
      const place = [map, layer && map ? layer.replace(/^[^_]*_/, "").replace(/_/g, " ") : layer]
        .filter(Boolean)
        .join(" · ");
      const now = Date.now();
      const fields = [
        { name: "Статус", value: "Открыта", inline: true },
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
        diag.length > 0 && { name: "Диагностика", value: code(diag), inline: false },
        { name: "Последние ошибки", value: errors.length ? code(errors) : "нет", inline: false },
      ].filter(Boolean);
      const avatar = u.avatar
        ? `${CDN}/avatars/${u.id}/${u.avatar}.${u.avatar.startsWith("a_") ? "gif" : "png"}`
        : undefined;

      const r = await fetch(`${API}/channels/${channel}/messages`, {
        method: "POST",
        headers: { authorization: `Bot ${bot}`, "content-type": "application/json" },
        body: JSON.stringify({
          content: [...ping.map((d) => `<@${d}>`), `Проблема #${id} · ${lv.name}`].join(" "),
          embeds: [
            {
              title: `Проблема #${id}`,
              author: { name: u.name, icon_url: avatar },
              description: body,
              color: lv.color,
              fields,
              footer: { text: [host, `ID ${id}`, role].filter(Boolean).join(" · ") },
              timestamp: new Date(now).toISOString(),
            },
          ],
          allowed_mentions: { parse: [], users: ping },
        }),
      });
      if (!r.ok) {
        req.log.warn({ src: "srv", ev: "report", status: r.status, id }, "report not sent");
        return reply.code(502).send({ error: "discord" });
      }
      req.log.info({ src: "srv", ev: "report", user: u.id, id }, "report sent");
      return reply.code(204).send();
    },
  );
}
