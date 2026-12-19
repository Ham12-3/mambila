// Real elevation and land cover on the CPU: loading, the canopy offset, and height lookups.
// World convention (data/README.md): x = metres east, z = metres south, y = altitude - min_height_m.
import { CANOPY_EDGE_BLUR_PX, CANOPY_OFFSET_M, FOREST_BLEND_M, FOREST_NEAR_M } from "./config";
import type { TerrainInfo } from "./terrainInfo";

const FOREST_CLASS = 10; // data/landcover/classes.png

export interface TerrainData {
  info: TerrainInfo;
  /** Surface model (canopy top on forest pixels), y in metres. Row 0 = north. */
  raw: Float32Array;
  /** raw minus the canopy offset: the ground under the trees. */
  ground: Float32Array;
  /** Land-cover class per pixel (data/landcover/landcover.json: 10 forest, 30 grass, ...). Row 0 = north. */
  classes: Uint8Array;
  /** 0..1 per cell: wet stream banks (filled by streams.ts; 0 elsewhere). */
  wet: Float32Array;
  /** 0..1 per cell: share that is bare rock or red soil (terrainFeatures.ts; grass thins out there). */
  bare: Float32Array;
  /** Bilinear lookups, clamped to the edge of the data. */
  rawAt(x: number, z: number): number;
  groundAt(x: number, z: number): number;
  /** The height the GPU draws at (x, z) when the camera is at `cam`: same formula as the shader. */
  surfaceAt(x: number, z: number, cam: { x: number; y: number; z: number }): number;
}

export async function loadTerrainData(info: TerrainInfo): Promise<TerrainData> {
  const base = `${import.meta.env.BASE_URL}data`;
  const [heightBuf, classes] = await Promise.all([
    fetch(`${base}/terrain/height.f32`).then((r) => {
      if (!r.ok) throw new Error(`height.f32: ${r.status}`);
      return r.arrayBuffer();
    }),
    loadGray(`${base}/landcover/classes.png`),
  ]);

  const W = info.width_px, H = info.height_px, n = W * H;
  const altitude = new Float32Array(heightBuf);
  if (altitude.length !== n) throw new Error(`height.f32 has ${altitude.length} values, expected ${n}`);
  if (classes.length !== n) throw new Error(`classes.png is not ${W} x ${H}`);

  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) raw[i] = altitude[i] - info.min_height_m;

  // Canopy offset with soft edges: blur the forest mask, then lower the ground by up to CANOPY_OFFSET_M.
  // Thin stream forests get a smaller offset, which suits them: the 30 m DEM only half sees their canopy.
  let mask: Float32Array = new Float32Array(n);
  for (let i = 0; i < n; i++) mask[i] = classes[i] === FOREST_CLASS ? 1 : 0;
  mask = boxBlur(boxBlur(mask, W, H, CANOPY_EDGE_BLUR_PX), W, H, CANOPY_EDGE_BLUR_PX);
  const ground = new Float32Array(n);
  for (let i = 0; i < n; i++) ground[i] = raw[i] - CANOPY_OFFSET_M * smooth01(mask[i]);

  const mpp = info.metres_per_pixel;
  const sample = (a: Float32Array, x: number, z: number): number => {
    // Pixel centres sit at (i + 0.5) * mpp.
    const px = x / mpp - 0.5, pz = z / mpp - 0.5;
    const x0 = clampInt(Math.floor(px), 0, W - 1), z0 = clampInt(Math.floor(pz), 0, H - 1);
    const x1 = Math.min(x0 + 1, W - 1), z1 = Math.min(z0 + 1, H - 1);
    const fx = clamp01(px - x0), fz = clamp01(pz - z0);
    const top = a[z0 * W + x0] * (1 - fx) + a[z0 * W + x1] * fx;
    const bottom = a[z1 * W + x0] * (1 - fx) + a[z1 * W + x1] * fx;
    return top * (1 - fz) + bottom * fz;
  };

  return {
    info, raw, ground, classes, wet: new Float32Array(n), bare: new Float32Array(n),
    rawAt: (x, z) => sample(raw, x, z),
    groundAt: (x, z) => sample(ground, x, z),
    surfaceAt(x, z, cam) {
      const r = sample(raw, x, z), g = sample(ground, x, z);
      const d = Math.hypot(x - cam.x, r - cam.y, z - cam.z);
      return r + (g - r) * nearWeight(d);
    },
  };
}

/** 1 in the near band, 0 beyond it, smooth in between. Must match terrainMesh.ts. */
export function nearWeight(distance: number): number {
  const t = clamp01((distance - FOREST_NEAR_M) / FOREST_BLEND_M);
  return 1 - t * t * (3 - 2 * t);
}

/** 8-bit grey PNG -> one byte per pixel, with no colour management. */
async function loadGray(url: string): Promise<Uint8Array> {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const canvas = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.drawImage(bmp, 0, 0);
  const rgba = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  const out = new Uint8Array(bmp.width * bmp.height);
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4];
  return out;
}

/** Separable box blur with clamped edges. */
export function boxBlur(src: Float32Array, W: number, H: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  const k = 1 / (2 * r + 1);
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[z * W + clampInt(x + i, 0, W - 1)];
      tmp[z * W + x] = s * k;
    }
  }
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += tmp[clampInt(z + i, 0, H - 1) * W + x];
      out[z * W + x] = s * k;
    }
  }
  return out;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clampInt = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const smooth01 = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
