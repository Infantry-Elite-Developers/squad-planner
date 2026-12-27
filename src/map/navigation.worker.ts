import { navigate } from "./navigation";
import { warmHeights } from "../heights";
import { alBasrahSurface } from "./navigationSurfaces";
import { readDepthGrid } from "./navigationDepth";

self.onmessage = async ({
  data: { id, args },
}: MessageEvent<{
  id: string;
  args: [
    number,
    number,
    Parameters<typeof navigate>[3],
    Parameters<typeof navigate>[4],
    Parameters<typeof navigate>[5],
    Parameters<typeof navigate>[6],
  ];
}>) => {
  const [heights, depth] = await Promise.all([
    warmHeights(id),
    id === "albasrah"
      ? fetch("/navigation/albasrah-depth.bin")
          .then(async (res) => (res.ok ? readDepthGrid(await res.arrayBuffer()) : undefined))
          .catch(() => undefined)
      : undefined,
  ]);
  const baseline = id === "albasrah" ? alBasrahSurface(args[0], args[1]) : undefined;
  const surface: typeof baseline =
    baseline &&
    ((point) => {
      const original = baseline(point);
      return original === "water" ? (depth?.(point) ?? original) : original;
    });
  self.postMessage({
    route: heights ? navigate(heights, ...args, surface) : "missing",
    hasDepth: !!depth,
  });
};
