import { expect, test } from "@playwright/test";
import { open } from "./util.ts";

test("a day that has just begun does not pull the average down", async ({ browser }) => {
  const p = await open(browser, "b");
  await p.route("**/api/me", async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, json: { ...(await res.json()), staff: true } });
  });
  await p.route("**/api/stats**", (r) => {
    const n = Number(new URL(r.request().url()).searchParams.get("days"));
    const days = Array.from({ length: 2 * n }, (_, i) => ({
      day: new Date(Date.now() + 3 * 3600_000 - (2 * n - 1 - i) * 864e5).toISOString().slice(0, 10),
      guests: 0,
      users: 0,
      clan: i === 2 * n - 1 ? 0 : 70,
      hits: 70,
    }));
    return r.fulfill({
      json: {
        since: days[0].day,
        days,
        people: { now: 9, before: 9, fresh: 0 },
        tactics: { total: 1, clan: 1, private: 0, public: 0, fresh: 0 },
        users: [],
      },
    });
  });
  await p.reload();
  await p.locator(".acct-btn").click();
  await p.locator(".acct-pop button", { hasText: "Статистика" }).click();
  const tile = p.locator(".stats-tile", { hasText: "Посетителей в день" });
  await expect(tile.locator(".stats-tile-value")).toHaveText("70");
  await expect(tile.locator(".stats-tile-note")).toHaveText("как в прошлые 30 дней");
});
