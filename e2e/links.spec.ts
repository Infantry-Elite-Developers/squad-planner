import { expect, test } from "@playwright/test";
import { api, count, open, place, plan, uniq } from "./util.ts";

const hash = () => location.hash;

test("a login that failed keeps the invite the guest came with", async ({ browser }) => {
  const p = await open(browser, null);
  const link = "#invite=" + "a".repeat(24);
  await p.evaluate((h) => sessionStorage.setItem("sqp:next", h), link);
  await p.goto("/?login=failed");
  await p.locator(".dialog").getByRole("button", { name: "Закрыть" }).click();
  await expect(p.locator(".invite")).toContainText("редактировать тактику");
  expect(await p.evaluate(hash)).toBe(link);
});

test("a shared plan that did not load can be tried again, also in an open tab", async ({
  browser,
}) => {
  const a = await open(browser, "a");
  const { id } = (await api(a, "POST", "/api/share", { plan: plan() }))!;
  const p = await open(browser, null);
  let broken = true;
  await p.route("**/api/share/*", (r) =>
    broken ? r.fulfill({ status: 500, json: {} }) : r.continue(),
  );
  await p.evaluate((h) => (location.hash = h), `#s=${id}`);
  const down = p.locator(".dialog", { hasText: "План по ссылке не загрузился" });
  await expect(down).toBeVisible();
  expect(await p.evaluate(hash)).toBe(`#s=${id}`);
  await p.reload();
  await expect(down).toBeVisible();
  broken = false;
  await down.getByRole("button", { name: "Повторить" }).click();
  await expect(p.locator(".toast .toast-body")).toHaveText("План загружен из ссылки");
  await expect(down).toHaveCount(0);
  await expect.poll(() => count(p)).toBe(1);
  expect(await p.evaluate(hash)).toBe("");
  broken = true;
  await p.evaluate((h) => (location.hash = h), `#s=${id}`);
  await down.getByRole("button", { name: "Отмена" }).click();
  await expect(down).toHaveCount(0);
  expect(await p.evaluate(hash)).toBe("");
  expect(await count(p)).toBe(1);
});

test("a link opened over your own plan in an open tab still asks first", async ({ browser }) => {
  const p = await open(browser, "b");
  await place(p, 520, 420);
  await place(p, 600, 480);
  const { id } = (await api(p, "POST", "/api/share", { plan: plan() }))!;
  await p.evaluate((h) => (location.hash = h), `#s=${id}`);
  const ask = p.locator(".dialog", { hasText: "Открыть план из ссылки?" });
  await ask.getByRole("button", { name: "Отмена" }).click();
  expect(await count(p)).toBe(2);
});

test("a cut link is called damaged and offers no retry", async ({ browser }) => {
  const p = await open(browser, null);
  await p.evaluate(() => (location.hash = "#s=abc"));
  await expect(p.locator(".toast .toast-body")).toHaveText(/Ссылка (повреждена|устарела)/);
  await expect(p.locator(".dialog")).toHaveCount(0);
  expect(await p.evaluate(hash)).toBe("");
});

test("an invite that did not load has a retry button", async ({ browser }) => {
  const name = uniq("E2E retry");
  const a = await open(browser, "a");
  const made = (await api(a, "POST", "/api/tactics", { name, plan: plan() }))!;
  const { token } = (await api(a, "POST", `/api/tactics/${made.id}/link`)) as unknown as {
    token: string;
  };
  const b = await open(browser, "b");
  let broken = true;
  await b.route("**/api/links/*", (r) =>
    broken ? r.fulfill({ status: 500, json: {} }) : r.continue(),
  );
  await b.evaluate((t) => (location.hash = "#invite=" + t), token);
  const card = b.locator(".invite");
  await expect(card).toContainText("Не удалось загрузить приглашение");
  broken = false;
  await card.getByRole("button", { name: "Повторить" }).click();
  await expect(card).toContainText(name);
  expect(await b.evaluate(hash)).toBe("");
});

test("an organization link opens in a loaded tab, retries after a failure and stays closed", async ({
  browser,
}) => {
  const p = await open(browser, "a");
  let status = 500;
  await p.route("**/api/organizations/links/*", (r) =>
    r.fulfill({ status, json: status === 200 ? { name: "E2E org" } : {} }),
  );
  const link = "#organization=" + "0".repeat(8) + "-0000-4000-8000-" + "0".repeat(12);
  await p.evaluate((h) => (location.hash = h), link);
  const card = p.locator(".org-dialog .org-invite");
  await expect(card).toContainText("Не удалось загрузить приглашение");
  await expect(card).not.toContainText("Ссылка устарела");
  status = 200;
  await card.getByRole("button", { name: "Повторить" }).click();
  await expect(card).toContainText("E2E org");
  await p.keyboard.press("Escape");
  await expect(p.locator(".org-dialog")).toHaveCount(0);
  expect(await p.evaluate(hash)).toBe("");
  status = 404;
  await p.evaluate((h) => (location.hash = h), link);
  await expect(card).toContainText("Ссылка устарела");
});
