// Size and height range of the real terrain grid (data/terrain/terrain.json).

export interface TerrainInfo {
  width_px: number;
  height_px: number;
  metres_per_pixel: number;
  width_m: number;
  height_m: number;
  min_height_m: number;
  max_height_m: number;
}

export async function loadTerrainInfo(): Promise<TerrainInfo> {
  const url = `${import.meta.env.BASE_URL}data/terrain/terrain.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status}). Run: npm run sync-data`);
  return res.json();
}
