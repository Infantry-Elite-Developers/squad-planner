import { build } from "./app.ts";

const app = await build(process.env.SQP_DB ?? "server/sqp.db");
await app.listen({ host: "127.0.0.1", port: Number(process.env.PORT ?? 8787) });

for (const s of ["SIGINT", "SIGTERM"] as const)
  process.once(s, () => app.close().then(() => process.exit(0)));
