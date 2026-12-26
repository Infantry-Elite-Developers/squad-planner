import type { FireMode } from "./cmd";
import { isText, oneOf, usePref } from "./prefs";

const isColor = (v: unknown): v is string | undefined => v === undefined || typeof v === "string";

export function useToolPrefs() {
  const [cmdAbility, setCmdAbility] = usePref("ability", "arty", isText);
  const [fireMode, setFireMode] = usePref<FireMode>(
    "fireMode",
    "mortar",
    oneOf("mortar", "rocket", "sector"),
  );
  const [fireColor, setFireColor] = usePref<string | undefined>("fireColor", undefined, isColor);
  const [cmdSize, setCmdSize] = usePref<number>(
    "cmdSize",
    0,
    (v): v is number => typeof v === "number" && v >= 0 && v <= 1000,
  );
  const [fireSize, setFireSize] = usePref<number>(
    "fireSize",
    0,
    (v): v is number => typeof v === "number" && v >= 0 && v <= 2000,
  );
  const [fireAngle, setFireAngle] = usePref<number>(
    "fireAngle",
    20,
    (v): v is number => typeof v === "number" && v >= 5 && v <= 90,
  );
  const [brushColor, setBrushColor] = usePref("brushColor", "#1e9ce6", isText);
  const [brushWidth, setBrushWidth] = usePref<number>(
    "brushWidth",
    4,
    (v): v is number => typeof v === "number" && [2, 4, 7, 12].includes(v),
  );
  return {
    cmdAbility,
    setCmdAbility,
    cmdSize,
    setCmdSize,
    fireMode,
    setFireMode,
    fireColor,
    setFireColor,
    fireSize,
    setFireSize,
    fireAngle,
    setFireAngle,
    brushColor,
    setBrushColor,
    brushWidth,
    setBrushWidth,
  };
}

export type ToolPrefs = ReturnType<typeof useToolPrefs>;
