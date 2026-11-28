import type { FastifyInstance } from "fastify";
import { LEADER, TEAM } from "../shared/credits.ts";

type Face = { name: string | null; avatar: string | null };

const CACHE_TTL = 10 * 60 * 1000;
let cache: { exp: number; data: Record<string, Face> } | null = null;

function buildAvatar(
  guildId: string,
  userId: string,
  memberAvatar?: string | null,
  userAvatar?: string | null,
) {
  if (memberAvatar) {
    const ext = memberAvatar.startsWith("a_") ? "gif" : "webp";
    return `https://cdn.discordapp.com/guilds/${guildId}/users/${userId}/avatars/${memberAvatar}.${ext}`;
  }
  if (userAvatar) {
    const ext = userAvatar.startsWith("a_") ? "gif" : "webp";
    return `https://cdn.discordapp.com/avatars/${userId}/${userAvatar}.${ext}`;
  }
  return null;
}

async function fetchAvatar(id: string): Promise<string | null> {
  const token = process.env.DISCORD_BOT?.trim();
  const guildId = process.env.DISCORD_GUILD?.trim();
  if (!token) return null;

  if (guildId) {
    const res = await fetch(
      `https://discord.com/api/v10/guilds/${guildId}/members/${id}`,
      {
        headers: { Authorization: `Bot ${token}` },
      },
    );
    if (res.ok) {
      const m = (await res.json()) as {
        avatar?: string | null;
        user: { avatar?: string | null };
      };
      return buildAvatar(guildId, id, m.avatar, m.user.avatar);
    }
  }

  const res = await fetch(`https://discord.com/api/v10/users/${id}`, {
    headers: { Authorization: `Bot ${token}` },
  });
  if (!res.ok) return null;

  const u = (await res.json()) as { avatar?: string | null };
  return buildAvatar("", id, null, u.avatar);
}

export function creditsRoute(app: FastifyInstance) {
  app.get("/api/credits", async () => {
    if (cache && Date.now() < cache.exp) return cache.data;

    const ids = [LEADER, ...TEAM]
      .map((p) => p.id)
      .filter((id): id is string => Boolean(id));
    const entries = await Promise.all(
      ids.map(
        async (id): Promise<[string, Face]> => [
          id,
          { name: null, avatar: await fetchAvatar(id) },
        ],
      ),
    );

    const data = Object.fromEntries(entries);
    cache = { exp: Date.now() + CACHE_TTL, data };
    return data;
  });
}
