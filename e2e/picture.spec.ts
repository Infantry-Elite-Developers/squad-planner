import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { open, PHONE, place } from "./util.ts";

const SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15";

const save = async (p: Page) => {
  await p.locator(".more-btn").click();
  await p.locator(".acct-item", { hasText: "Сохранить картинкой" }).click();
};

const picture = async (p: Page) => {
  const file = p.waitForEvent("download");
  await save(p);
  const bytes = readFileSync(await (await file).path());
  await expect(p.locator(".toast")).toContainText("Картинка сохранена");
  return bytes.toString("base64");
};

const differ = (p: Page, a: string, b: string) =>
  p.evaluate(
    async ([a, b]) => {
      const px = async (s: string) => {
        const img = new Image();
        img.src = "data:image/jpeg;base64," + s;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const x = c.getContext("2d")!;
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, c.width, c.height).data;
      };
      const [m, n] = [await px(a), await px(b)];
      let k = 0;
      for (let i = 0; i < m.length; i += 4) if (Math.abs(m[i] - n[i]) > 40) k++;
      return k;
    },
    [a, b],
  );

const bare = async (p: Page) => {
  await p.route(/\/(markers|tiles|maps|factions)\//, (r) =>
    r.fulfill({ contentType: "text/html", body: "<p>" }),
  );
  await p.reload();
};

const route = async (p: Page) => {
  await p.click(".tool[aria-label='Маршрут']:visible");
  await p.mouse.click(520, 420);
  await p.mouse.click(760, 420);
  await p.keyboard.press("Enter");
  await p.keyboard.press("Escape");
};

test("an open route card and its edit points stay out of the picture", async ({ browser }) => {
  const p = await open(browser, null, undefined, { reducedMotion: "reduce" });
  await route(p);
  const clean = await picture(p);
  await p.mouse.click(545, 420);
  await expect(p.locator(".leaflet-popup")).toBeVisible();
  const dirty = await picture(p);
  expect(await differ(p, clean, dirty)).toBeLessThan(20000);
});

test("safari gets the picture drawn directly, without the library that leaves it black", async ({
  browser,
}) => {
  const p = await open(browser, null, undefined, { userAgent: SAFARI });
  await p.evaluate(() => {
    const w = window as unknown as { pages: number };
    w.pages = 0;
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
    Object.defineProperty(HTMLImageElement.prototype, "src", {
      ...src,
      set(v: string) {
        if (/^data:image\/svg.*foreignObject/.test(v)) w.pages++;
        src.set!.call(this, v);
      },
    });
  });
  await place(p, 520, 420);
  await picture(p);
  expect(await p.evaluate(() => (window as unknown as { pages: number }).pages)).toBe(0);
});

test("the weapon and the number of a gun are drawn over its pin", async ({ browser }) => {
  const p = await open(browser, null, undefined, { userAgent: SAFARI });
  await p.route("**/markers/**", (r) =>
    r.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22"><rect width="22" height="22"/></svg>',
    }),
  );
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await p.mouse.click(640, 420);
  await expect(p.locator(".calc-gun")).toHaveCount(1);
  await p.evaluate(() => {
    const w = window as unknown as { order: string[] };
    w.order = [];
    const proto = CanvasRenderingContext2D.prototype;
    const draw = proto.drawImage as (...a: unknown[]) => void;
    proto.drawImage = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
      const img = a[0];
      if (img instanceof HTMLImageElement) {
        if (img.src.includes("cg-pin")) w.order.push("pin");
        if (img.classList.contains("cg-pic")) w.order.push("weapon");
      }
      draw.apply(this, a);
    } as typeof proto.drawImage;
    const fill = proto.fillText;
    proto.fillText = function (...a) {
      if (a[0] === "1" && w.order.length === 2) w.order.push("number");
      fill.apply(this, a);
    };
  });
  await picture(p);
  expect(await p.evaluate(() => (window as unknown as { order: string[] }).order)).toEqual([
    "pin",
    "weapon",
    "number",
  ]);
});

test("a gun keeps its colour in the picture, even when an icon did not load", async ({
  browser,
}) => {
  const p = await open(browser, null);
  await bare(p);
  await p.locator(".mode-sw button", { hasText: "Миномёт" }).click();
  await p.mouse.click(640, 420);
  const pin = p.locator(".calc-gun .cg-pin path");
  const ink = await pin.evaluate((e) => getComputedStyle(e).stroke);
  await p.evaluate(() => {
    const w = window as unknown as { page: string };
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
    Object.defineProperty(HTMLImageElement.prototype, "src", {
      ...src,
      set(v: string) {
        if (/^data:image\/svg.*foreignObject/.test(v)) w.page = v;
        src.set!.call(this, v);
      },
    });
  });
  await picture(p);
  const drawn = await p.evaluate(() => {
    const text = decodeURIComponent(
      (window as unknown as { page: string }).page.split(",").slice(1).join(","),
    );
    const path = new DOMParser().parseFromString(text, "text/xml").querySelector(".cg-pin path");
    return (path as SVGElement).style.stroke;
  });
  expect(drawn).toBe(ink);
  expect(await pin.getAttribute("style")).toBeNull();
});

test("on a phone a cancelled share does not claim the picture is saved", async ({ browser }) => {
  const p = await open(browser, null, undefined, PHONE);
  await p.evaluate(() => {
    navigator.canShare = () => true;
    navigator.share = () => {
      (window as unknown as { asked: boolean }).asked = true;
      return Promise.reject(new DOMException("", "AbortError"));
    };
  });
  await save(p);
  await p.waitForFunction(() => (window as unknown as { asked?: boolean }).asked);
  await p.waitForTimeout(500);
  await expect(p.locator(".toast", { hasText: "Картинка" })).toHaveCount(0);
});
