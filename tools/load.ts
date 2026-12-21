import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { DatabaseSync } from "node:sqlite";
import { HocuspocusProvider } from "@hocuspocus/provider";
import WebSocket from "ws";
import * as Y from "yjs";
import { open } from "../server/db.ts";

const PER = Number(process.env.PER ?? 5);
const STEPS = (process.env.STEPS ?? "20,50,100,200,400").split(",").map(Number);
const HOLD = Number(process.env.HOLD ?? 20) * 1000;
const MOVE = Number(process.env.MOVE ?? 1000);
const CURSOR = Number(process.env.CURSOR ?? 100);
const PORT = Number(process.env.PORT ?? 8795);
const SLOW = 1000;

const base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), "sqp-load-"));
const file = join(dir, "load.db");
const max = Math.max(...STEPS);
const week = Date.now() + 7 * 864e5;
const plan = {
  v: 1 as const,
  m: "albasrah",
  l: "AlBasrah_AAS_v1",
  u: 0 as const,
  p: [],
  o: [],
  d: [],
};

const db = open(file);
const sids: string[] = [];
const rooms: string[] = [];
for (let i = 0; i < max; i++) {
  const id = String(i + 1);
  sids.push(db.login({ id, name: `bot${id}`, avatar: null }, false, true, week));
  if (i % PER === 0) rooms.push(db.add(`load ${rooms.length + 1}`, plan, id).id);
  else db.addEditor(rooms[rooms.length - 1], id);
}
db.close();

const server = spawn(process.execPath, ["server/index.ts"], {
  env: { ...process.env, PORT: String(PORT), SQP_DB: file },
  stdio: ["ignore", "ignore", "inherit"],
});
const pid = server.pid!;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; ; i++) {
  if (i > 100) throw new Error("server did not start");
  try {
    if ((await fetch(`${base}/api/health`)).ok) break;
  } catch {
    await wait(200);
  }
}

async function usage(): Promise<{ cpu: number; rss: number }> {
  if (process.platform === "linux") {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
    const rss = Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"))![1]);
    return { cpu: (Number(stat[11]) + Number(stat[12])) / 100, rss: rss / 1024 };
  }
  const { stdout } = await promisify(execFile)("powershell", [
    "-NoProfile",
    "-Command",
    `$p = Get-Process -Id ${pid}; "$($p.CPU) $($p.WorkingSet64)"`,
  ]);
  const out = stdout.trim();
  const [cpu, rss] = out.replace(",", ".").split(" ").map(Number);
  return { cpu, rss: rss / 2 ** 20 };
}

const size = () =>
  [file, `${file}-wal`].reduce((a, f) => a + (existsSync(f) ? statSync(f).size : 0), 0) / 2 ** 20;

const socket = (sid: string) =>
  class extends WebSocket {
    constructor(url: string, protocols?: string | string[]) {
      super(url, protocols, { headers: { cookie: `sid=${sid}`, origin: base } });
    }
  };

type Bot = { p: HocuspocusProvider; timers: NodeJS.Timeout[] };
const bots: Bot[] = [];
let lags: number[] = [];
let failed = 0;

function bot(i: number): Promise<Bot> {
  const doc = new Y.Doc();
  const objs = doc.getMap<{ t: number }>("objs");
  const me = `0:bot${i}`;
  objs.observe((e) => {
    if (e.transaction.local) return;
    const now = Date.now();
    for (const k of e.keysChanged) {
      const v = objs.get(k);
      if (k !== me && v?.t) lags.push(now - v.t);
    }
  });
  return new Promise((done) => {
    const p = new HocuspocusProvider({
      url: `ws://127.0.0.1:${PORT}/api/collab`,
      name: rooms[Math.floor(i / PER)],
      document: doc,
      WebSocketPolyfill: socket(sids[i]),
      onAuthenticationFailed: () => failed++,
      onSynced: () => {
        const x = Math.random() * 3000;
        const y = Math.random() * 3000;
        const timers = [
          setInterval(
            () => {
              objs.set(me, {
                id: `bot${i}`,
                type: "map_genericinfantry",
                side: "blue",
                angle: 0,
                x: x + Math.random() * 200,
                y: y + Math.random() * 200,
                t: Date.now(),
              } as { t: number });
            },
            MOVE + Math.random() * 200,
          ),
          setInterval(
            () =>
              p.setAwarenessField("cursor", {
                x: x + Math.random() * 500,
                y: y + Math.random() * 500,
              }),
            CURSOR,
          ),
        ];
        done({ p, timers });
      },
    } as ConstructorParameters<typeof HocuspocusProvider>[0]);
  });
}

const pct = (a: number[], q: number) =>
  a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : 0;

const loop = monitorEventLoopDelay({ resolution: 10 });
loop.enable();
const rows: Record<string, string | number>[] = [];
try {
  for (const n of STEPS) {
    const add = [];
    for (let i = bots.length; i < n; i++) add.push(bot(i));
    const joined = await Promise.race([Promise.all(add), wait(60000).then(() => null)]);
    if (!joined) {
      console.log(`${n}: bots did not join within 60 s`);
      break;
    }
    bots.push(...joined);
    await wait(2000);
    lags = [];
    loop.reset();
    const ping: number[] = [];
    const u0 = await usage();
    const t0 = Date.now();
    let peak = u0.rss;
    while (Date.now() - t0 < HOLD) {
      const s = Date.now();
      const r = await fetch(`${base}/api/health`, { headers: { cookie: `sid=${sids[0]}` } });
      ping.push(Date.now() - s);
      if (!r.ok) failed++;
      peak = Math.max(peak, (await usage()).rss);
      await wait(1000);
    }
    const u1 = await usage();
    const secs = (Date.now() - t0) / 1000;
    const row = {
      bots: n,
      rooms: Math.ceil(n / PER),
      "edit p50 ms": pct(lags, 0.5),
      "edit p95 ms": pct(lags, 0.95),
      "edit max ms": pct(lags, 1),
      edits: lags.length,
      "api p95 ms": pct(ping, 0.95),
      "server cpu %": Math.round(((u1.cpu - u0.cpu) / secs) * 100),
      "server MB": Math.round(peak),
      "bots lag ms": Math.round(loop.percentile(95) / 1e6),
      "db MB": Math.round(size() * 10) / 10,
      errors: failed,
    };
    rows.push(row);
    console.log(JSON.stringify(row));
    if (row["edit p95 ms"] > SLOW || failed) break;
  }
} finally {
  for (const b of bots) {
    b.timers.forEach(clearInterval);
    b.p.destroy();
  }
  await wait(3000);
  server.kill();
  await wait(500);
  const db = new DatabaseSync(file, { readOnly: true });
  const one = (sql: string) => db.prepare(sql).get() as Record<string, number>;
  const kb = (v: number | null) => Math.round((v ?? 0) / 102.4) / 10;
  const docs = one("select count(*) n, sum(length(state)) s, max(length(state)) m from docs");
  const tac = one("select count(*) n, sum(length(plan)) s, max(length(plan)) m from tactics");
  const ver = one("select count(*) n, sum(length(plan)) s from versions");
  console.log(
    `rooms state: ${docs.n} docs, ${kb(docs.s)} KB total, ${kb(docs.m)} KB max; ` +
      `tactics: ${tac.n}, plans ${kb(tac.s)} KB, ${kb(tac.m)} KB max; versions: ${ver.n}, ${kb(ver.s)} KB; ` +
      `db file ${Math.round(size() * 10) / 10} MB`,
  );
  db.close();
  rmSync(dir, { recursive: true, force: true });
}
console.table(rows);
process.exit(0);
