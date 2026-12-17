// Heights on the GPU, shared by everything that has to sit on the drawn ground (terrain, grass, later trees).
//
// One float texture: R = raw surface model, G = ground under the canopy. The drawn surface blends them by
// distance to the camera: lowered ground in the near band, raw canopy surface beyond it (config.ts).
// The same formula exists on the CPU in terrainData.ts (surfaceAt, nearWeight): change both together.
import * as THREE from "three/webgpu";
import {
  cameraPosition, clamp, float, floor, ivec2, min, mix, smoothstep, textureLoad, uniform, vec2, vec3,
} from "three/tsl";
import { AO_DEPTH_M, AO_FLOOR, FOREST_BLEND_M, FOREST_NEAR_M } from "./config";
import type { TerrainData } from "./terrainData";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

export interface HeightField {
  /** Bilinear (raw, ground) heights at world xz, matching TerrainData's lookups. */
  sample(xz: N): N;
  /** 1 in the near band (lowered ground), 0 beyond it. */
  nearWeight(xz: N, rawY: N): N;
  /** Height of the drawn surface at xz for the current camera. */
  surface(xz: N): N;
  /**
   * Sky light reaching a world position (for material.aoNode): 1 at or above the top of the real canopy
   * (the raw surface model), down to AO_FLOOR deep under it. Open ground and far terrain stay at 1.
   */
  canopyAO(world: N): N;
}

export function createHeightField(data: TerrainData): HeightField {
  const { info } = data;
  const W = info.width_px, H = info.height_px, mpp = info.metres_per_pixel;

  const rg = new Float32Array(W * H * 2);
  for (let i = 0; i < W * H; i++) { rg[i * 2] = data.raw[i]; rg[i * 2 + 1] = data.ground[i]; }
  const tex = new THREE.DataTexture(rg, W, H, THREE.RGFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;

  const maxTexel = vec2(W - 1, H - 1);
  const load = (x: N, z: N): N => textureLoad(tex, ivec2(x, z)).xy;
  const sample = (xz: N): N => {
    const p: N = xz.div(mpp).sub(0.5);
    const p0: N = clamp(floor(p), vec2(0, 0), maxTexel);
    const p1: N = min(p0.add(1), maxTexel);
    const f: N = clamp(p.sub(p0), 0, 1);
    const a = load(p0.x, p0.y), b = load(p1.x, p0.y), c = load(p0.x, p1.y), d = load(p1.x, p1.y);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  };

  const nearM = uniform(FOREST_NEAR_M), blendM = uniform(FOREST_BLEND_M);
  const nearWeight = (xz: N, rawY: N): N =>
    float(1).sub(smoothstep(nearM, nearM.add(blendM), vec3(xz.x, rawY, xz.y).sub(cameraPosition).length()));

  return {
    sample,
    nearWeight,
    surface(xz) {
      const h: N = sample(xz);
      return mix(h.x, h.y, nearWeight(xz, h.x));
    },
    canopyAO(world) {
      const below: N = sample(vec2(world.x, world.z)).x.sub(world.y);
      return mix(float(AO_FLOOR), float(1), smoothstep(AO_DEPTH_M, 0, below));
    },
  };
}
