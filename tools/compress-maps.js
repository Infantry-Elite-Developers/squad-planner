import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const dir = process.argv[2] ?? "public/maps";
const files = (await readdir(dir)).filter((file) => file.toLowerCase().endsWith(".webp"));
let before = 0;
let after = 0;
let generated = 0;

for (const file of files) {
  const input = path.join(dir, file);
  const output = input.replace(/\.webp$/i, ".avif");
  const originalSize = (await stat(input)).size;
  before += originalSize;
  const current = await stat(output).catch(() => undefined);
  if (current && current.mtimeMs >= (await stat(input)).mtimeMs) {
    after += current.size;
    console.log(`${file}: AVIF is up to date`);
    continue;
  }
  await sharp(input, { limitInputPixels: false }).avif({ quality: 55, effort: 3 }).toFile(output);
  const compressedSize = (await stat(output)).size;
  after += compressedSize;
  generated += 1;
  console.log(
    `${file}: ${(originalSize / 2 ** 20).toFixed(1)} → ${(compressedSize / 2 ** 20).toFixed(1)} MiB AVIF`,
  );
}

console.log(
  `Total: ${(before / 2 ** 20).toFixed(1)} MiB WebP → ${(after / 2 ** 20).toFixed(1)} MiB AVIF, generated ${generated}/${files.length} AVIF files`,
);
