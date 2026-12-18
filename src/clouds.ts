// Clouds (realism plan, part A): one layer of fair-weather cumulus over the plateau.
//
// Every Mambilla photo has cloud, the dry-season ones included: on 5 Dec 2025 one shows broken cumulus with blue
// gaps (settlements-14), another a clear, hazy sky (settlements-01). So the cover is a setting (config.ts,
// ?clouds=0..1), not fixed.
//
// The cloud field is a tiling density map made once on the CPU (fractal noise, rank-normalised so that a cover of
// c clouds exactly a share c of the sky). The sky shader looks it up where the view ray meets the cloud layer;
// the sun light looks it up where the sun's ray from a point meets the layer, so each cloud's shadow falls where
// the cloud is. Both drift with the wind. The map view (no haze) has no clouds: the satellite image has none.
import * as THREE from "three/webgpu";
import {
  clamp, exp, float, floor, fract, ivec2, max, mix, mx_fractal_noise_float, pow, smoothstep, textureLoad, texture, uniform,
  vec2, vec3,
} from "three/tsl";
import {
  CLOUD_DRIFT_M_S, CLOUD_PERIOD_M, CLOUD_SHADOW, CLOUD_SOFT, CLOUD_Y_M,
} from "./config";
import { wind, WIND_TOWARD } from "./wind";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** Size of the density map: CLOUD_PERIOD_M / SIZE metres per texel (about 31 m). */
const SIZE = 512;

export interface Clouds {
  /** Share of the sky covered, 0..1 (uniform). */
  cover: N;
  /** Height of the cloud layer (world y). */
  y: number;
  /** Distance along a unit ray from height fromY to the layer, on a curved Earth (so it stays finite). */
  distance(fromY: N, dir: N): N;
  /** World xz where a ray from `from` along `dir` meets the layer, drifted to map coordinates (metres). */
  hitXZ(fromXZ: N, fromY: N, dir: N): N;
  /** Cloud alpha (0 clear, 1 cloud) and thickness (0 thin edge, 1 thick core) at map xz, sampled (sky). */
  sample(xz: N): { alpha: N; thick: N };
  /** The same without the fine puffs (cheaper; for the sunward self-shadow lookup). */
  sampleCoarse(xz: N): { alpha: N; thick: N };
  /** Sunlight let through at a world position, 0..1 (read without a sampler: the ground shader is at its limit). */
  shadow(world: N, sunDir: THREE.Vector3): N;
  /**
   * Slide the cloud field downwind (fixed views only) until the given ground points are in sun, so a capture's
   * subject is not left under a cloud shadow by chance. Returns the shift chosen, in metres.
   */
  clearShadowsOn(points: THREE.Vector3[], sunDir: THREE.Vector3): number;
}

export function createClouds(cover: number): Clouds {
  const tex = makeDensityTexture();
  const uCover = uniform(cover);
  const uShift = uniform(0);
  const drift = vec2(wind.direction).mul(wind.time.mul(CLOUD_DRIFT_M_S).add(uShift));

  /** Ray to a layer CLOUD_Y_M up, on a sphere of the Earth's radius: level rays meet it about 140 km out. */
  const distance = (fromY: N, dir: N): N => {
    const R = 6371000;
    const h: N = max(float(CLOUD_Y_M).sub(fromY), 1);
    const dy: N = max(dir.y, -1);
    return h.add(R).mul(h.add(R)).sub(float(R * R).mul(float(1).sub(dy.mul(dy)))).sqrt().sub(dy.mul(R));
  };

  const toAlpha = (n: N): { alpha: N; thick: N } => {
    const edge: N = float(1).sub(uCover);
    return {
      alpha: smoothstep(edge, edge.add(CLOUD_SOFT), n),
      thick: clamp(n.sub(edge).div(max(uCover, 0.01)), 0, 1),
    };
  };

  /** Bilinear read with wrapping, no sampler. */
  const loadWrapped = (xz: N): N => {
    const p: N = xz.div(CLOUD_PERIOD_M).mul(SIZE).sub(0.5);
    const p0: N = floor(p);
    const f: N = p.sub(p0);
    const at = (dx: number, dz: number): N => {
      const q: N = fract(p0.add(vec2(dx, dz)).div(SIZE)).mul(SIZE);
      return textureLoad(tex, ivec2(q.x, q.y)).r;
    };
    return mix(mix(at(0, 0), at(1, 0), f.x), mix(at(0, 1), at(1, 1), f.x), f.y);
  };

  return {
    cover: uCover,
    y: CLOUD_Y_M,
    distance,
    hitXZ(fromXZ, fromY, dir) {
      return fromXZ.add(vec2(dir.x, dir.z).mul(distance(fromY, dir))).add(drift);
    },
    sample(xz) {
      // Fine puffs from shader noise on top of the 31 m map: cauliflower edges instead of smooth blobs.
      const detail: N = mx_fractal_noise_float(vec3(xz.x, xz.y, 0).div(180), 3, 2.0, 0.5, 1);
      return toAlpha(texture(tex, xz.div(CLOUD_PERIOD_M)).r.add(detail.mul(0.07)));
    },
    sampleCoarse(xz) {
      return toAlpha(texture(tex, xz.div(CLOUD_PERIOD_M)).r);
    },
    shadow(world, sunDir) {
      if (sunDir.y <= 0.02) return float(1);
      const k = 1 / sunDir.y;
      const xz: N = vec2(world.x, world.z)
        .add(vec2(sunDir.x * k, sunDir.z * k).mul(float(CLOUD_Y_M).sub(world.y))).add(drift);
      const { alpha, thick } = toAlpha(loadWrapped(xz));
      // A thick core stops most of the direct sun; thin edges let some through.
      return float(1).sub(alpha.mul(mix(0.55, 1, pow(thick, 0.5))).mul(CLOUD_SHADOW));
    },
    clearShadowsOn(points, sunDir) {
      if (sunDir.y <= 0.02 || points.length === 0) return 0;
      const bytes = tex.image.data as Uint8Array;
      const edge = 1 - cover;
      // Cloud alpha at map xz, as the shader works it out (bilinear, wrapped, without the fine puffs).
      const alphaAt = (x: number, z: number): number => {
        const px = (x / CLOUD_PERIOD_M) * SIZE - 0.5, pz = (z / CLOUD_PERIOD_M) * SIZE - 0.5;
        const x0 = Math.floor(px), z0 = Math.floor(pz), fx = px - x0, fz = pz - z0;
        const at = (i: number, j: number) => bytes[((((j % SIZE) + SIZE) % SIZE) * SIZE + (((i % SIZE) + SIZE) % SIZE)) * 4] / 255;
        const v = (at(x0, z0) * (1 - fx) + at(x0 + 1, z0) * fx) * (1 - fz) + (at(x0, z0 + 1) * (1 - fx) + at(x0 + 1, z0 + 1) * fx) * fz;
        return THREE.MathUtils.smoothstep(v, edge, edge + CLOUD_SOFT);
      };
      const k = 1 / sunDir.y;
      const shaded = (shift: number) => points.reduce((sum, p) => {
        const x = p.x + sunDir.x * k * (CLOUD_Y_M - p.y) + WIND_TOWARD[0] * shift;
        const z = p.z + sunDir.z * k * (CLOUD_Y_M - p.y) + WIND_TOWARD[1] * shift;
        return sum + alphaAt(x, z);
      }, 0) / points.length;
      // The first shift (every 100 m along the wind, one period at most) that leaves the points nearly all in sun;
      // otherwise the least shaded one.
      let best = 0, bestShade = Infinity;
      for (let s = 0; s < CLOUD_PERIOD_M; s += 100) {
        const sh = shaded(s);
        if (sh < bestShade - 1e-6) { best = s; bestShade = sh; }
        if (sh < 0.02) break;
      }
      uShift.value = best;
      return best;
    },
  };
}

/**
 * A cloud's radiance seen from below, before haze, relative to a white sheet lit by the sun and the sky (the same
 * light as the veil in atmosphere.ts). Thin, sunlit edges are brighter than that sheet (light scattered forward
 * through them, the silver lining near the sun); thick cores are grey from below. Matched to the dry-season photo
 * of 5 Dec 2025 (settlements-14): bases about 190, bright tops about 246, blue gaps about 210 (sRGB).
 */
export function cloudRadiance(thick: N, sunSide: N, cosSun: N, white: N): N {
  // Self-shadowing toward the sun: more cloud between this spot and the sun leaves it greyer.
  const lit: N = exp(sunSide.mul(-2.2));
  const g = 0.6;
  const hg: N = float(1 - g * g).div(pow(float(1 + g * g).sub(cosSun.mul(2 * g)), 1.5));
  const silver: N = hg.mul(float(1).sub(thick)).mul(0.08);
  const body: N = mix(float(2.1), float(0.62), pow(thick, 0.6)).mul(lit.mul(0.45).add(0.55));
  return white.mul(body.add(silver));
}

// ---------- the density map (CPU, once) ----------

function makeDensityTexture(): THREE.DataTexture {
  const n = SIZE;
  const values = new Float32Array(n * n);
  // Fractal value noise that tiles: every octave's lattice is a whole number of cells across the map.
  const octave = (cells: number, seed: number) => {
    const lattice = new Float32Array(cells * cells);
    let s = seed;
    for (let i = 0; i < lattice.length; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      lattice[i] = s / 4294967296;
    }
    return (x: number, z: number): number => {
      const fx = (x / n) * cells, fz = (z / n) * cells;
      const x0 = Math.floor(fx), z0 = Math.floor(fz);
      const tx = fx - x0, tz = fz - z0;
      const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
      const at = (i: number, j: number) => lattice[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
      const a = at(x0, z0) + (at(x0 + 1, z0) - at(x0, z0)) * sx;
      const b = at(x0, z0 + 1) + (at(x0 + 1, z0 + 1) - at(x0, z0 + 1)) * sx;
      return a + (b - a) * sz;
    };
  };
  // Cumulus a few hundred metres to 2 km across (8 cells over 16 km), finer puffs on top; a slow 4-cell swell so
  // some parts of the sky are cloudier than others. The warp breaks up the lattice's grid look.
  const warpA = octave(6, 11), warpB = octave(6, 23);
  const oct = [8, 16, 32, 64, 128].map((c, i) => octave(c, 101 + i * 37));
  const amp = [1, 0.55, 0.3, 0.16, 0.08];
  const swell = octave(4, 7);
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const wx = x + (warpA(x, z) - 0.5) * 40, wz = z + (warpB(x, z) - 0.5) * 40;
      let v = 0;
      for (let i = 0; i < oct.length; i++) v += amp[i] * oct[i]((wx + n) % n, (wz + n) % n);
      values[z * n + x] = v + swell(x, z) * 0.9;
    }
  }
  // Rank-normalise: a value of r means a share r of the map is lower. Then a cover c clouds exactly a share c.
  const order = Array.from(values.keys()).sort((a, b) => values[a] - values[b]);
  const bytes = new Uint8Array(n * n * 4);
  order.forEach((k, rank) => {
    const v = Math.round((rank / (order.length - 1)) * 255);
    bytes[k * 4] = v; bytes[k * 4 + 1] = v; bytes[k * 4 + 2] = v; bytes[k * 4 + 3] = 255;
  });
  const tex = new THREE.DataTexture(bytes, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
