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
      twitch?: PlatformStream;
    };

const CACHE_TTL = 60 * 1000;
let cache: { exp: number; data: StreamState } | null = null;
let kickToken = "";
let kickTokenExp = 0;
let twitchToken = "";
let twitchTokenExp = 0;
let asking: Promise<StreamState> | null = null;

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
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return "";
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) return "";
  kickToken = data.access_token;
  kickTokenExp = Date.now() + Math.max(60, (data.expires_in ?? 3600) - 60) * 1000;
  return kickToken;
}

async function resolveKick(again = true): Promise<PlatformStream | undefined> {
  const slug = process.env.KICK_CHANNEL?.trim().toLowerCase();
  if (!slug || !process.env.KICK_CLIENT_ID || !process.env.KICK_CLIENT_SECRET) {
    return undefined;
  }
  const token = await getKickToken();
  if (!token) return undefined;

  const res = await fetch(
    `https://api.kick.com/public/v1/channels?slug=${encodeURIComponent(slug)}`,
    { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000) },
  );
  if (res.status === 401 && again) {
    kickToken = "";
    return resolveKick(false);
  }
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
  const channelId = process.env.YOUTUBE_CHANNEL_ID?.trim() || "UCyz_cdgAymk0gBd6RZBXKaw";
  if (!apiKey) return undefined;

  const listUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
  listUrl.searchParams.set("part", "contentDetails");
  listUrl.searchParams.set("maxResults", "5");
  listUrl.searchParams.set("playlistId", channelId.replace(/^UC/, "UU"));
  listUrl.searchParams.set("key", apiKey);
  const listRes = await fetch(listUrl, { signal: AbortSignal.timeout(4000) });
  if (!listRes.ok) return undefined;
  const list = (await listRes.json()) as {
    items?: Array<{ contentDetails?: { videoId?: string } }>;
  };
  const ids = (list.items ?? []).flatMap((v) => v.contentDetails?.videoId ?? []);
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

async function resolveTwitch(again = true): Promise<PlatformStream | undefined> {
  const channel = process.env.TWITCH_CHANNEL?.trim().toLowerCase();
  const clientId = process.env.TWITCH_CLIENT_ID?.trim();
  const secret = process.env.TWITCH_CLIENT_SECRET?.trim();
  if (!channel || !clientId || !secret) return undefined;
  const tokenUrl = new URL("https://id.twitch.tv/oauth2/token");
  tokenUrl.searchParams.set("client_id", clientId);
  tokenUrl.searchParams.set("client_secret", secret);
  tokenUrl.searchParams.set("grant_type", "client_credentials");
  if (!twitchToken || Date.now() >= twitchTokenExp) {
    const tokenRes = await fetch(tokenUrl, { method: "POST", signal: AbortSignal.timeout(4000) });
    if (!tokenRes.ok) return undefined;
    const token = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    if (!token.access_token) return undefined;
    twitchToken = token.access_token;
    twitchTokenExp = Date.now() + Math.max(60, (token.expires_in ?? 3600) - 60) * 1000;
  }
  const apiUrl = new URL("https://api.twitch.tv/helix/streams");
  apiUrl.searchParams.set("user_login", channel);
  const res = await fetch(apiUrl, {
    headers: { "client-id": clientId, authorization: `Bearer ${twitchToken}` },
    signal: AbortSignal.timeout(4000),
  });
  if (res.status === 401 && again) {
    twitchToken = "";
    return resolveTwitch(false);
  }
  if (!res.ok) return undefined;
  const json = (await res.json()) as {
    data?: Array<{ title?: string; user_name?: string; started_at?: string }>;
  };
  const stream = json.data?.[0];
  if (!stream) return undefined;
  const embed = new URL("https://player.twitch.tv/");
  embed.searchParams.set("channel", channel);
  embed.searchParams.set("autoplay", "true");
  embed.searchParams.set("muted", "true");
  return {
    title: stream.title || stream.user_name || channel,
    watchUrl: `https://www.twitch.tv/${channel}`,
    embedUrl: embed.toString(),
    started: stream.started_at,
  };
}

function withParent(data: StreamState, parent: string): StreamState {
  if (!data.live || !data.twitch) return data;
  const embed = new URL(data.twitch.embedUrl);
  embed.searchParams.set("parent", parent);
  return { ...data, twitch: { ...data.twitch, embedUrl: embed.toString() } };
}

async function resolveAll(): Promise<StreamState> {
  const [kick, youtube, twitch] = await Promise.all([
    resolveKick().catch((e) => {
      console.error("Kick error:", e);
      return undefined;
    }),
    resolveYouTube().catch((e) => {
      console.error("YT error:", e);
      return undefined;
    }),
    resolveTwitch().catch((e) => {
      console.error("Twitch error:", e);
      return undefined;
    }),
  ]);

  if (!kick && !youtube && !twitch) return { live: false };

  return {
    live: true,
    title: kick?.title || youtube?.title || twitch?.title || "Стрим клана",
    channel: kick ? "kick" : youtube ? "youtube" : "twitch",
    started: kick?.started || youtube?.started || twitch?.started,
    kick,
    youtube,
    twitch,
  };
}

export function streamRoute(app: FastifyInstance) {
  app.get("/api/stream", async (request) => {
    const parent = process.env.TWITCH_PARENT?.trim() || request.hostname || "localhost";
    if (!cache || Date.now() >= cache.exp) {
      asking ??= resolveAll().finally(() => (asking = null));
      const data = await asking;
      cache = { exp: Date.now() + CACHE_TTL, data };
    }
    return withParent(cache.data, parent);
  });
}
