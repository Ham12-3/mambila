// Rock, gullies and red soil scars (realism plan C2-C3), worked out once from the heights on the 10 m grid.
//
// From the photos (reference/photos/04-grassland-ridges/, the-mambilla-plateau-nigeria-04 and -03): grey rock shows
// in bands along the steep upper edges of hills ("rocky crest"), not on every steep slope; drainage lines down grassy
// slopes read as darker, greener strips; small patches of red soil show through the grass on steep slopes.
//   rock    steep AND convex (a crest or scarp edge), or a cliff; never in forest
//   gully   flow lines too small to be streams (streams.ts traces those), on sloping open ground
//   scar    patches of bare red soil on steep grass, and at the heads of gullies
// Bytes per data cell (rock, gully, scar), packed by groundMaterials.ts into the stream-bank texture's spare channels
// (the ground shader has no room for another texture in WebGL2), and data.bare (rock + scar share per cell) so grass
// thins out there. All thresholds are GUESSES from the two photos.
import {
  GULLY_AREA_M2, ROCK_CONVEX_M, ROCK_SLOPE_DEG, CLIFF_SLOPE_DEG, SCAR_SLOPE_DEG, SCAR_SHARE,
} from "./config";
import type { TerrainData } from "./terrainData";

const FOREST_CLASS = 10, GRASS_CLASS = 30, SHRUB_CLASS = 20, FARM_CLASS = 40, BARE_CLASS = 60;

export interface TerrainFeatures {
  /** Rock, gully, red-soil scar: three bytes (0..255) per data cell, row 0 = north. */
  bytes: Uint8Array;
  /** Cells with rock, for the boulders (rocks.ts): x, z, rock share. */
  rockCells: Float32Array;
}

export function computeTerrainFeatures(data: TerrainData, acc: Float32Array): TerrainFeatures {
  const { width_px: W, height_px: H, metres_per_pixel: mpp } = data.info;
  const n = W * H, g = data.ground;
  const smooth = (e0: number, e1: number, v: number) => {
    const t = Math.min(Math.max((v - e0) / (e1 - e0), 0), 1);
    return t * t * (3 - 2 * t);
  };
  const at = (i: number, j: number) => g[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
  // Nearness to forest over about 60 m. The ground under the forest is lowered by the canopy offset (terrainData.ts),
  // which makes false steep, convex rims along every forest edge: rock and scars keep clear of them.
  const forest = new Float32Array(n);
  for (let i = 0; i < n; i++) forest[i] = data.classes[i] === FOREST_CLASS ? 1 : 0;
  const nearForest = blur(blur(forest, W, H, 6), W, H, 6);
  // Value noise on a ~40 m lattice, so rock bands and scars come in patches, not as even smears.
  const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x: number, z: number, cell: number) => {
    const fx = x / cell, fz = z / cell, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return (a * (1 - sx) + b * sx) * (1 - sz) + (c * (1 - sx) + d * sx) * sz;
  };

  const gullyCells = GULLY_AREA_M2 / (mpp * mpp);
  const px = new Uint8Array(n * 3);
  const rock: number[] = [];
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i, x = (i + 0.5) * mpp, z = (j + 0.5) * mpp, cls = data.classes[k];
      const open = cls === GRASS_CLASS || cls === SHRUB_CLASS || cls === FARM_CLASS || cls === BARE_CLASS
        ? 1 - smooth(0.01, 0.12, nearForest[k]) : 0;
      const wet = data.wet[k];
      const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * mpp), dz = (at(i, j + 1) - at(i, j - 1)) / (2 * mpp);
      const slope = (Math.atan(Math.hypot(dx, dz)) * 180) / Math.PI;
      // Convexity: how far the cell stands above the ring of ground 20 m round it (positive on crests).
      const ring = (at(i - 2, j) + at(i + 2, j) + at(i, j - 2) + at(i, j + 2)) / 4;
      const convex = g[k] - ring;
      const patch = noise(x, z, 40);
      let r = smooth(ROCK_SLOPE_DEG - 6, ROCK_SLOPE_DEG + 6, slope) * smooth(0, ROCK_CONVEX_M, convex)
        + smooth(CLIFF_SLOPE_DEG - 5, CLIFF_SLOPE_DEG + 5, slope);
      r = Math.min(1, r) * open * (1 - smooth(0.2, 0.6, wet)) * (0.45 + 0.55 * smooth(0.25, 0.65, patch));
      // Gullies: flow lines from GULLY_AREA_M2 up to stream size (streams.ts draws the bigger ones as water).
      const a = acc[k];
      const gu = smooth(gullyCells, gullyCells * 3, a) * (1 - smooth(0.1, 0.4, wet)) * smooth(5, 12, slope) * open;
      // Red soil scars: patches on steep grass, and where a gully starts cutting into a steep slope.
      const scarPatch = smooth(1 - SCAR_SHARE, 1 - SCAR_SHARE * 0.5, noise(x + 911, z - 377, 25));
      const head = smooth(gullyCells * 0.5, gullyCells, a) * (1 - smooth(gullyCells * 2, gullyCells * 4, a));
      const sc = Math.min(1, smooth(SCAR_SLOPE_DEG - 5, SCAR_SLOPE_DEG + 8, slope) * (scarPatch + 0.6 * head)) * open * (1 - r);
      px[k * 3] = Math.round(r * 255);
      px[k * 3 + 1] = Math.round(Math.min(1, gu) * 255);
      px[k * 3 + 2] = Math.round(sc * 255);
      data.bare[k] = Math.min(1, r * 0.9 + sc * 0.8);
      if (r > 0.35) rock.push(x, z, r);
    }
  }
  return { bytes: px, rockCells: new Float32Array(rock) };
}

/** Box blur of radius r cells (rows then columns). */
function blur(a: Float32Array, W: number, H: number, r: number): Float32Array {
  const tmp = new Float32Array(a.length), out = new Float32Array(a.length);
  for (let j = 0; j < H; j++) {
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += a[j * W + Math.min(W - 1, Math.max(0, i))];
    for (let i = 0; i < W; i++) {
      tmp[j * W + i] = sum / (2 * r + 1);
      sum += a[j * W + Math.min(W - 1, i + r + 1)] - a[j * W + Math.max(0, i - r)];
    }
  }
  for (let i = 0; i < W; i++) {
    let sum = 0;
    for (let j = -r; j <= r; j++) sum += tmp[Math.min(H - 1, Math.max(0, j)) * W + i];
    for (let j = 0; j < H; j++) {
      out[j * W + i] = sum / (2 * r + 1);
      sum += tmp[Math.min(H - 1, j + r + 1) * W + i] - tmp[Math.max(0, j - r) * W + i];
    }
  }
  return out;
}
