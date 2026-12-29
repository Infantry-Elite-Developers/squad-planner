import { endpointIssue, inside, navigate, spawnOrigin } from "./navigation";
import { warmHeights } from "../heights";
import {
  alBasrahSurface,
  approximateMaterialAt,
  mappedWaterSurface,
  sdkSurface,
  type Surface,
} from "./navigationSurfaces";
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
  data: { id, args, fromBase },
}: MessageEvent<{
  id: string;
  fromBase?: boolean;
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
  const needsObstacles = obstacleMaps.has(id);
  const needsDepth = depthMaps.has(id);
  const needsCoastMask = id === "pacificprovinggrounds";
  const needsMaterials = materialMaps.has(id);
  const [heights, depth, obstructions, sdkMaterials] = await Promise.all([
    warmHeights(id),
    needsDepth || needsCoastMask
      ? fetch(`/navigation/${id}-${needsCoastMask ? "water" : "depth"}.bin`)
          .then(async (res) => (res.ok ? readDepthGrid(await res.arrayBuffer()) : undefined))
          .catch(() => undefined)
      : undefined,
    needsObstacles
      ? fetch(`/navigation/${id}-obstacles.json`)
          .then(async (res) =>
            res.ok
              ? readObstructions(await res.json(), clearance ?? 0.3, clearance !== undefined)
              : undefined,
          )
          .catch(() => undefined)
      : undefined,
    needsMaterials ? loadMaterials(id).catch(() => undefined) : undefined,
  ]);
  const approximate = approximateMaterialAt(id, args[0], args[1]);
  const materials =
    sdkMaterials && approximate
      ? (point: Parameters<typeof approximate>[0]) =>
          sdkMaterials.rates(point) ?? approximate(point)
      : (sdkMaterials?.rates ?? approximate);
  const baseSurface =
    id === "albasrah"
      ? alBasrahSurface(args[0], args[1], depth)
      : depth &&
        (needsCoastMask
          ? (point: Parameters<typeof depth>[0]): Surface =>
              depth(point)?.depth === 0 ? "ground" : "water"
          : sdkSurface(id, args[0], args[1], depth));
  const mappedWater = mappedWaterSurface(id, args[0], args[1]);
  const surface: typeof baseSurface =
    baseSurface || mappedWater || sdkMaterials
      ? (point) => {
          const mapped = mappedWater?.(point);
          if (mapped === "bridge") return mapped;
          const base = baseSurface?.(point);
          if (mapped === "water" && typeof base !== "object") return mapped;
          if (base === "bridge" || base === "water" || typeof base === "object") return base;
          return sdkMaterials?.isWater(point) ? "water" : (base ?? "ground");
        }
      : undefined;
  if (id !== "albasrah" && !materials) args[3].offRoad = 1;
  const ready =
    heights &&
    (!needsObstacles || obstructions) &&
    (!(needsDepth || needsCoastMask) || depth) &&
    (!needsMaterials || sdkMaterials);
  const [width, height, border, mobility, start, finish] = args;
  const issueAt = (point: typeof start) => endpointIssue(point, mobility, surface, obstructions);
  const origin =
    ready && fromBase
      ? (spawnOrigin(
          start,
          (point) =>
            point.x >= 0 &&
            point.x <= width &&
            point.y >= 0 &&
            point.y <= height &&
            inside(point, border) &&
            !issueAt(point),
        ) ?? start)
      : start;
  const startIssue = ready ? issueAt(origin) : undefined;
  const finishIssue = ready ? endpointIssue(args[5], args[3], surface, obstructions) : undefined;
  self.postMessage({
    route: ready
      ? startIssue || finishIssue
        ? null
        : navigate(
            heights,
            width,
            height,
            border,
            mobility,
            origin,
            finish,
            surface,
            obstructions,
            materials,
          )
      : "missing",
    startIssue,
    finishIssue,
    hasDepth: !!depth && !needsCoastMask,
    hasObstacles: !!obstructions && clearance !== undefined,
    hasInfantryObstacles: !!obstructions && clearance === undefined,
    hasMaterials: !!materials,
    hasSdkMaterials: !!sdkMaterials,
    hasMappedWater: !!mappedWater || (needsCoastMask && !!depth),
  });
};
