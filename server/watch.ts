import type { FastifyInstance } from "fastify";
import { readFileSync } from "node:fs";

const read = (name: string) =>
  JSON.parse(readFileSync(new URL(`./screen/${name}.json`, import.meta.url), "utf8"));

export function watchRoute(app: FastifyInstance) {
  const shapes = { fonts: read("glyphs"), icons: read("icons") };
  app.get("/api/watch", async (req, reply) => {
    if (!req.user?.watch) return reply.code(403).send({ error: "role required" });
    reply.header("cache-control", "private, no-store");
    return shapes;
  });
}
