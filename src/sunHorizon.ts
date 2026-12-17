// Shadows from the land itself (phase 6): for every cell of the height data, the height a point there must
// be above to see the sun ("sun horizon"). Hills cast shadows at any distance from it, and beyond the reach
// of the cascaded shadow maps the canopy in the raw surface model shades the forest floor, the lower crowns
// and the grass at forest edges.
//
// Two maps, made once for the sun's direction: from the raw surface (with the canopy) and from the ground
// under it. Close to the camera, where the real trees cast shadow maps, the ground map is used (hills only);
// further out the raw map (hills and canopy).
//
// One sweep, toward the sun first: a cell's horizon is the higher of the land and the horizon two cells
// toward the sun, lowered by the sun's slope over that distance. Rows and columns are visited sunward first,
// so the four cells around that point are always done before the cell itself.
import * as THREE from "three/webgpu";
import { cameraPosition, float, mix, smoothstep, vec2 } from "three/tsl";
import { bilinear } from "./bilinear";
import { SHADOW_FAR_M } from "./config";
import type { TerrainData } from "./terrainData";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** No land toward the sun inside the area: nothing blocks it. */
const OPEN = -1000;
/** Half-width of the soft edge, metres of height (the sun is half a degree wide). */
const SOFT_M = 3;

export interface SunHorizon {
  /** 0 in a land or canopy shadow, 1 in sun, for a world position. */
  visibility(world: N): N;
  /** Milliseconds the maps took. */
  ms: number;
}

export function createSunHorizon(data: TerrainData, sunDir: THREE.Vector3): SunHorizon {
  const t0 = performance.now();
  const { width_px: W, height_px: H, metres_per_pixel: mpp } = data.info;
  const horiz = Math.hypot(sunDir.x, sunDir.z);
  if (sunDir.y <= 0.002 || horiz < 1e-6) {
    const up = sunDir.y > 0 ? 1 : 0; // sun straight overhead: no land shadow; below the horizon: all shade
    return { visibility: () => float(up), ms: 0 };
  }
  const ux = sunDir.x / horiz, uz = sunDir.z / horiz, tanE = sunDir.y / horiz;
  const drop = 2 * mpp * tanE; // the sun's slope over two cells

  const sweep = (h: Float32Array): Float32Array => {
    const req = new Float32Array(W * H);
    const jStart = uz > 0 ? H - 1 : 0, jStep = uz > 0 ? -1 : 1;
    const iStart = ux > 0 ? W - 1 : 0, iStep = ux > 0 ? -1 : 1;
    for (let n = 0, j = jStart; n < H; n++, j += jStep) {
      for (let m = 0, i = iStart; m < W; m++, i += iStep) {
        const px = i + 2 * ux, pz = j + 2 * uz;
        const k = j * W + i;
        if (px < 0 || pz < 0 || px > W - 1 || pz > H - 1) { req[k] = OPEN; continue; }
        const x0 = Math.floor(px), z0 = Math.floor(pz);
        const x1 = Math.min(x0 + 1, W - 1), z1 = Math.min(z0 + 1, H - 1);
        const fx = px - x0, fz = pz - z0;
        const a = z0 * W + x0, b = z0 * W + x1, c = z1 * W + x0, d = z1 * W + x1;
        const hp = (h[a] * (1 - fx) + h[b] * fx) * (1 - fz) + (h[c] * (1 - fx) + h[d] * fx) * fz;
        const rp = (req[a] * (1 - fx) + req[b] * fx) * (1 - fz) + (req[c] * (1 - fx) + req[d] * fx) * fz;
        req[k] = Math.max(hp, rp) - drop;
      }
    }
    return req;
  };
  const raw = sweep(data.raw), ground = sweep(data.ground);

  const rg = new Uint16Array(W * H * 2);
  for (let k = 0; k < W * H; k++) {
    rg[k * 2] = THREE.DataUtils.toHalfFloat(raw[k]);
    rg[k * 2 + 1] = THREE.DataUtils.toHalfFloat(ground[k]);
  }
  const tex = new THREE.DataTexture(rg, W, H, THREE.RGFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; // read with textureLoad (bilinear.ts)
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  const extent = vec2(W * mpp, H * mpp);

  return {
    ms: performance.now() - t0,
    visibility(world) {
      const req: N = bilinear(tex, W, H, vec2(world.x, world.z).div(extent)).xy;
      const visRaw: N = smoothstep(-SOFT_M, SOFT_M, world.y.sub(req.x));
      const visGround: N = smoothstep(-SOFT_M, SOFT_M, world.y.sub(req.y));
      // Where the real trees cast shadow maps, only hills shade; further out the canopy does too.
      const near: N = float(1).sub(smoothstep(SHADOW_FAR_M * 0.6, SHADOW_FAR_M, world.sub(cameraPosition).length()));
      return mix(visRaw, visGround, near);
    },
  };
}
