import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const size = 512;
const width = 4032;
const rgb = await sharp(
  fileURLToPath(new URL("../public/maps/pacificprovinggrounds.webp", import.meta.url)),
)
  .resize(size, size)
  .removeAlpha()
  .raw()
  .toBuffer();
const mask = Buffer.alloc(20 + size * size * 2);
mask.writeFloatLE(width / (size - 1), 8);
mask.writeUInt16LE(size, 12);
mask.writeUInt16LE(size, 14);
for (let index = 0; index < size * size; index++) {
  const [red, green, blue] = rgb.subarray(index * 3, index * 3 + 3);
  const water = green - red > 12 && blue - red > 10 && green >= blue - 5 && blue >= green - 22;
  mask.writeInt16LE(water ? 500 : 0, 20 + index * 2);
}
await writeFile(
  new URL("../public/navigation/pacificprovinggrounds-water.bin", import.meta.url),
  mask,
);
