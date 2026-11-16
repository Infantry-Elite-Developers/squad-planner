import { createContext, useContext } from "react";
import { objName, type Placed } from "./objects";

export type Labels = { names: Record<string, string>; used: Record<string, number> };

export const LabelsCtx = createContext<Labels>({ names: {}, used: {} });

export const useLabels = () => useContext(LabelsCtx);

export function Name({ o }: { o: Placed }) {
  return <>{useLabels().names[o.id] ?? objName(o)}</>;
}
