import { rmSync } from "node:fs";

for (const f of ["e2e.db", "e2e.db-wal", "e2e.db-shm"])
  rmSync(new URL(f, import.meta.url), { force: true });

process.env.DISCORD_ID = "e2e";
process.env.DISCORD_SECRET = "e2e";
process.env.DISCORD_GUILD = "e2e";
process.env.DISCORD_ROLE = "e2e";
process.env.DISCORD_TRANSLATORS = "2";
process.env.DISCORD_WATCH = "watch";
const API = "https://discord.com/api/v10";
const people: Record<string, { id: string; name: string; roles: string[] }> = {
  "Bearer e2e-alpha": { id: "1", name: "Alpha", roles: ["e2e", "watch"] },
  "Bearer e2e-bravo": { id: "2", name: "Bravo", roles: ["e2e"] },
};
const fetchReal = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url === `${API}/oauth2/token`) {
    const code = new URLSearchParams(String(init?.body)).get("code");
    return code?.startsWith("e2e-")
      ? Response.json({ access_token: code })
      : new Response(null, { status: 400 });
  }
  const who = people[new Headers(init?.headers).get("authorization") ?? ""];
  if (url === `${API}/users/@me`)
    return who
      ? Response.json({ id: who.id, username: who.name, global_name: who.name, avatar: null })
      : new Response(null, { status: 401 });
  if (url !== `${API}/users/@me/guilds/e2e/member`) return fetchReal(input, init);
  if (!who) return new Response(null, { status: 401 });
  return Response.json({
    nick: who.name,
    roles: who.roles,
    user: { username: who.name, avatar: null },
  });
};
await import("../server/index.ts");
