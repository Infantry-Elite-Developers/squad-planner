type Raw = [number, number, number, number, number, string];
export type FontName = "regular" | "condensed";
export type Shapes = {
  fonts: Record<FontName, { px: number; glyphs: Record<string, Raw> }>;
  icons: Record<string, string>;
};

let loaded: Shapes | undefined;

export const loadShapes = (s: Shapes) => {
  loaded = s;
};

export function shapes(): Shapes {
  if (!loaded) throw new Error("shapes are not loaded");
  return loaded;
}
