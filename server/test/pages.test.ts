import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fillMaps } from "../../tools/about.ts";
import { TEAM } from "../../shared/credits.ts";
import type { MapData } from "../../src/data/types.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const pages = { "/": "index.html", "/about/": "about/index.html", "/en/": "en/index.html" };

test("each public page has its own address, title and description and is in the sitemap", () => {
  const seen = new Set<string>();
  for (const [path, file] of Object.entries(pages)) {
    const html = read(file);
    const title = html.match(/<title>([^<]+)/)![1];
    const text = html.match(/name="description"\s+content="([^"]+)/)![1];
    assert.ok(!seen.has(title) && !seen.has(text), file);
    seen.add(title).add(text);
    assert.ok(html.includes(`<link rel="canonical" href="https://elitehub.ru${path}" />`), file);
    assert.ok(read("public/sitemap.xml").includes(`<loc>https://elitehub.ru${path}</loc>`), file);
  }
});

test("the authors on the pages and in the markup are the ones from the credits", () => {
  for (const file of Object.values(pages)) {
    const html = read(file);
    const data = JSON.parse(html.match(/ld\+json">([\s\S]+?)<\/script>/)![1]);
    assert.deepEqual(
      data.author.map((a: { name: string; url: string }) => [a.name, a.url]),
      TEAM.map((p) => [p.name, p.github]),
    );
    if (file !== "index.html") for (const p of TEAM) assert.ok(html.includes(`>${p.name}</a>`));
  }
});

test("the maps table lists every map and layer from the game data", () => {
  const data = JSON.parse(read("src/data/layers.json")) as Record<string, MapData>;
  const total = Object.values(data).reduce((n, m) => n + m.layers.length, 0);
  const maps = read("src/map/maps.ts").match(/image: "/g)!.length;
  for (const file of ["about/index.html", "en/index.html"]) {
    const html = fillMaps(read(file));
    assert.equal(html.match(/<th scope="row">/g)!.length, maps);
    const cells = [...html.matchAll(/<td>(\d+)<\/td>/g)].reduce((n, m) => n + Number(m[1]), 0);
    assert.equal(cells, total);
    assert.ok(html.includes(` ${total} `) && !html.includes("{{"));
  }
});
