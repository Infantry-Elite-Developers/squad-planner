import { rmSync } from "node:fs";

for (const f of ["e2e.db", "e2e.db-wal", "e2e.db-shm"])
  rmSync(new URL(f, import.meta.url), { force: true });

process.env.DISCORD_GUILD = "e2e";
process.env.DISCORD_ROLE = "e2e";
const fetchReal = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (String(input) !== "https://discord.com/api/v10/users/@me/guilds/e2e/member")
    return fetchReal(input, init);
  const token = new Headers(init?.headers).get("authorization");
  const name =
    token === "Bearer e2e-alpha" ? "Alpha" : token === "Bearer e2e-bravo" ? "Bravo" : null;
  if (!name) return new Response(null, { status: 401 });
  return Response.json({ nick: name, roles: ["e2e"], user: { username: name, avatar: null } });
};
await import("../server/index.ts");
