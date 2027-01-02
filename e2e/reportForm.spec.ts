import { expect, test, type Page } from "@playwright/test";
import { open } from "./util.ts";

const form = async (p: Page) => {
  await p.click(".dock-bar button[aria-label='Управление (?)']");
  await p.click(".keys-help button:has-text('Сообщить о проблеме')");
  return p.locator(".dialog.report");
};

test("the text of a report survives a tap outside the window", async ({ browser }) => {
  const p = await open(browser, null, undefined, {
    viewport: { width: 1366, height: 768 },
  });
  let box = await form(p);
  await box.locator("textarea").fill("Точки пропали на Gorodok");
  await p.mouse.click(20, 400);
  await expect(box).toHaveCount(0);
  const again = p.locator(".keys-help button:has-text('Сообщить о проблеме')");
  if (await again.isVisible()) await again.click();
  else box = await form(p);
  await expect(box.locator("textarea")).toHaveValue("Точки пропали на Gorodok");
  await box.getByRole("button", { name: "Отмена" }).click();
  box = await form(p);
  await expect(box.locator("textarea")).toHaveValue("");
});

test("a report is not sent without its plan in silence", async ({ browser }) => {
  const p = await open(browser, "a");
  let share = 403;
  const sent: { share?: string }[] = [];
  await p.route("**/api/share", (r) =>
    share === 403
      ? r.fulfill({ status: 403, json: { error: "too many links" } })
      : r.fulfill({ status: 201, json: { id: "abcdefghij" } }),
  );
  await p.route("**/api/report", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({ status: 201, json: { id: 77, key: "k" } });
  });
  let box = await form(p);
  await box.locator("textarea").fill("План не открывается");
  await box.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(box.getByRole("alert")).toContainText("План не приложился");
  expect(sent).toEqual([]);
  await box.getByRole("button", { name: "Отправить без плана" }).click();
  await expect(p.getByText("Обращение #77 принято")).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0].share).toBeUndefined();

  box = await form(p);
  await box.locator("textarea").fill("Ещё раз");
  await box.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(box.getByRole("alert")).toBeVisible();
  share = 201;
  await box.getByRole("button", { name: "Повторить" }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1].share).toBe("abcdefghij");
});

test("an organization request is not lost by a tap outside the window", async ({ browser }) => {
  const p = await open(browser, "b");
  await p.locator(".acct-btn").click();
  await p.locator(".acct-pop button", { hasText: "Мои организации" }).click();
  await p
    .getByRole("button", { name: /Создать организацию|Подать заявку/ })
    .first()
    .click();
  const name = p.getByRole("textbox", { name: "Название организации" });
  await name.fill("Red Team");
  await p.mouse.click(10, 400);
  await expect(name).toHaveValue("Red Team");
  await name.fill("");
  await p.mouse.click(10, 400);
  await expect(name).toHaveCount(0);
});
