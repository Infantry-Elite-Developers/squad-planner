import { readFileSync } from "node:fs";

type Axes = [number, number, number];
type Box = { dimensions: Axes; center: Axes; rotation: Axes };

function readNames(data: Buffer) {
  for (let i = 200; i < Math.min(data.length - 8, 750); i++) {
    const count = data.readInt32LE(i);
    let offset = data.readInt32LE(i + 4);
    if (count < 15 || count > 512 || offset < 450 || offset >= data.length) continue;
    const names: string[] = [];
    for (let k = 0; k < count && offset + 8 < data.length; k++) {
      const size = data.readInt32LE(offset);
      if (size < 2 || size > 600 || offset + size + 8 > data.length || data[offset + size + 3])
        break;
      names.push(data.toString("utf8", offset + 4, offset + size + 3));
      offset += size + 8;
    }
    if (names.length === count && names.includes("KBoxElem") && names.includes("BoxElems"))
      return { names, offset };
  }
}

function readBoxes(data: Buffer): Box[] {
  const table = readNames(data);
  if (!table) return [];
  const { names, offset } = table;
  const tag = (i: number) => names[data.readInt32LE(i)];
  const result: Box[] = [];
  for (let i = offset; i < data.length - 65; i++) {
    if (
      tag(i) !== "BoxElems" ||
      data.readInt32LE(i + 4) ||
      tag(i + 8) !== "ArrayProperty" ||
      tag(i + 20) !== "StructProperty" ||
      tag(i + 32) !== "KBoxElem"
    )
      continue;
    const count = data.readInt32LE(i + 61);
    if (count < 1 || count > 100) continue;
    const boxes: Box[] = [];
    let center: Axes = [0, 0, 0];
    let rotation: Axes = [0, 0, 0];
    let dimensions: Axes = [0, 0, 0];
    for (let p = i + 65; boxes.length < count && p < data.length - 28;) {
      const key = tag(p);
      if (!key || data.readInt32LE(p + 4)) break;
      if (key === "None") {
        if (!dimensions.every((n) => Number.isFinite(n) && n > 0)) break;
        boxes.push({ dimensions, center, rotation });
        center = [0, 0, 0];
        rotation = [0, 0, 0];
        dimensions = [0, 0, 0];
        p += 8;
        continue;
      }
      const type = tag(p + 8);
      const nesting = data.readInt32LE(p + 16);
      const sizeAt = p + 20 + 24 * nesting;
      if (nesting < 0 || nesting > 1 || sizeAt + 5 > data.length) break;
      const bytes = data.readInt32LE(sizeAt);
      const value = sizeAt + 5;
      if (bytes < 0 || value + bytes > data.length) break;
      if (bytes === 24 && type === "StructProperty") {
        const vector: Axes = [
          data.readDoubleLE(value),
          data.readDoubleLE(value + 8),
          data.readDoubleLE(value + 16),
        ];
        if (key === "Center") center = vector;
        if (key === "Rotation") rotation = vector;
      }
      const axis = ["X", "Y", "Z"].indexOf(key);
      if (axis >= 0 && bytes === 4 && type === "FloatProperty")
        dimensions[axis] = data.readFloatLE(value);
      p = value + bytes;
    }
    if (boxes.length === count) result.push(...boxes);
  }
  return result;
}

export function collisionDimensions(file: string) {
  const boxes = readBoxes(readFileSync(file));
  if (!boxes.length) return;
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const {
    dimensions: [x, y, z],
    center,
    rotation,
  } of boxes) {
    const [pitch, yaw, roll] = rotation.map((n) => (n * Math.PI) / 180);
    const [cp, cy, cr] = [pitch, yaw, roll].map(Math.cos);
    const [sp, sy, sr] = [pitch, yaw, roll].map(Math.sin);
    const basis = [
      [cp * cy, sr * sp * cy - cr * sy, -(cr * sp * cy + sr * sy)],
      [cp * sy, sr * sp * sy + cr * cy, cy * sr - cr * sp * sy],
      [sp, -sr * cp, cr * cp],
    ];
    for (const [axis, [a, b, c]] of basis.entries()) {
      const half = (Math.abs(a * x) + Math.abs(b * y) + Math.abs(c * z)) / 2;
      low[axis] = Math.min(low[axis], center[axis] - half);
      high[axis] = Math.max(high[axis], center[axis] + half);
    }
  }
  const [length, width, height] = high.map(
    (value, i) => Math.round((value - low[i]) * 100) / 10000,
  );
  if (!(length >= width && width >= 0.4 && width <= 5 && height >= 0.25 && length <= 16)) return;
  return { length, width, height };
}
