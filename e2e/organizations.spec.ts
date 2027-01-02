import { expect, test } from "@playwright/test";
import { api, open, plan, tactics, uniq } from "./util.ts";

test("a player can submit an organization application in the account menu", async ({ browser }) => {
  const page = await open(browser, "a");
  await page.locator(".acct-btn").click();
  await page.getByRole("button", { name: "Мои организации" }).click();
  const dialog = page.getByRole("dialog", { name: "Мои организации" });
  await expect(dialog).toBeVisible();
  expect((await dialog.boundingBox())?.width).toBeGreaterThan(600);
  await dialog.getByRole("button", { name: "Создать организацию" }).click();
  await dialog.getByRole("textbox", { name: "Название организации" }).fill(uniq("Test org"));
  await dialog.getByRole("textbox", { name: "Об организации" }).fill("A community organization");
  await dialog.getByRole("button", { name: "Отправить заявку" }).click();
  await expect(dialog.getByText("На рассмотрении")).toBeVisible();
  await expect(dialog.getByText("Заявка отправлена")).toBeVisible();
  await page.context().close();
});

test("an organization owner can delete a tactic left by a member", async ({ browser }) => {
  const name = uniq("E2E left");
  const author = await open(browser, "b");
  await api(author, "POST", "/api/tactics", { name, plan: plan(), vis: "public" });
  const menu = async (owner: string) => {
    const page = await open(browser, "a");
    await page.route("**/api/organizations", (r) =>
      r.fulfill({
        json: {
          organizations: [{ id: "org", name: "Org", owner }],
          application: null,
          invitations: [],
        },
      }),
    );
    await page.route("**/api/tactics?*", async (r) => {
      const list = await (await r.fetch()).json();
      await r.fulfill({ json: list.map((t: object) => ({ ...t, organization: "org" })) });
    });
    await page.reload();
    await tactics(page, "Публичные");
    await page.locator(".tac-list > li", { hasText: name }).locator(".tac-more > button").click();
    return page.locator(".tac-menu button", { hasText: "Удалить" });
  };
  await expect(await menu("1")).toBeVisible();
  await expect(await menu("7")).toHaveCount(0);
});
