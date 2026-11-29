import type { FastifyInstance } from "fastify";

type PlatformStream = {
  title: string;
  watchUrl: string;
  embedUrl: string;
  started?: string;
};

type StreamState =
  | { live: false }
  | {
      live: true;
      title: string;
      channel?: string;
      started?: string;
      kick?: PlatformStream;
      youtube?: PlatformStream;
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

async function resolveKick(): Promise<PlatformStream | undefined> {
  const slug = process.env.KICK_CHANNEL?.trim().toLowerCase();
  if (!slug || !process.env.KICK_CLIENT_ID || !process.env.KICK_CLIENT_SECRET) {
    return undefined;
  }
  const token = await getKickToken();
  if (!token) return undefined;

  const res = await fetch(
    `https://api.kick.com/public/v1/channels?slug=${encodeURIComponent(slug)}`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  if (!res.ok) return undefined;

  const json = (await res.json()) as {
    data?: Array<{
      slug?: string;
      stream_title?: string;
      stream?: { is_live?: boolean; start_time?: string };
    }>;
  };
  const ch = json.data?.[0];
  if (!ch?.stream?.is_live) return undefined;

  return {
    title: ch.stream_title || ch.slug || slug,
    watchUrl: `https://kick.com/${slug}`,
    embedUrl: `https://player.kick.com/${slug}?autoplay=true&muted=true`,
    started: ch.stream.start_time,
  };
}

async function resolveYouTube(): Promise<PlatformStream | undefined> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  const channelId =
    process.env.YOUTUBE_CHANNEL_ID?.trim() || "UCyz_cdgAymk0gBd6RZBXKaw";
  if (!apiKey) return undefined;

  const rssRes = await fetch(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
    { signal: AbortSignal.timeout(4000) },
  );
  if (!rssRes.ok) return undefined;

  const xml = await rssRes.text();
  const ids = [...xml.matchAll(/<yt:videoId>([^<]+)<\/yt:videoId>/g)]
    .map((m) => m[1])
    .slice(0, 5);
  if (ids.length === 0) return undefined;

  const apiUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  apiUrl.searchParams.set("part", "snippet");
  apiUrl.searchParams.set("id", ids.join(","));
  apiUrl.searchParams.set("key", apiKey);

  const apiRes = await fetch(apiUrl, { signal: AbortSignal.timeout(4000) });
  if (!apiRes.ok) return undefined;

  const json = (await apiRes.json()) as {
    items?: Array<{
      id?: string;
      snippet?: {
        title?: string;
        liveBroadcastContent?: string;
      };
    }>;
  };

  const liveItem = json.items?.find(
    (item) => item.snippet?.liveBroadcastContent === "live" && item.id,
  );
  if (!liveItem?.id) return undefined;

  return {
    title: liveItem.snippet?.title || "YouTube Live",
    watchUrl: `https://www.youtube.com/watch?v=${liveItem.id}`,
    embedUrl: `https://www.youtube.com/embed/${liveItem.id}?autoplay=1&mute=1`,
  };
}

async function resolveAll(): Promise<StreamState> {
  const [kick, youtube] = await Promise.all([
    resolveKick().catch((e) => {
      console.error("Kick error:", e);
      return undefined;
    }),
    resolveYouTube().catch((e) => {
      console.error("YT error:", e);
      return undefined;
    }),
  ]);

  if (!kick && !youtube) return { live: false };

  return {
    live: true,
    title: kick?.title || youtube?.title || "Стрим клана",
    channel: kick ? "kick" : "youtube",
    started: kick?.started || youtube?.started,
    kick,
    youtube,
  };
}

export function streamRoute(app: FastifyInstance) {
  app.get("/api/stream", async () => {
    if (cache && Date.now() < cache.exp) return cache.data;
    const data = await resolveAll();
    cache = { exp: Date.now() + CACHE_TTL, data };
    return data;
  });
}
