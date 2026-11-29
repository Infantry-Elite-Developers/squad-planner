import type { FastifyInstance } from "fastify";

type StreamState =
  | { live: false }
  | {
      live: true;
      channel: string;
      title: string;
      watchUrl: string;
      embedUrl: string;
      started?: string;
    };

const CACHE_TTL = 60 * 1000;
let cache: { exp: number; data: StreamState } | null = null;
let kickToken = "";
let kickTokenExp = 0;

async function getKickToken(): Promise<string> {
  if (kickToken && Date.now() < kickTokenExp) return kickToken;
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: process.env.KICK_CLIENT_ID || "",
    client_secret: process.env.KICK_CLIENT_SECRET || "",
  });
  const res = await fetch("https://id.kick.com/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) return "";
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) return "";
  kickToken = data.access_token;
  kickTokenExp =
    Date.now() + Math.max(60, (data.expires_in ?? 3600) - 60) * 1000;
  return kickToken;
}

async function resolveKick(): Promise<StreamState> {
  const slug = process.env.KICK_CHANNEL?.trim().toLowerCase();
  if (!slug || !process.env.KICK_CLIENT_ID || !process.env.KICK_CLIENT_SECRET) {
    return { live: false };
  }
  const token = await getKickToken();
  if (!token) return { live: false };

  const res = await fetch(
    `https://api.kick.com/public/v1/channels?slug=${encodeURIComponent(slug)}`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  if (!res.ok) return { live: false };

  const json = (await res.json()) as {
    data?: Array<{
      slug?: string;
      stream_title?: string;
      stream?: { is_live?: boolean; start_time?: string };
    }>;
  };
  const ch = json.data?.[0];
  if (!ch?.stream?.is_live) return { live: false };

  return {
    live: true,
    channel: ch.slug || slug,
    title: ch.stream_title || slug,
    watchUrl: `https://kick.com/${slug}`,
    embedUrl: `https://player.kick.com/${slug}?autoplay=true&muted=false`,
    started: ch.stream.start_time,
  };
}

export function streamRoute(app: FastifyInstance) {
  app.get("/api/stream", async () => {
    if (cache && Date.now() < cache.exp) return cache.data;
    const data = await resolveKick().catch(
      (): StreamState => ({ live: false }),
    );
    cache = { exp: Date.now() + CACHE_TTL, data };
    return data;
  });
}
