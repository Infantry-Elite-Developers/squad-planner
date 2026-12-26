import { expect, test } from "@playwright/test";
import { open, uniq } from "./util.ts";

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
