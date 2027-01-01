import { useEffect, useEffectEvent, useRef, useState } from "react";
import { TOUCH } from "../touch";
import type { Reading } from "./read";
import type { WatchNote } from "./watch.worker";

export const canWatch = !TOUCH && !!navigator.mediaDevices?.getDisplayMedia;

export function useScreen(onReading: (r: Reading | null) => void, onFail: () => void) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const asking = useRef(false);
  const alive = useRef(true);
  const read = useEffectEvent(onReading);
  const fail = useEffectEvent(onFail);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!stream) return;
    const stop = () => setStream(null);
    const video = document.createElement("video");
    video.muted = true;
    video.srcObject = stream;
    void video.play().catch(() => {});
    const worker = new Worker(new URL("./watch.worker.ts", import.meta.url), { type: "module" });
    let over = false;
    const broken = () => {
      fail();
      stop();
    };
    worker.onerror = broken;
    worker.onmessage = async ({ data }: MessageEvent<WatchNote>) => {
      if (over) return;
      if ("denied" in data) return broken();
      if ("reading" in data) return read(data.reading);
      const shot = video.videoWidth ? await createImageBitmap(video).catch(() => null) : null;
      if (over) shot?.close();
      else worker.postMessage(shot, shot ? [shot] : []);
    };
    const track = stream.getVideoTracks()[0];
    track.addEventListener("ended", stop);
    return () => {
      over = true;
      track.removeEventListener("ended", stop);
      worker.terminate();
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    };
  }, [stream]);

  const start = async () => {
    if (asking.current || stream) return;
    asking.current = true;
    try {
      const got = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 2 },
        audio: false,
      });
      if (alive.current) setStream(got);
      else got.getTracks().forEach((t) => t.stop());
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "NotAllowedError")) onFail();
    } finally {
      asking.current = false;
    }
  };
  return { on: !!stream, start, stop: () => setStream(null) };
}
