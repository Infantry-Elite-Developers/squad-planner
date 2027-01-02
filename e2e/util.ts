import { encode } from "../src/heights.ts";
import { execFileSync } from "node:child_process";
import type { Browser, BrowserContext, BrowserContextOptions, Page } from "@playwright/test";

const base = "http://localhost:5180";
let sids: { a: string[]; b: string[] } | null = null;

export const uniq = (name: string) => `${name} ${Math.random().toString(36).slice(2, 6)}`;

const seed = () =>
  (sids ??= JSON.parse(
    execFileSync(process.execPath, ["e2e/seed.ts", "200"], { encoding: "utf8" })
      .trim()
      .split("\n")
      .pop()!,
  ));

const N = 256;

const terrain = (z = (i: number) => (i % 2 ? 20 : 100)) =>
  Buffer.from(
    encode({
      w: N,
      h: N,
      fx: N,
      fy: N,
      k: 1,
      z: Uint16Array.from({ length: N * N }, (_, i) => z(i)),
    }),
  );

export const steps = (p: Page | BrowserContext) =>
  p.route("**/heights/**/*.bin", (r) =>
    r.fulfill({ body: terrain(), contentType: "application/octet-stream" }),
  );

export const plain = (p: Page | BrowserContext) =>
  p.route("**/heights/**/*.bin", (r) =>
    r.fulfill({ body: terrain(() => 20), contentType: "application/octet-stream" }),
  );

let logins = 0;
let guests = 0;
const guestAddress = () => `10.77.${Math.floor(++guests / 250)}.${(guests % 250) + 1}`;

export async function open(
  browser: Browser,
  user: "a" | "b" | null,
  state?: object,
  options?: BrowserContextOptions,
) {
  const ctx = await browser.newContext({
    baseURL: base,
    viewport: { width: 1366, height: 768 },
    extraHTTPHeaders: user ? undefined : { "x-forwarded-for": guestAddress() },
    ...options,
  });
  if (user) {
    const pool = seed()[user];
    await ctx.addCookies([{ name: "sid", value: pool[logins++ % pool.length], url: base }]);
  }
  await ctx.addInitScript((s) => {
    localStorage.setItem("sqp:tour", "done");
    if (s && !sessionStorage.getItem("sqp:seeded")) {
      localStorage.setItem("sqp:v1", JSON.stringify(s));
      sessionStorage.setItem("sqp:seeded", "1");
    }
  }, state ?? null);
  const page = await ctx.newPage();
  await page.goto("/");
  return page;
}

export const count = async (p: Page) =>
  Number(
    (await p.locator(".sidebar .tab", { hasText: "Объекты" }).textContent())!.match(/\d+/)![0],
  );

export async function place(p: Page, x: number, y: number) {
  const item = p
    .locator(".lib-h", { hasText: "Пехота" })
    .locator("xpath=following-sibling::div[1]")
    .locator(".obj")
    .first();
  if (!(await item.getAttribute("class"))!.includes("active")) await item.click();
  await p.mouse.click(x, y);
  await p.keyboard.press("Escape");
}

export const api = (p: Page, method: string, url: string, body?: object) =>
  p.evaluate<{ id: string } | null, readonly [string, string, object | undefined]>(
    ([m, u, b]) =>
      fetch(u as string, {
        method: m as string,
        headers: b ? { "content-type": "application/json" } : undefined,
        body: b ? JSON.stringify(b) : undefined,
      }).then((r) => (r.status === 204 ? null : r.json())),
    [method, url, body] as const,
  );

export const plan = () => ({
  v: 1,
  m: "albasrah",
  l: "AlBasrah_AAS_v1",
  u: 0,
  p: [],
  o: [{ id: "one", type: "map_genericinfantry", side: "blue", angle: 0, x: 900, y: 900 }],
  d: [],
});

export async function tactics(p: Page, tile = "Мои") {
  await p.click(".sidebar .tab:has-text('Тактики')");
  await p.locator(".tac-tile, .tac-guest").first().waitFor();
  const t = p.locator(".tac-tile", { hasText: tile });
  if (await t.count()) await t.click();
}

export async function online(p: Page, name: string, how: string) {
  await p.locator(".tac-list > li", { hasText: name }).locator(".tac-more > button").click();
  await p.locator(".tac-menu button", { hasText: how }).click();
}

export const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };

export async function finger(p: Page) {
  const cdp = await p.context().newCDPSession(p);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  return {
    async hold(x: number, y: number) {
      await send("touchStart", x, y);
      await p.waitForTimeout(700);
      await send("touchEnd");
    },
    async swipe(x: number, y: number, dx: number, dy: number) {
      await send("touchStart", x, y);
      for (let i = 1; i <= 12; i++) {
        await send("touchMove", x + (dx * i) / 12, y + (dy * i) / 12);
        await p.waitForTimeout(16);
      }
      await send("touchEnd");
    },
  };
}
