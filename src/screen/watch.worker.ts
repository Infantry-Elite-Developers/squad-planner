import { readFrame, type Reading } from "./read.ts";
import { loadShapes } from "./shapes.ts";

export type WatchNote = { ask: true } | { denied: true } | { reading: Reading | null };

const EVERY = 2000;
const say = (note: WatchNote) => postMessage(note);
let canvas: OffscreenCanvas | undefined;

const next = (began: number) =>
  setTimeout(() => say({ ask: true }), Math.max(0, EVERY - (performance.now() - began)));

onmessage = ({ data }: MessageEvent<ImageBitmap | null>) => {
  const began = performance.now();
  try {
    if (!data) return;
    const { width, height } = data;
    canvas ??= new OffscreenCanvas(width, height);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(data, 0, 0);
    data.close();
    say({ reading: readFrame(ctx.getImageData(0, 0, width, height)) });
  } finally {
    next(began);
  }
};

fetch("/api/watch")
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
  .then((s) => {
    loadShapes(s);
    say({ ask: true });
  })
  .catch(() => say({ denied: true }));
