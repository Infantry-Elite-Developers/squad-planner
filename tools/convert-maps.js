import { readdir, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const [inDir, outDir = "public/maps"] = process.argv.slice(2);
if (!inDir) {
  console.log("Usage: node tools/convert-maps.js <input> [output]");
  process.exit(1);
}
await mkdir(outDir, { recursive: true });
function cleanName(file) {
  return path
    .parse(file)
    .name.replace(/^T_/i, "")
    .replace(/_(v1|Minimap).*$/i, "")
    .toLowerCase();
}
const files = (await readdir(inDir)).filter((f) => f.toLowerCase().endsWith(".png"));
let before = 0,
  after = 0;
console.time("t");
for (const file of files) {
  const inp = path.join(inDir, file);
  const out = path.join(outDir, `${cleanName(file)}.webp`);
  try {
    await sharp(inp, { limitInputPixels: false })
      .webp({ quality: 80, effort: 5, smartSubsample: true })
      .toFile(out);
    const a = (await stat(inp)).size;
    const b = (await stat(out)).size;
    before += a;
    after += b;
    console.log(
      `${file} to ${path.basename(out)} ${(a / 2 ** 20).toFixed(1)} to ${(b / 2 ** 20).toFixed(1)} MB`,
    );
  } catch (err) {
    console.error(`Error in file ${file}: ${err.message}`);
  }
}
console.log(`Before ${(before / 2 ** 30).toFixed(2)} GB After ${(after / 2 ** 20).toFixed(0)} MB`);
console.timeEnd("t");
