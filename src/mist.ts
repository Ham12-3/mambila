// Valley mist (realism plan O2): early in the morning, mist lies in the stream valleys and low ground, its top almost
// level like a lake's, so ridges and crowns stand out of it. Worked out from the heights: the mist's top is the ground
// smoothed over about MIST_SMOOTH_M, less MIST_BELOW_M; wherever the real surface (the forest canopy included) lies
// below that, there is mist, thicker the deeper. Drawn as one soft sheet at the mist's top, its opacity from the depth
// of mist beneath each point, with wispy edges drifting slowly. Strongest around dawn, gone by mid-morning; more in the
// wet season. Heights, times and density are GUESSES (no photo of the mist at Ngel Nyaki; the plateau is known for it).
import * as THREE from "three/webgpu";
import { attribute, cameraPosition, exp, float, max, mix, mx_noise_float, smoothstep, varying, vec2, vec3 } from "three/tsl";
import { MIST_BELOW_M, MIST_CELL_M, MIST_DEPTH_M, MIST_OPACITY, MIST_SMOOTH_M } from "./config";
import type { HeightField } from "./heightField";
import type { TerrainData } from "./terrainData";
import { wind } from "./wind";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** How much mist there is at this hour (0 none .. 1 full), by season. */
export function mistAmount(hour: number, wet: boolean): number {
  const s = (a: number, b: number, x: number) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  return s(4.8, 6.0, hour) * (1 - s(7.8, 9.0, hour)) * (wet ? 1 : 0.6); // gone before the default 9:30
}

export function createMist(data: TerrainData, heights: HeightField, amount: number): THREE.Mesh | null {
  if (amount <= 0.03) return null;
  const { width_px: W, height_px: H, metres_per_pixel: mpp, width_m: WM, height_m: HM } = data.info;
  // The mist's top: the canopy surface smoothed over MIST_SMOOTH_M, less MIST_BELOW_M.
  const r = Math.max(1, Math.round(MIST_SMOOTH_M / mpp / 2));
  const top = blur(blur(data.raw, W, H, r), W, H, r);
  const at = (a: Float32Array, x: number, z: number) =>
    a[Math.min(H - 1, Math.max(0, Math.floor(z / mpp))) * W + Math.min(W - 1, Math.max(0, Math.floor(x / mpp)))];

  // A grid at the mist's top; cells with no ground below it are left out.
  const nx = Math.ceil(WM / MIST_CELL_M) + 1, nz = Math.ceil(HM / MIST_CELL_M) + 1;
  const pos = new Float32Array(nx * nz * 3), depth = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = Math.min(i * MIST_CELL_M, WM), z = Math.min(j * MIST_CELL_M, HM), k = j * nx + i;
      const y = at(top, x, z) - MIST_BELOW_M;
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      depth[k] = y - at(data.raw, x, z);
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (Math.max(depth[a], depth[b], depth[c], depth[d]) <= 0) continue;
      idx.push(a, c, b, b, c, d); // counter-clockwise seen from above
    }
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nx * nz * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();

  const material = new THREE.MeshLambertNodeMaterial({ color: 0xf2f4f6 });
  material.name = "valley-mist";
  material.transparent = true;
  material.depthWrite = false;
  material.side = THREE.DoubleSide; // seen from below too, from inside a misty valley
  // A lumpy top, a few metres up and down, drifting with the wind.
  const raw: N = attribute("position", "vec3");
  const drift: N = vec2(wind.direction.x, wind.direction.y).mul(wind.time.mul(1.5));
  const lump: N = mx_noise_float(vec2(raw.x, raw.z).sub(drift).div(140)).mul(4);
  const world: N = vec3(raw.x, raw.y.add(lump), raw.z);
  material.positionNode = world;
  const vWorld: N = varying(world, "vMistWorld");
  // Depth of mist below this point: down to the drawn surface (canopy far off, the ground near the camera).
  const xz: N = vec2(vWorld.x, vWorld.z);
  const hs: N = heights.sample(xz);
  const surface: N = mix(hs.x, hs.y, heights.nearWeight(xz, hs.x));
  // Wisps: the edge moves in and out with a slow drifting noise, and the mist is patchy, thin in places.
  const wisp: N = mx_noise_float(xz.sub(drift).div(90)).mul(10).add(mx_noise_float(xz.sub(drift.mul(1.7)).div(23)).mul(4));
  const thick: N = max(vWorld.y.sub(surface).add(wisp).sub(4), 0);
  const patchy: N = smoothstep(-0.6, 0.5, mx_noise_float(xz.sub(drift.mul(0.6)).div(260).add(vec2(7.1, 3.3))));
  // Thin close to the camera, so walking into it does not show a sheet's edge.
  const near: N = smoothstep(15, 120, vWorld.sub(cameraPosition).length());
  material.opacityNode = float(1).sub(exp(thick.div(-MIST_DEPTH_M))).mul(MIST_OPACITY * amount).mul(near).mul(mix(0.35, 1, patchy));
  // Mist scatters the sky's light: a little glow of its own, so it stays paler than the dark ground at dawn.
  material.emissiveNode = vec3(0.06, 0.065, 0.07).mul(amount);
  // Billows: brighter and greyer in patches tens of metres across, so the top is not one flat sheet.
  material.colorNode = vec3(0.95, 0.96, 0.97).mul(mix(0.78, 1.05, smoothstep(-0.5, 0.5, mx_noise_float(xz.sub(drift).div(45)))));
  const mesh = new THREE.Mesh(g, material);
  mesh.name = "valley-mist";
  mesh.renderOrder = 3; // after the ground, trees and their far shadows
  return mesh;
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
