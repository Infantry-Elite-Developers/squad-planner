import { expect, test } from "@playwright/test";
import { open } from "./util.ts";

test("a long report of your own opens in full", async ({ browser }) => {
  const p = await open(browser, null);
  const body = `${"Точка пропала после обновления. ".repeat(12)}Вот так.`;
  await p.route("**/api/reports/check", (r) =>
    r.fulfill({ json: [{ id: 5, status: "open", reply: null, at: 1, changed: null, body }] }),
  );
  await p.click(".dock-bar button[aria-label='Управление (?)']");
  await p.click(".keys-help button:has-text('Мои обращения')");
  const item = p.locator(".ticket-list li");
  await expect(item).toContainText("…");
  await expect(item).not.toContainText("Вот так.");
  await item.getByRole("button", { name: "Показать полностью" }).click();
  await expect(item).toContainText(body);
  await item.getByRole("button", { name: "Свернуть" }).click();
  await expect(item).not.toContainText("Вот так.");
});
