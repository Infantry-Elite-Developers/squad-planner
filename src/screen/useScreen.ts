import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { TOUCH } from "../touch";
import type { Reading } from "./read";
import type { WatchNote } from "./watch.worker";

export const canWatch = !TOUCH && !!navigator.mediaDevices?.getDisplayMedia;

export function useScreen(onReading: (r: Reading | null) => void) {
  const [on, setOn] = useState(false);
  const end = useRef<(() => void) | null>(null);
  const read = useEffectEvent(onReading);

  const stop = useCallback(() => {
    end.current?.();
    end.current = null;
    setOn(false);
  }, []);
  useEffect(() => () => end.current?.(), []);

  const [stream, setStream] = useState<MediaStream | null>(null);
  useEffect(() => {
    if (!stream) return;
    const video = document.createElement("video");
    video.muted = true;
    video.srcObject = stream;
    void video.play().catch(() => {});
    const worker = new Worker(new URL("./watch.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = async ({ data }: MessageEvent<WatchNote>) => {
      if ("reading" in data) return read(data.reading);
      const shot = video.videoWidth ? await createImageBitmap(video).catch(() => null) : null;
      worker.postMessage(shot, shot ? [shot] : []);
    };
    worker.onerror = stop;
    const track = stream.getVideoTracks()[0];
    track.addEventListener("ended", stop);
    end.current = () => {
      track.removeEventListener("ended", stop);
      worker.terminate();
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      setStream(null);
    };
  }, [stream, stop]);

  const start = async () => {
    try {
      setStream(
        await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 2 }, audio: false }),
      );
      setOn(true);
      return true;
    } catch {
      return false;
    }
  };
  return { on, start, stop };
}
