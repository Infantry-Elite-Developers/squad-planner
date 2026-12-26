import { navigate } from "./navigation";
import { warmHeights } from "../heights";
import { alBasrahSurface } from "./navigationSurfaces";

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
  const heights = await warmHeights(id);
  const surface = id === "albasrah" ? alBasrahSurface(args[0], args[1]) : undefined;
  self.postMessage(heights ? navigate(heights, ...args, surface) : "missing");
};
