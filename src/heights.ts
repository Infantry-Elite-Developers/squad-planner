import { useEffect, useState } from "react";

export const HEIGHTS = "v2";

export type Heights = {
  w: number;
  h: number;
  fx: number;
  fy: number;
  k: number;
  z: Uint16Array;
};

const loaded = new Map<string, Promise<Heights | null>>();

const gunzip = async (buf: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(
    await new Response(
      new Response(buf).body!.pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer(),
  );

const HEAD = 16;

export function encode({ w, h, fx, fy, k, z }: Heights) {
  const n = w * h;
  const buf = new Uint8Array(HEAD + 2 * n);
  const v = new DataView(buf.buffer);
  v.setUint16(0, w, true);
  v.setUint16(2, h, true);
  v.setFloat32(4, fx, true);
  v.setFloat32(8, fy, true);
  v.setFloat32(12, k, true);
  const at = (x: number, y: number) => (x < 0 || y < 0 ? 0 : z[y * w + x]);
  for (let i = 0; i < n; i++) {
    const x = i % w;
    const y = (i - x) / w;
    const d = ((at(x, y) - at(x, y - 1) - at(x - 1, y) + at(x - 1, y - 1)) << 16) >> 16;
    const u = (d << 1) ^ (d >> 31);
    buf[HEAD + i] = u;
    buf[HEAD + n + i] = u >> 8;
  }
  return buf;
}

export function decode(buf: Uint8Array, format = 2): Heights | null {
  if (buf.length < HEAD) return null;
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const w = v.getUint16(0, true);
  const h = v.getUint16(2, true);
  const n = w * h;
  if (!n || buf.length !== HEAD + 2 * n) return null;
  const lo = buf.subarray(HEAD, HEAD + n);
  const hi = buf.subarray(HEAD + n);
  const z = new Uint16Array(n);
  for (let i = 0, row = 0; i < n; i++) {
    const u = lo[i] | (hi[i] << 8);
    if (i % w === 0) row = 0;
    row += (u >> 1) ^ -(u & 1);
    z[i] = (i < w ? 0 : z[i - w]) + (format === 1 ? u : row);
  }
  return {
    w,
    h,
    fx: v.getFloat32(4, true),
    fy: v.getFloat32(8, true),
    k: v.getFloat32(12, true),
    z,
  };
}

async function load(id: string) {
  for (const [url, format] of [
    [`/heights/${HEIGHTS}/${id}.bin`, 2],
    [`/heights/${id}.bin`, 1],
  ] as const) {
    const res = await fetch(url);
    if (res.status === 429 || res.status >= 500) throw new Error(String(res.status));
    if (!res.ok) continue;
    let buf = new Uint8Array(await res.arrayBuffer());
    if (buf[0] === 0x1f && buf[1] === 0x8b) buf = await gunzip(buf);
    const data = decode(buf, format);
    if (data) return data;
  }
  return null;
}

const AGAIN = 5000;

const getHeights = (id: string) => {
  let job = loaded.get(id);
  if (!job) {
    job = load(id);
    loaded.set(id, job);
    job.catch(() => loaded.delete(id));
  }
  return job;
};

export const warmHeights = (id: string) => getHeights(id).catch(() => null);

export function useHeights(id: string, on: boolean) {
  const [got, setGot] = useState<{ id: string; h: Heights | null } | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const get = () =>
      void getHeights(id).then(
        (h) => {
          if (live) setGot({ id, h });
        },
        () => {
          if (live) timer = setTimeout(get, AGAIN);
        },
      );
    get();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id, on]);
  return got?.id === id ? got.h : undefined;
}

export function heightAt(
  m: Heights | null | undefined,
  x: number,
  y: number,
  W: number,
  H: number,
) {
  if (!m) return 0;
  const q = Math.min(Math.max((x / W) * m.fx, 0), m.w - 1);
  const r = Math.min(Math.max((y / H) * m.fy, 0), m.h - 1);
  const x0 = Math.floor(q);
  const y0 = Math.floor(r);
  const x1 = Math.min(x0 + 1, m.w - 1);
  const y1 = Math.min(y0 + 1, m.h - 1);
  const a = q - x0;
  const b = r - y0;
  const at = (i: number, j: number) => m.z[j * m.w + i];
  const top = at(x0, y0) * (1 - a) + at(x1, y0) * a;
  const bot = at(x0, y1) * (1 - a) + at(x1, y1) * a;
  return (top * (1 - b) + bot * b) * m.k;
}
