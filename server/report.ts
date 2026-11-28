import type { FastifyInstance } from "fastify";

const API = "https://discord.com/api/v10";
const CDN = "https://cdn.discordapp.com";
const COLOR = 0xd4a73a;

type Body = { text: string; map?: string; layer?: string; build?: string; share?: string };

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

export function reportRoute(app: FastifyInstance) {
  const guilds = new Map<string, string | null>();
  const text = (max: number) => ({ type: "string", maxLength: max });

  app.post<{ Body: Body }>(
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
            map: text(60),
            layer: text(80),
            build: text(60),
            share: { type: "string", pattern: "^[A-Za-z0-9_-]{10}$" },
          },
        },
      },
    },
    async (req, reply) => {
      const channel = process.env.REPORT_CHANNEL;
      const bot = process.env.DISCORD_BOT;
      if (!channel || !bot) return reply.code(503).send({ error: "reports off" });
      const headers = { authorization: `Bot ${bot}`, "content-type": "application/json" };
      const u = req.user!;
      const { text: body, map, layer, build, share } = req.body;

      if (!guilds.has(channel)) {
        const r = await fetch(`${API}/channels/${channel}`, { headers });
        guilds.set(channel, r.ok ? ((await r.json()) as { guild_id?: string }).guild_id ?? null : null);
      }
      const guild = guilds.get(channel);
      const member = !!guild && (await fetch(`${API}/guilds/${guild}/members/${u.id}`, { headers })).ok;

      const role = u.admin ? "админ" : u.clan ? "клан" : null;
      const site = process.env.PUBLIC_URL?.replace(/\/$/, "");
      const place = [map, layer && map ? layer.replace(/^[^_]*_/, "").replace(/_/g, " ") : layer]
        .filter(Boolean)
        .join(" · ");
      const fields = [
        place && { name: "Карта", value: place, inline: true },
        build && { name: "Сборка", value: build, inline: true },
        { name: "Браузер", value: browser(String(req.headers["user-agent"] ?? "")), inline: true },
        share && {
          name: "План",
          value: site ? `[открыть](${site}/#s=${share})` : `#s=${share}`,
          inline: false,
        },
      ].filter(Boolean);
      const avatar = u.avatar
        ? `${CDN}/avatars/${u.id}/${u.avatar}.${u.avatar.startsWith("a_") ? "gif" : "png"}`
        : undefined;

      const r = await fetch(`${API}/channels/${channel}/messages`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          content: member ? `<@${u.id}>` : undefined,
          embeds: [
            {
              author: member ? undefined : { name: u.name, icon_url: avatar },
              description: body,
              color: COLOR,
              fields,
              footer: role ? { text: role } : undefined,
              timestamp: new Date().toISOString(),
            },
          ],
          allowed_mentions: { parse: [] },
        }),
      });
      if (!r.ok) {
        req.log.warn({ src: "srv", ev: "report", status: r.status }, "report not sent");
        return reply.code(502).send({ error: "discord" });
      }
      req.log.info({ src: "srv", ev: "report", user: u.id }, "report sent");
      return reply.code(204).send();
    },
  );
}
