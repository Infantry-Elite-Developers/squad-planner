import { navigate } from "./navigation";
import { warmHeights } from "../heights";
import { alBasrahSurface, approximateMaterialAt, sdkSurface } from "./navigationSurfaces";
import { readDepthGrid } from "./navigationDepth";
import { readObstructions } from "./navigationObstacles";
import { readMaterialGrid } from "./navigationMaterials";
import depthMapIds from "../data/navigation-depth-maps.json";
import obstacleMapIds from "../data/navigation-obstacle-maps.json";
import materialMapIds from "../data/navigation-material-maps.json";

const depthMaps = new Set(depthMapIds);
const obstacleMaps = new Set<string>(obstacleMapIds);
const materialMaps = new Set<string>(materialMapIds);

async function loadMaterials(id: string) {
  const [grid, palette] = await Promise.all([
    fetch(`/navigation/${id}-materials.bin`),
    fetch(`/navigation/${id}-materials.json`),
  ]);
  if (grid.ok && palette.ok)
    return readMaterialGrid(await grid.arrayBuffer(), await palette.json());
}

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
  const clearance = args[3].clearance;
  const needsObstacles = clearance !== undefined && obstacleMaps.has(id);
  const [heights, depth, obstructions, sdkMaterials] = await Promise.all([
    warmHeights(id),
    depthMaps.has(id)
      ? fetch(`/navigation/${id}-depth.bin`)
          .then(async (res) => (res.ok ? readDepthGrid(await res.arrayBuffer()) : undefined))
          .catch(() => undefined)
      : undefined,
    needsObstacles
      ? fetch(`/navigation/${id}-obstacles.json`)
          .then(async (res) => (res.ok ? readObstructions(await res.json(), clearance) : undefined))
          .catch(() => undefined)
      : undefined,
    materialMaps.has(id) ? loadMaterials(id).catch(() => undefined) : undefined,
  ]);
  const approximate = approximateMaterialAt(id, args[0], args[1]);
  const materials =
    sdkMaterials && approximate
      ? (point: Parameters<typeof approximate>[0]) => sdkMaterials(point) ?? approximate(point)
      : (sdkMaterials ?? approximate);
  const surface =
    id === "albasrah"
      ? alBasrahSurface(args[0], args[1], depth)
      : depth && sdkSurface(id, args[0], args[1], depth);
  if (id !== "albasrah" && !materials) args[3].offRoad = 1;
  self.postMessage({
    route:
      heights && (!needsObstacles || obstructions)
        ? navigate(heights, ...args, surface, obstructions, materials)
        : "missing",
    hasDepth: !!depth,
    hasObstacles: !!obstructions,
    hasMaterials: !!materials,
    hasSdkMaterials: !!sdkMaterials,
  });
};
