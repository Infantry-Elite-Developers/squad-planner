import assert from "node:assert/strict";
import { test } from "node:test";
import Fastify from "fastify";
import { streamRoute } from "../stream.ts";

test("a YouTube broadcast is found in the channel uploads as soon as it starts", async (t) => {
  const keys = ["YOUTUBE_API_KEY", "YOUTUBE_CHANNEL_ID", "KICK_CHANNEL", "TWITCH_CHANNEL"];
  const before = keys.map((k) => [k, process.env[k]] as const);
  t.after(() => {
    for (const [k, v] of before)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
  delete process.env.KICK_CHANNEL;
  delete process.env.TWITCH_CHANNEL;
  process.env.YOUTUBE_API_KEY = "key";
  process.env.YOUTUBE_CHANNEL_ID = "UCclan";
  t.mock.method(globalThis, "fetch", async (input: URL | string) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/playlistItems") && url.searchParams.get("playlistId") === "UUclan")
      return Response.json({
        items: [{ contentDetails: { videoId: "now" } }, { contentDetails: { videoId: "old" } }],
      });
    if (url.pathname.endsWith("/videos") && url.searchParams.get("id") === "now,old")
      return Response.json({
        items: [
          { id: "old", snippet: { title: "Запись", liveBroadcastContent: "none" } },
          { id: "now", snippet: { title: "Эфир", liveBroadcastContent: "live" } },
        ],
      });
    return new Response("<feed></feed>");
  });
  const app = Fastify();
  streamRoute(app);
  const res = (await app.inject("/api/stream")).json();
  assert.equal(res.live, true);
  assert.equal(res.youtube.title, "Эфир");
  assert.match(res.youtube.embedUrl, /\/embed\/now\?/);
});
