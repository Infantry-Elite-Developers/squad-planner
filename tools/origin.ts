type Corner = { location_x: number; location_y: number };

const FIX: Record<string, Corner> = {
  OskilRiver: { location_x: -170000, location_y: -180000 },
};

export function origin(id: string, [a, b]: Corner[]): Corner {
  return (
    FIX[id.split("_")[0]] ?? {
      location_x: Math.min(a.location_x, b.location_x),
      location_y: Math.min(a.location_y, b.location_y),
    }
  );
}
