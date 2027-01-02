import { expect, test, type Browser } from "@playwright/test";
import { open } from "./util.ts";

const kick = {
  title: "Kick live",
  watchUrl: "https://kick.com/clan",
  embedUrl: "http://localhost:5180/player/kick?autoplay=true&muted=true",
  started: "2027-01-01T10:00:00Z",
};
const twitch = {
  title: "Twitch live",
  watchUrl: "https://www.twitch.tv/clan",
  embedUrl:
    "http://localhost:5180/player/twitch?channel=clan&parent=localhost&autoplay=true&muted=true",
  started: "2027-01-01T10:01:00Z",
};
const both = { live: true, title: "Live", channel: "kick", started: kick.started, kick, twitch };
const second = { live: true, title: "Live", channel: "twitch", started: twitch.started, twitch };

async function watch(browser: Browser, first: object) {
  const p = await open(browser, null);
  const say: { now: object | null } = { now: first };
  let asked = 0;
  await p.route("**/player/*", (r) =>
    r.fulfill({ contentType: "text/html", body: "<p>player</p>" }),
  );
  await p.route("**/api/stream", (r) => {
    asked++;
    return say.now ? r.fulfill({ json: say.now }) : r.abort();
  });
  await p.addInitScript(() => {
    const real = window.fetch;
    window.fetch = (input, init) =>
      String(input).endsWith("/favicon.ico") ? Promise.resolve(new Response()) : real(input, init);
  });
  await p.clock.install();
  await p.reload();
  const poll = async () => {
    const n = asked;
    await p.clock.runFor(60_000);
    await expect.poll(() => asked).toBeGreaterThan(n);
    await p.clock.runFor(200);
  };
  const box = p.locator(".stream-box");
  await expect(box).toBeVisible();
  return { p, box, say, poll };
}

test("one failed check does not take the stream away, three in a row do", async ({ browser }) => {
  const { box, say, poll } = await watch(browser, both);
  await expect(box.locator("iframe")).toBeVisible();
  say.now = null;
  await poll();
  await poll();
  await expect(box.locator("iframe")).toBeVisible();
  await poll();
  await expect(box).toHaveCount(0);
});

test("a closed stream stays closed when one of the platforms drops out", async ({ browser }) => {
  const { p, box, say, poll } = await watch(browser, both);
  await box.getByRole("button", { name: "Закрыть" }).click();
  await expect(box).toHaveCount(0);
  say.now = second;
  await poll();
  await expect(p.locator(".stream-back")).toBeVisible();
  await expect(box).toHaveCount(0);
  say.now = both;
  await poll();
  await expect(box).toHaveCount(0);
});

test("the sound button turns the sound of a Twitch stream on", async ({ browser }) => {
  const { box } = await watch(browser, second);
  const frame = box.locator("iframe");
  await expect(frame).toHaveAttribute("src", /muted=true/);
  await box.getByRole("button", { name: "Включить звук" }).click();
  await expect(frame).toHaveAttribute("src", /muted=false/);
  await expect(box.getByRole("slider")).toHaveCount(0);
  await box.getByRole("button", { name: "Выключить звук" }).click();
  await expect(frame).toHaveAttribute("src", /muted=true/);
});
