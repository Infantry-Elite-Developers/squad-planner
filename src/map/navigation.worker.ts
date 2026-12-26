import { navigate } from "./navigation";
import { warmHeights } from "../heights";

self.onmessage = async ({
  data: { id, args },
}: MessageEvent<{
  id: string;
  args: Parameters<typeof navigate> extends [unknown, ...infer Rest] ? Rest : never;
}>) => {
  const heights = await warmHeights(id);
  self.postMessage(heights ? navigate(heights, ...args) : "missing");
};
