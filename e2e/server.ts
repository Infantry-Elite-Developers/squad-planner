import { rmSync } from "node:fs";

for (const f of ["e2e.db", "e2e.db-wal", "e2e.db-shm"])
  rmSync(new URL(f, import.meta.url), { force: true });
await import("../server/index.ts");
