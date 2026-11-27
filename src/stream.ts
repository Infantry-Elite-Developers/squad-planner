import type { FastifyInstance } from "fastify";

export type StreamStatus = {
  live: boolean;
  channel?: string;
  title?: string;
  embedUrl?: string;
  watchUrl?: string;
};

const env = process.env;
const CACHE_TTL = 60 * 1000;

let cached: { at: number; data: StreamStatus } | null = null;
let appToken: { value: string; exp: number } | null = null;

async function getToken(
  clientId: string,
  clientSecret: string,
): Promise<string | null> {
  const now = Date.now();
  if (appToken && now < appToken.exp) return appToken.value;
  const q = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "client_credentials",
  });
  const r = await fetch(`https://id.twitch.tv/oauth2/token?${q}`, {
    method: "POST",
  });
  if (!r.ok) return null;
  const body = (await r.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!body.access_token) return null;
  appToken = {
    value: body.access_token,
    exp: now + Math.max(60, (body.expires_in ?? 3600) - 60) * 1000,
  };
  return appToken.value;
}

async function resolveStream(): Promise<StreamStatus> {
  const channel = env.TWITCH_CHANNEL?.trim().toLowerCase();
  const clientId = env.TWITCH_CLIENT_ID?.trim();
  const clientSecret = env.TWITCH_CLIENT_SECRET?.trim();
  const parent = env.STREAM_PARENT?.trim() || "localhost";
  if (!channel || !clientId || !clientSecret) return { live: false };

  const token = await getToken(clientId, clientSecret);
  if (!token) return { live: false };

  const u = new URL("https://api.twitch.tv/helix/streams");
  u.searchParams.set("user_login", channel);
  const r = await fetch(u, {
    headers: {
      "Client-ID": clientId,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!r.ok) return { live: false };

  const body = (await r.json()) as {
    data?: Array<{ user_login?: string; title?: string }>;
  };
  const item = body.data?.[0];
  if (!item) return { live: false };

  const login = item.user_login || channel;
  return {
    live: true,
    channel: login,
    title: item.title,
    watchUrl: `https://twitch.tv/${login}`,
    embedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(login)}&parent=${encodeURIComponent(parent)}&muted=true`,
  };
}

export function streamRoute(app: FastifyInstance) {
  app.get("/api/stream", { config: { rateLimit: false } }, async () => {
    const now = Date.now();
    if (cached && now - cached.at < CACHE_TTL) return cached.data;
    const data = await resolveStream().catch(() => ({ live: false }));
    cached = { at: now, data };
    return data;
  });
}
