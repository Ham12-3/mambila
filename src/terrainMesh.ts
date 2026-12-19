// Terrain on the GPU: one draw call for the whole 13 km x 12 km area.
//
// - One grid tile (NODE_GRID x NODE_GRID quads, plus a skirt ring) is drawn once per quadtree node,
//   with the node's position and size as an instanced attribute. Leaf nodes are 640 m (10 m quads,
//   the data resolution); bigger nodes cover more ground with the same number of quads.
// - The vertex shader reads heights from heightField.ts (raw surface model and ground under the canopy)
//   and blends them by distance to the camera: lowered ground in the near band, raw canopy surface
//   beyond it (config.ts). Normals come from the same heights.
// - Skirts (an extra ring of vertices pulled down) hide cracks where detail levels meet.
// - Colour: the Sentinel-2 satellite image draped over the top; close up, real ground textures chosen
//   by land cover and tinted to the satellite colour (groundMaterials.ts).
import * as THREE from "three/webgpu";
import {
  attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, clamp, dFdx, dFdy, float, fract, luminance, max, min, mix, sqrt,
  Fn, If, mx_noise_float, normalize, smoothstep, texture, varying, vec2, vec3, vec4,
} from "three/tsl";
import {
  BURN_REGROWTH_LIFT, BURN_REGROWTH_MIX, GULLY_TINT, TRACK_SPACING_M, TRACK_STRENGTH, TRACK_TINT, TRACK_WIDTH_M, ROCK_COLOUR, SCAR_COLOUR, GRASS_GREEN_CHROMA, MID_DETAIL_STRENGTH, GRASS_SIDE_FROM, GRASS_SIDE_MAX, GRASS_SIDE_TO, LOD_SPLIT_FACTOR, NODE_GRID,
} from "./config";
import { grassChroma, type GroundMaterials } from "./groundMaterials";
import type { HeightField } from "./heightField";
import type { TerrainData } from "./terrainData";

const LEAF_SIZE_M = 640;
const MAX_NODES = 2048;

// TSL node graphs are built from plain functions; @types/three's node types are too narrow for this.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

export interface TerrainMesh {
  mesh: THREE.Mesh;
  /** Pick the quadtree nodes to draw for this camera. Call once per frame before rendering. */
  update(camera: THREE.Camera): void;
  /** Nodes drawn last frame. */
  readonly nodeCount: number;
}

export function createTerrainMesh(
  data: TerrainData, heights: HeightField, satellite: THREE.Texture, ground: GroundMaterials, trees = true,
): TerrainMesh {
  const { info } = data;
  const mpp = info.metres_per_pixel;
  const extent = new THREE.Vector2(info.width_m, info.height_m);

  // --- vertex stage ---
  const node: N = attribute("nodeRect", "vec3"); // x0, z0, size
  const skirt: N = attribute("skirt", "float");
  const local: N = attribute("position", "vec3"); // (u, 0, v) in [0, 1]
  const cell: N = node.z.div(NODE_GRID);
  // Vertices sit on data-cell centres (half a cell in from the corners), so the drawn ground passes through
  // each cell's own height: a one-cell-wide stream channel is not averaged away with its banks.
  const xz: N = clamp(node.xy.add(local.xz.mul(node.z)).add(mpp / 2), vec2(0, 0), vec2(extent.x, extent.y));

  const hc = heights.sample(xz);
  const w = heights.nearWeight(xz, hc.x);
  const height = (h: N): N => mix(h.x, h.y, w);
  const y = height(hc).sub(skirt.mul(cell.mul(2).add(5)));

  // Normal from central differences, one quad apart (never finer than the data).
  const step: N = max(cell, mpp);
  const hL = height(heights.sample(xz.sub(vec2(step, 0))));
  const hR = height(heights.sample(xz.add(vec2(step, 0))));
  const hN = height(heights.sample(xz.sub(vec2(0, step))));
  const hS = height(heights.sample(xz.add(vec2(0, step))));
  const normalW = normalize(vec3(hL.sub(hR), step.mul(2), hN.sub(hS)));

  const material = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  material.positionNode = vec3(xz.x, y, xz.y);
  const vNormal: N = varying(normalW, "vTerrainNormal");
  const vWorld: N = varying(vec3(xz.x, y, xz.y), "vTerrainWorld");
  const vUv = varying(xz.div(vec2(extent.x, extent.y)), "vTerrainUv");
  // How far the trees have grown in (forest.ts) across the near band's edge.
  const vNear: N = varying(w, "vTerrainNear");
  const shaded = ground.shade(vWorld, texture(satellite, vUv).rgb, normalize(vNormal));
  // Sky light under the canopy (per vertex is enough); the sun's shadows come from the lights (sky.ts).
  if (trees) material.aoNode = varying(heights.canopyAO(vec3(xz.x, y, xz.y)), "vTerrainAO");
  material.normalNode = normalize(cameraViewMatrix.mul(vec4(shaded.normal, 0)).xyz);
  // Beyond the near band the raw surface is the forest. Give it a crown-sized mottle so it reads as
  // treetops like the placed trees do, not a smooth sheet (otherwise the line where trees stop shows).
  // Mipmaps average the mottle to 1 far away, so the satellite colour is unchanged there.
  const far: N = float(1).sub(vNear);
  const forestHere: N = ground.forestAt(vec2(vWorld.x, vWorld.z));
  const mottle: N = texture(canopyMottle(), vec2(vWorld.x, vWorld.z).div(MOTTLE_TILE_M)).r.mul(2);
  // Dry grass seen from the side shows its straw blades, not the red soil between them that the satellite
  // sees from above (config.ts: GRASS_BLADE_CHROMA). Grass share, burn and the hue patches are worked out
  // per pixel: as per-vertex varyings they came out empty near the camera.
  // The view ray: from the camera for perspective, the camera's own axis for the map view (orthographic).
  const xzPx: N = vec2(vWorld.x, vWorld.z);
  const grassHere: N = ground.grassAt(xzPx), burntHere: N = ground.burnt(xzPx);
  // Rock, gullies and red soil (terrainFeatures.ts, realism plan C2-C3), not in the map view (it must match the
  // satellite image). Grass does not turn straw where the ground is rock or bare soil.
  const notMap: N = float(1).sub((cameraProjectionMatrix as N).element(3).w);
  const rockW: N = shaded.rock.mul(notMap), gullyW: N = shaded.gully.mul(notMap), scarW: N = shaded.scar.mul(notMap);
  const vGrass: N = grassHere.mul(float(1).sub(burntHere)).mul(float(1).sub(min(rockW.add(scarW), 1)));
  const vBurnt: N = grassHere.mul(burntHere);
  const vChroma: N = grassChroma(xzPx);
  const ortho: N = (cameraProjectionMatrix as N).element(3).w;
  const toCamera: N = normalize(mix(cameraPosition.sub(vWorld), (cameraWorldMatrix as N).element(2).xyz, ortho));
  const sideView: N = smoothstep(GRASS_SIDE_FROM, GRASS_SIDE_TO, normalize(vNormal).dot(toCamera));
  const lum: N = luminance(shaded.color);
  const dry: N = mix(shaded.color, vChroma.mul(lum), vGrass.mul(sideView).mul(GRASS_SIDE_MAX));
  // Burn scars from the side: partly regrown, lighter and greener than the dark scar seen from above.
  const regrown: N = vec3(...GRASS_GREEN_CHROMA).mul(lum).mul(BURN_REGROWTH_LIFT);
  const grassy: N = mix(dry, regrown, vBurnt.mul(sideView).mul(BURN_REGROWTH_MIX));
  // Mid-distance ground detail (realism plan D1): past the close-up textures the satellite's 10 m pixels leave
  // open slopes smooth. Procedural patches (tens to a hundred metres) and tussock speckle (a metre or two) vary the
  // brightness of grass ground around 1, each band fading out before it is finer than a pixel, so the average
  // colour stays the satellite's. Off in the map view.
  const dX: N = dFdx(xzPx), dY: N = dFdy(xzPx);
  const footprint: N = max(dX.length(), dY.length());
  const distPx: N = vWorld.sub(cameraPosition).length();
  const midWeight: N = grassHere.mul(smoothstep(30, 70, distPx)).mul(float(1).sub(smoothstep(6000, 9000, distPx)))
    .mul(float(1).sub(ortho)).mul(MID_DETAIL_STRENGTH);
  // In branches: no work off the grass, and a band finer than a pixel is not worked out at all.
  const midDetail: N = Fn(() => {
    const acc: N = float(0).toVar();
    If(midWeight.greaterThan(0.002), () => {
      ([[140, 0.45, 1.3], [45, 0.5, 3.1], [14, 0.4, 7.7], [4.5, 0.35, 11.3], [1.6, 0.3, 19.9]] as const).forEach(([period, amp, off]) => {
        let keep: N = float(1).sub(smoothstep(0.2, 0.5, footprint.div(period)));
        // The finest speckle only past the grass layers (grass.ts), which already give it nearer.
        if (period < 2) keep = keep.mul(smoothstep(150, 200, distPx));
        If(keep.greaterThan(0.001), () => {
          acc.addAssign(mx_noise_float(xzPx.div(period).add(vec2(off, off * 0.37))).mul(amp * 1).mul(keep));
        });
      });
    });
    return float(1).add(acc.mul(midWeight));
  })();
  const plain: N = grassy.mul(midDetail).mul(mix(float(1), mottle, forestHere.mul(far).mul(MOTTLE_STRENGTH)));
  // Gullies hold water longer: darker, greener grass along them. Red soil and grey rock take their own colours, with
  // a little grain (rock in streaks along the contour, as layered outcrops weather); colours are GUESSES from the
  // two photos (reference/photos/04-grassland-ridges/ -03, -04).
  const sited: N = Fn(() => {
    const c: N = plain.mul(mix(vec3(1, 1, 1), vec3(...GULLY_TINT), gullyW)).toVar();
    If(rockW.add(scarW).greaterThan(0.004), () => {
      const n1: N = mx_noise_float(xzPx.div(2.3)).mul(0.5).add(mx_noise_float(xzPx.div(0.7).add(vec2(5.1, 9.3))).mul(0.25));
      const streak: N = mx_noise_float(vec2(xzPx.x.add(xzPx.y).div(9), vWorld.y.div(0.9))).mul(0.35);
      c.assign(mix(c, vec3(...SCAR_COLOUR).mul(n1.mul(0.5).add(1)), scarW));
      // Rock breaks through the grass in outcrops a few metres across, not as an even sheet; darker in the cracks.
      const outcrop: N = smoothstep(-0.15, 0.25, mx_noise_float(xzPx.div(7).add(vec2(3.3, 8.1))).add(rockW.sub(0.5)));
      const crack: N = smoothstep(0.0, 0.12, mx_noise_float(xzPx.div(1.1).add(vec2(9.7, 1.3))).abs());
      const rockCol: N = vec3(...ROCK_COLOUR).mul(n1.add(streak).add(1)).mul(mix(0.55, 1, crack));
      c.assign(mix(c, rockCol, smoothstep(0.1, 0.6, rockW).mul(outcrop)));
    });
    return c;
  })();
  // Cattle tracks (realism plan D2, terracettes): narrow level steps worn along the contours of steep grass slopes,
  // as on the slopes below the forest in the 2012 Ngel Nyaki photo: lines of constant height, a little wavy, broken,
  // on some slopes only, fading out where they would be finer than a pixel. Not in the map view.
  const nUp: N = normalize(vNormal).y;
  const tanSlope: N = sqrt(max(float(1).sub(nUp.mul(nUp)), 0)).div(max(nUp, 0.2));
  const steepness: N = smoothstep(Math.cos((8 * Math.PI) / 180), Math.cos((15 * Math.PI) / 180), nUp)
    .mul(float(1).sub(smoothstep(Math.cos((36 * Math.PI) / 180), Math.cos((44 * Math.PI) / 180), nUp)));
  // Line width from the height's own screen derivative (taken outside any branch: WGSL needs uniform control flow);
  // the noise that bends the lines is too slow to change it. The noise itself only where tracks can show.
  const tfw: N = dFdx(vWorld.y).abs().add(dFdy(vWorld.y).abs()).div(TRACK_SPACING_M);
  const tWeight: N = steepness.mul(float(1).sub(smoothstep(0.25, 0.5, tfw))).mul(vGrass).mul(notMap).mul(TRACK_STRENGTH);
  material.colorNode = Fn(() => {
    const c: N = sited.toVar();
    If(tWeight.greaterThan(0.002), () => {
      const tv: N = vWorld.y.div(TRACK_SPACING_M).add(mx_noise_float(xzPx.div(35)).mul(0.6));
      const tline: N = float(1).sub(smoothstep(0, tfw.add(0.001), min(fract(tv), float(1).sub(fract(tv))).sub(tanSlope.mul(TRACK_WIDTH_M / TRACK_SPACING_M / 2))));
      const tracks: N = tline.mul(tWeight)
        .mul(smoothstep(-0.25, 0.1, mx_noise_float(xzPx.div(150).add(vec2(41.3, 7.7)))))
        .mul(smoothstep(-0.3, 0.1, mx_noise_float(vec2(xzPx.x.add(xzPx.y).div(9), tv.mul(1.7)))));
      c.assign(mix(c, c.mul(vec3(...TRACK_TINT)), tracks));
    });
    return c;
  })();

  // --- geometry: one tile with a skirt ring ---
  const geometry = new THREE.InstancedBufferGeometry();
  const side = NODE_GRID + 3; // grid vertices plus one skirt vertex on each side
  const pos = new Float32Array(side * side * 3), skirtArr = new Float32Array(side * side), nrm = new Float32Array(side * side * 3);
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const k = j * side + i;
      const gi = Math.min(Math.max(i - 1, 0), NODE_GRID), gj = Math.min(Math.max(j - 1, 0), NODE_GRID);
      pos[k * 3] = gi / NODE_GRID; pos[k * 3 + 2] = gj / NODE_GRID;
      skirtArr[k] = i === 0 || j === 0 || i === side - 1 || j === side - 1 ? 1 : 0;
      nrm[k * 3 + 1] = 1;
    }
  }
  const index: number[] = [];
  for (let j = 0; j < side - 1; j++) {
    for (let i = 0; i < side - 1; i++) {
      const a = j * side + i, b = a + 1, c = a + side, d = c + 1;
      index.push(a, c, b, b, c, d); // counter-clockwise seen from above
    }
  }
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(nrm, 3)); // unused, keeps three.js happy
  geometry.setAttribute("skirt", new THREE.BufferAttribute(skirtArr, 1));
  const rects = new Float32Array(MAX_NODES * 3);
  const rectAttr = new THREE.InstancedBufferAttribute(rects, 3);
  rectAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("nodeRect", rectAttr);
  geometry.instanceCount = 0;

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; // the quadtree culls nodes itself
  mesh.receiveShadow = true;
  mesh.name = "terrain";

  // --- quadtree ---
  // Root covers a power-of-two square from the north-west corner; nodes outside the data are skipped.
  let rootSize = LEAF_SIZE_M;
  while (rootSize < Math.max(info.width_m, info.height_m)) rootSize *= 2;
  const bounds = buildHeightBounds(data, LEAF_SIZE_M, rootSize);

  const frustum = new THREE.Frustum(), projView = new THREE.Matrix4();
  const box = new THREE.Box3(), camPos = new THREE.Vector3();
  let count = 0;

  const visit = (x0: number, z0: number, size: number): void => {
    if (x0 >= info.width_m || z0 >= info.height_m || count >= MAX_NODES) return;
    const [lo, hi] = bounds.get(x0, z0, size);
    // Skirts hang below the lowest point; heights can only be lowered, never raised.
    box.min.set(x0, lo - size / NODE_GRID * 2 - 5, z0);
    box.max.set(Math.min(x0 + size, info.width_m), hi, Math.min(z0 + size, info.height_m));
    if (!frustum.intersectsBox(box)) return;
    if (size > LEAF_SIZE_M && box.distanceToPoint(camPos) < size * LOD_SPLIT_FACTOR) {
      const h = size / 2;
      visit(x0, z0, h); visit(x0 + h, z0, h); visit(x0, z0 + h, h); visit(x0 + h, z0 + h, h);
      return;
    }
    rects[count * 3] = x0; rects[count * 3 + 1] = z0; rects[count * 3 + 2] = size;
    count++;
  };

  return {
    mesh,
    get nodeCount() { return count; },
    update(camera) {
      camera.updateMatrixWorld();
      projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projView, camera.coordinateSystem);
      camera.getWorldPosition(camPos);
      count = 0;
      visit(0, 0, rootSize);
      geometry.instanceCount = count;
      rectAttr.clearUpdateRanges();
      rectAttr.addUpdateRange(0, count * 3);
      rectAttr.needsUpdate = true;
    },
  };
}

/** Min and max height inside every quadtree node, for culling. */
function buildHeightBounds(data: TerrainData, leaf: number, root: number) {
  const { info } = data;
  const W = info.width_px, H = info.height_px, mpp = info.metres_per_pixel;
  const levels: { n: number; lo: Float32Array; hi: Float32Array }[] = [];
  // Level 0: leaves, from the pixels (one pixel of margin for bilinear and normals).
  let n = root / leaf;
  let lo = new Float32Array(n * n).fill(Infinity), hi = new Float32Array(n * n).fill(-Infinity);
  const pxPerLeaf = leaf / mpp;
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = z * W + x;
      const lx0 = Math.floor((x - 1) / pxPerLeaf), lx1 = Math.floor((x + 1) / pxPerLeaf);
      const lz0 = Math.floor((z - 1) / pxPerLeaf), lz1 = Math.floor((z + 1) / pxPerLeaf);
      for (let lz = Math.max(lz0, 0); lz <= Math.min(lz1, n - 1); lz++) {
        for (let lx = Math.max(lx0, 0); lx <= Math.min(lx1, n - 1); lx++) {
          const k = lz * n + lx;
          if (data.ground[i] < lo[k]) lo[k] = data.ground[i];
          if (data.raw[i] > hi[k]) hi[k] = data.raw[i];
        }
      }
    }
  }
  levels.push({ n, lo, hi });
  while (n > 1) {
    const m = n / 2, plo = new Float32Array(m * m), phi = new Float32Array(m * m);
    for (let z = 0; z < m; z++) {
      for (let x = 0; x < m; x++) {
        const c = [(2 * z) * n + 2 * x, (2 * z) * n + 2 * x + 1, (2 * z + 1) * n + 2 * x, (2 * z + 1) * n + 2 * x + 1];
        plo[z * m + x] = Math.min(...c.map((k) => lo[k]));
        phi[z * m + x] = Math.max(...c.map((k) => hi[k]));
      }
    }
    levels.push({ n: m, lo: plo, hi: phi });
    n = m; lo = plo; hi = phi;
  }
  return {
    get(x0: number, z0: number, size: number): [number, number] {
      const level = levels[Math.round(Math.log2(size / leaf))];
      const k = Math.floor(z0 / size) * level.n + Math.floor(x0 / size);
      const l = level.lo[k], h = level.hi[k];
      return Number.isFinite(l) ? [l, h] : [0, 0];
    },
  };
}

/** Size of one tile of the canopy mottle (metres), and how strong it is. */
const MOTTLE_TILE_M = 120;
const MOTTLE_STRENGTH = 0.9;

let mottleTexture: THREE.DataTexture | null = null;
/**
 * A tileable pattern of round, lit crowns with dark gaps (about 9 m apart), stored as half its brightness
 * so the shader's x2 gives a mean of exactly 1.
 */
function canopyMottle(): THREE.DataTexture {
  if (mottleTexture) return mottleTexture;
  const N = 256, CELLS = 13; // 120 m / 13 = 9.2 m crowns
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pts: number[] = [];
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) pts.push(i + 0.15 + rnd() * 0.7, j + 0.15 + rnd() * 0.7, 0.7 + rnd() * 0.6);
  const val = new Float32Array(N * N);
  let sum = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const px = (x + 0.5) / N * CELLS, py = (y + 0.5) / N * CELLS;
      let best = 9, bright = 1, lit = 0;
      const ci = Math.floor(px), cj = Math.floor(py);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const i = (ci + di + CELLS) % CELLS, j = (cj + dj + CELLS) % CELLS, k = (j * CELLS + i) * 3;
          const qx = pts[k] + (ci + di - ((ci + di + CELLS) % CELLS)), qy = pts[k + 1] + (cj + dj - ((cj + dj + CELLS) % CELLS));
          const d = Math.hypot(px - qx, py - qy);
          if (d < best) { best = d; bright = pts[k + 2]; lit = (qy - py) * 0.6 - (px - qx) * 0.3; }
        }
      }
      // Domed crown: brighter on the sunny side, dark in the gaps between crowns.
      const v = bright * (1 - 0.75 * Math.min(best / 0.7, 1) ** 2) * (1 + lit * 0.5);
      val[y * N + x] = Math.max(v, 0.05);
      sum += val[y * N + x];
    }
  }
  const mean = sum / (N * N);
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const b = Math.min(255, Math.round((val[i] / mean) * 0.5 * 255));
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = b; data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  mottleTexture = tex;
  return tex;
}
