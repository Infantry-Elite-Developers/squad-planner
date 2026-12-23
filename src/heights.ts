import { useEffect, useState } from "react";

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

export function decode(buf: Uint8Array): Heights | null {
  if (buf.length < 16) return null;
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const w = v.getUint16(0, true);
  const h = v.getUint16(2, true);
  const n = w * h;
  if (!n || buf.length !== 16 + 2 * n) return null;
  const lo = buf.subarray(16, 16 + n);
  const hi = buf.subarray(16 + n);
  const z = new Uint16Array(n);
  for (let i = 0; i < n; i++) z[i] = ((i < w ? 0 : z[i - w]) + (lo[i] | (hi[i] << 8))) & 0xffff;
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
  try {
    const res = await fetch(`/heights/${id}.bin`);
    if (!res.ok) return null;
    let buf = new Uint8Array(await res.arrayBuffer());
    if (buf[0] === 0x1f && buf[1] === 0x8b) buf = await gunzip(buf);
    return decode(buf);
  } catch {
    return null;
  }
}

export const warmHeights = (id: string) => {
  if (!loaded.has(id)) loaded.set(id, load(id));
  return loaded.get(id)!;
};

export function useHeights(id: string, on: boolean) {
  const [got, setGot] = useState<{ id: string; h: Heights | null } | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void warmHeights(id).then((h) => {
      if (live) setGot({ id, h });
    });
    return () => {
      live = false;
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
