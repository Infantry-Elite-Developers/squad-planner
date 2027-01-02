import { expect, test, type Page } from "@playwright/test";
import { open } from "./util.ts";

const note = (id: string, text: string) => ({ id, text, at: Date.now(), read: false, ticket: 1 });
const stored = (p: Page) =>
  p.evaluate(() =>
    (JSON.parse(localStorage.getItem("sqp:notices") ?? "[]") as { id: string; read: boolean }[])
      .map((n) => `${n.id}${n.read ? "" : "*"}`)
      .join(),
  );

test("a notice that came in another tab shows up here and is not lost when this tab reads its own", async ({
  browser,
}) => {
  const a = await open(browser, "a");
  await a.evaluate(
    (n) => localStorage.setItem("sqp:notices", JSON.stringify([n])),
    note("one", "Обращение #1: В работе"),
  );
  await a.reload();
  const badge = a.locator(".acct-btn .badge");
  await expect(badge).toHaveText("1");
  const b = await a.context().newPage();
  await b.goto("/");
  await b.evaluate(
    (n) => {
      const list = JSON.parse(localStorage.getItem("sqp:notices")!);
      localStorage.setItem("sqp:notices", JSON.stringify([n, ...list]));
    },
    note("two", "Обращение #1: Готово"),
  );
  await expect(badge).toHaveText("2");
  await a.locator(".acct-btn").click();
  await a.getByText("Обращение #1: В работе").click();
  await expect.poll(() => stored(a)).toMatch(/one$/);
  expect(await stored(a)).toMatch(/^two/);
});
