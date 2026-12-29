import { readFileSync } from "node:fs";
import type { MapData } from "../src/data/types.ts";

const MODES = ["AAS", "RAAS", "Invasion", "TC", "Destruction"] as const;
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

export function fillMaps(html: string) {
  if (!html.includes("{{table}}")) return html;
  const ru = html.includes('<html lang="ru"');
  const layers = JSON.parse(read("../src/data/layers.json")) as Record<string, MapData>;
  const maps = [
    ...read("../src/map/maps.ts").matchAll(
      /id: "([^"]+)",\s+name: "([^"]+)",\s+image: "[^"]+",\s+width: (\d+),\s+height: (\d+)/g,
    ),
  ];
  const km = (m: string) => {
    const n = (Number(m) / 1000).toFixed(1);
    return ru ? n.replace(".", ",") : n;
  };
  const rows = maps.map(([, id, name, w, h]) => {
    const list = layers[id]?.layers ?? [];
    const cells = MODES.map((m) => `<td>${list.filter((l) => l.mode === m).length || ""}</td>`);
    return `<tr><th scope="row">${name}</th><td>${km(w)} × ${km(h)}</td>${cells.join("")}</tr>`;
  });
  const head = [ru ? "Карта" : "Map", ru ? "Размер, км" : "Size, km", ...MODES]
    .map((h) => `<th scope="col">${h}</th>`)
    .join("");
  const total = maps.reduce((n, [, id]) => n + (layers[id]?.layers.length ?? 0), 0);
  return html
    .replace("{{maps}}", String(maps.length))
    .replace("{{layers}}", String(total))
    .replace(
      "{{table}}",
      `<div class="scroll" tabindex="0"><table><thead><tr>${head}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`,
    );
}
