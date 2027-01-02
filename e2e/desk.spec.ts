import { expect, test, type Browser } from "@playwright/test";
import { open } from "./util.ts";

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function desk(browser: Browser, slow: { status?: number; done?: number } = {}) {
  const p = await open(browser, "b");
  const rows = [1, 2].map((id) => ({
    id,
    level: "mid",
    status: "open",
    at: Date.now(),
    author: `Author ${id}`,
    body: `Ticket text ${id}`,
  }));
  const sent: { id: number; action: string; reply?: string }[] = [];
  await p.route("**/api/me", async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, json: { ...(await res.json()), staff: true } });
  });
  await p.route(/\/api\/reports(\/|\?|$)/, async (r) => {
    const url = new URL(r.request().url());
    const id = Number(/reports\/(\d+)/.exec(url.pathname)?.[1]);
    const row = rows.find((t) => t.id === id);
    if (r.request().method() === "POST" && row) {
      const body = r.request().postDataJSON();
      sent.push({ id, ...body });
      await wait(slow.status ?? 0);
      row.status = body.action;
      return r.fulfill({ json: { ok: true, status: body.action } });
    }
    if (row) return r.fulfill({ json: { ...row, reply: null, fields: [], log: [] } });
    const want = url.searchParams.get("status") ?? "all";
    if (want === "done") await wait(slow.done ?? 0);
    return r.fulfill({ json: rows.filter((t) => want === "all" || t.status === want) });
  });
  await p.reload();
  await p.locator(".acct-btn").click();
  await p.locator(".acct-pop button", { hasText: "Тикеты" }).click();
  const box = p.locator(".tadmin");
  const pick = (id: number) =>
    box.locator(".tadmin-list li button", { hasText: `Ticket text ${id}` }).click();
  const one = box.locator(".tadmin-one");
  await expect(box.locator(".tadmin-list li")).toHaveCount(2);
  return { p, box, pick, one, sent };
}

test("an answer written for one ticket never goes to the author of another", async ({
  browser,
}) => {
  const { p, pick, one, sent } = await desk(browser);
  await pick(2);
  await expect(one).toContainText("Ticket text 2");
  await one.getByRole("button", { name: "Готово", exact: true }).click();
  await one.locator("textarea").fill("Fixed the routes");
  await p.mouse.click(5, 400);
  await expect(one.locator("textarea")).toHaveValue("Fixed the routes");
  await pick(1);
  await expect(one).toContainText("Ticket text 1");
  await expect(one.locator("textarea")).toHaveCount(0);
  await pick(2);
  await expect(one.locator("textarea")).toHaveValue("Fixed the routes");
  await one.getByRole("button", { name: "Закрыть как готово" }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ id: 2, action: "done", reply: "Fixed the routes" });
});

test("a late reply about one ticket does not replace the one opened after it", async ({
  browser,
}) => {
  const { p, pick, one, sent } = await desk(browser, { status: 1500 });
  await pick(1);
  await one.getByRole("button", { name: "В работу" }).click();
  await expect.poll(() => sent.length).toBe(1);
  await pick(2);
  await expect(one).toContainText("Ticket text 2");
  await p.waitForTimeout(2500);
  await expect(one).toContainText("Ticket text 2");
});

test("a late list of another filter does not replace the current one", async ({ browser }) => {
  const { p, box } = await desk(browser, { done: 1500 });
  const filter = (name: string) =>
    box.locator(".tadmin-filters").getByRole("button", { name, exact: true }).click();
  await filter("Готово");
  await p.waitForTimeout(200);
  await filter("Открытые");
  await p.waitForTimeout(2500);
  await expect(box.locator(".tadmin-list li")).toHaveCount(2);
});
