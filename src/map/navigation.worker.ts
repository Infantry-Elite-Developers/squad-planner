import { navigate } from "./navigation";
import { warmHeights } from "../heights";
import { alBasrahSurface } from "./navigationSurfaces";
import { readDepthGrid } from "./navigationDepth";
import depthMapIds from "../data/navigation-depth-maps.json";

const depthMaps = new Set(depthMapIds);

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
    depthMaps.has(id)
      ? fetch(`/navigation/${id}-depth.bin`)
          .then(async (res) => (res.ok ? readDepthGrid(await res.arrayBuffer()) : undefined))
          .catch(() => undefined)
      : undefined,
  ]);
  const surface =
    id === "albasrah"
      ? alBasrahSurface(args[0], args[1], depth)
      : depth && ((point: Parameters<typeof depth>[0]) => depth(point) ?? "water");
  if (id !== "albasrah") args[3].offRoad = 1;
  self.postMessage({
    route: heights ? navigate(heights, ...args, surface) : "missing",
    hasDepth: !!depth,
  });
};
