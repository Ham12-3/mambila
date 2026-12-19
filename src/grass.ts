// Dry-season grass (phase 3b): tussocks of GPU blades near the camera.
//
// Three layers, each one draw call: full tussocks out to GRASS_NEAR_M, simpler tussocks (fewer, wider
// blades) out to GRASS_MID_M, a few wide blades out to GRASS_FAR_M. Beyond that the ground textures.
//
// Every tussock is one instance on a grid that follows the camera. The vertex shader works out, from a
// hash of the grid cell, where the tussock stands, whether it is there at all (land cover, clumping
// noise), how tall it is (shorter regrowth where the satellite burn ratio says burnt), its colour and
// its sway. Nothing per tussock lives on the CPU, so moving the camera costs nothing.
//
// Colour: each tussock takes the satellite colour's brightness under it with the straw hue of blades seen
// from the side (groundMaterials.ts: bladeColour), varied a little (straw to red-brown), so from the
// middle distance the grass has the same average colour as the ground beyond it.
import * as THREE from "three/webgpu";
import {
  attribute, cameraPosition, cameraViewMatrix, cos, float, hash, instanceIndex, luminance, mix, normalize, pow, select,
  sin, smoothstep, texture, uniform, varying, vec2, vec3, vec4,
} from "three/tsl";
import {
  SPOROBOLUS_HEIGHT_SCALE, TALL_GRASS_HEAD_CHROMA, TALL_GRASS_HEIGHT_M, TALL_GRASS_NEAR_BOOST, TALL_GRASS_PATCH_M, TALL_GRASS_SHARE,
  GRASS_WET_HEADS, GRASS_WET_HEIGHT_SCALE, GRASS_FAR_M, GRASS_FAR_SPACING_M, GRASS_GREEN_CHROMA, GRASS_SEED_CHROMA, GRASS_SIDE_MAX, GRASS_HEIGHT_MAX_M, GRASS_HEIGHT_MIN_M, GRASS_MID_M, GRASS_MID_SPACING_M, GRASS_NEAR_M, GRASS_NEAR_SPACING_M,
} from "./config";
import { WET } from "./season";
import { grassChroma, type GroundMaterials } from "./groundMaterials";
import type { HeightField } from "./heightField";
import { boxBlur, type TerrainData } from "./terrainData";
import { wind } from "./wind";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** Grass density per land-cover class (landcover.json). The prompt: grass on grass, thinner on shrub. */
const CLASS_DENSITY: Record<number, number> = { 30: 1, 20: 0.5, 90: 0.7 };

export interface Grass {
  meshes: THREE.Mesh[];
  /** Move the grids with the camera. Call once per frame. */
  update(camera: THREE.Camera): void;
}

export function createGrass(
  data: TerrainData, heights: HeightField, ground: GroundMaterials, satellite: THREE.Texture,
): Grass {
  const density = buildDensity(data);
  const noise = buildNoise(256);
  const extent = vec2(data.info.width_m, data.info.height_m);

  const layers = [
    makeLayer({
      name: "grass-near", spacing: GRASS_NEAR_SPACING_M, outer: GRASS_NEAR_M, inner: 0,
      geometry: buildTussock({ blades: 26, segments: 3, width: 0.032, seed: 1 }),
    }),
    makeLayer({
      name: "grass-mid", spacing: GRASS_MID_SPACING_M, outer: GRASS_MID_M, inner: GRASS_NEAR_M,
      geometry: buildTussock({ blades: 12, segments: 2, width: 0.065, seed: 2 }),
    }),
    // Far field (realism plan E3): a few wide blades per tussock, wider apart and spread wider, so the grass
    // keeps its texture and its sway into the middle distance instead of ending at GRASS_MID_M.
    makeLayer({
      name: "grass-far", spacing: GRASS_FAR_SPACING_M, outer: GRASS_FAR_M, inner: GRASS_MID_M, spreadScale: 2,
      geometry: buildTussock({ blades: 5, segments: 1, width: 0.22, seed: 3 }),
    }),
  ];

  function makeLayer(o: {
    name: string; spacing: number; outer: number; inner: number; geometry: THREE.BufferGeometry; spreadScale?: number;
  }) {
    const n = Math.ceil((2 * o.outer) / o.spacing) + 1;
    const originCell = uniform(new THREE.Vector2());
    const fadeBand = Math.max(3, o.outer * 0.15);

    // --- per tussock (the same for every vertex of one instance) ---
    const cell: N = originCell.add(vec2(instanceIndex.mod(n).toFloat(), instanceIndex.div(n).toFloat()));
    const seed: N = cell.x.toUint().add(cell.y.toUint().mul(32768)).mul(8);
    const h = (k: number): N => hash(seed.add(k));
    // Each tussock may stray most of a cell beyond its own (realism plan E1), so no rows show.
    const p: N = cell.add(0.5).add(vec2(h(0), h(1)).sub(0.5).mul(1.7)).mul(o.spacing);
    const baseY: N = heights.surface(p);
    const dist: N = vec3(p.x, baseY, p.y).sub(cameraPosition).length();
    const uvMap: N = p.div(extent);

    const densityWet: N = texture(density, uvMap).level(float(0));
    const grassDensity: N = densityWet.r.mul(float(1).sub(smoothstep(0.4, 0.5, densityWet.g)));
    const clump: N = texture(noise, p.div(13)).level(float(0)).r.mul(0.65)
      .add(texture(noise, p.div(4.3)).level(float(0)).r.mul(0.35));
    // Clumped (realism plan E1): tussocks gather in patches, bigger there, with gaps of bare ground between.
    const patchy: N = smoothstep(0.3, 0.62, clump);
    const inside: N = p.x.greaterThan(0).and(p.y.greaterThan(0)).and(p.x.lessThan(extent.x)).and(p.y.lessThan(extent.y));
    const present: N = inside.and(h(2).lessThan(grassDensity.mul(mix(0.2, 1, patchy))));
    const burnt: N = ground.burnt(p);
    // Hyparrhenia rufa patches (config.ts): big soft patches, more of them near the forest (density map: B).
    const big: N = texture(noise, p.div(TALL_GRASS_PATCH_M)).level(float(0)).r.mul(0.7)
      .add(texture(noise, p.div(TALL_GRASS_PATCH_M * 0.37)).level(float(0)).r.mul(0.3));
    const near: N = densityWet.b;
    const tallCut: N = float(1 - TALL_GRASS_SHARE).sub(near.mul(TALL_GRASS_NEAR_BOOST));
    const tall: N = smoothstep(tallCut, tallCut.add(0.08), big).mul(float(1).sub(smoothstep(0.2, 0.5, burnt)));
    let fade: N = float(1).sub(smoothstep(o.outer - fadeBand, o.outer, dist));
    if (o.inner > 0) fade = fade.mul(smoothstep(o.inner - 3, o.inner, dist));
    // Sporobolus: the ordinary tussock, a little shorter (grazed). Hyparrhenia: tall, in its patches.
    const season = WET ? GRASS_WET_HEIGHT_SCALE : 1;
    const shortH: N = mix(GRASS_HEIGHT_MIN_M, GRASS_HEIGHT_MAX_M, h(3)).mul(mix(0.6, 1.3, patchy)).mul(SPOROBOLUS_HEIGHT_SCALE * season);
    const tallH: N = mix(TALL_GRASS_HEIGHT_M[0], TALL_GRASS_HEIGHT_M[1], h(3)).mul(season);
    const height: N = mix(shortH, tallH, tall)
      .mul(mix(1, 0.25, burnt)).mul(fade).mul(select(present, 1, 0));

    // --- per vertex ---
    const local: N = attribute("position", "vec3"); // y: 0 at the base, 1 at a full-height tip
    const t: N = attribute("bladeT", "float");
    const yaw: N = h(4).mul(Math.PI * 2);
    const cy: N = cos(yaw), sy: N = sin(yaw);
    // Tall Hyparrhenia stems rise more upright than they spread (photos: clump-hawaii-US, tussocks-gladstone-AU).
    const spread: N = height.mul(mix(0.9, 0.45, tall)).add(0.4).mul(mix(0.8, 1.2, h(5))).mul(mix(0.85, 1.3, patchy)).mul(o.spreadScale ?? 1);
    const lx: N = local.x.mul(spread), lz: N = local.z.mul(spread);
    const phase: N = p.dot(wind.direction).mul(0.35).add(h(6).mul(6.28));
    const gust: N = sin(wind.time.mul(1.7).add(phase)).mul(0.35).add(sin(wind.time.mul(4.1).add(phase.mul(1.7))).mul(0.12)).add(0.25);
    const sway: N = wind.direction.mul(wind.strength.mul(t.mul(t)).mul(height).mul(gust).mul(wind.gust(p).mul(1.6)));
    const world: N = vec3(
      p.x.add(lx.mul(cy).sub(lz.mul(sy))).add(sway.x),
      baseY.sub(0.03).add(local.y.mul(height)),
      p.y.add(lx.mul(sy).add(lz.mul(cy))).add(sway.y),
    );

    // Normal: the blade's own, turned to face the camera, then bent towards up so thin blades are not
    // lit like vertical walls (they are a mass of leaves, not single planes).
    const ln: N = attribute("normal", "vec3");
    const bladeN: N = vec3(ln.x.mul(cy).sub(ln.z.mul(sy)), ln.y, ln.x.mul(sy).add(ln.z.mul(cy)));
    const facing: N = select(bladeN.dot(cameraPosition.sub(world)).lessThan(0), bladeN.negate(), bladeN);
    const normalW: N = normalize(mix(facing, vec3(0, 1, 0), 0.65));

    // Colour: satellite colour under the tussock, varied per tussock; darker at the base, paler tips.
    const sat: N = texture(satellite, uvMap).level(float(0)).rgb;
    const tint: N = mix(vec3(1.06, 1.0, 0.92), vec3(1.0, 0.9, 0.88), h(7)).mul(mix(0.82, 1.2, h(8)));
    const regrowth: N = vec3(0.75, 1.15, 0.55); // fresh shoots after a fire are greener
    const tipShade: N = mix(0.62, 1.35, pow(t, 0.8));
    // Gold blades with the ground's green patches; greener at the base, pale gold seed heads on most tips.
    const lum: N = luminance(sat);
    const base0: N = mix(grassChroma(p), vec3(...GRASS_GREEN_CHROMA), float(1).sub(smoothstep(0.0, 0.45, t)).mul(0.5));
    // Hyparrhenia stands read red-brown overall in the dry season (tall-stand-hawaii-US, dry-stand-sainte-anne-RE).
    const base: N = WET ? base0 : mix(base0, vec3(...TALL_GRASS_HEAD_CHROMA), tall.mul(0.3)); // green in the rains
    // Heads: Sporobolus pale narrow spikes on most tussocks; Hyparrhenia rusty red on nearly all, lower down the stem.
    const headCol: N = mix(vec3(...GRASS_SEED_CHROMA).mul(1.2), vec3(...TALL_GRASS_HEAD_CHROMA), tall);
    const headFrom: N = mix(0.72, 0.5, tall);
    const headAmt: N = select(h(9).lessThan(mix(0.65, 0.9, tall).mul(WET ? GRASS_WET_HEADS : 1)), 0.8, 0);
    const blade: N = mix(base, headCol, smoothstep(headFrom, headFrom.add(0.23), t).mul(headAmt));
    // Some red-brown kept, as on the ground beyond (GRASS_SIDE_MAX), so the tussocks match it.
    const colour: N = mix(sat, blade.mul(lum), GRASS_SIDE_MAX).mul(tint).mul(mix(vec3(1, 1, 1), regrowth, burnt.mul(0.6))).mul(tipShade).mul(GRASS_BRIGHTNESS);

    const material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
    material.positionNode = world;
    const vNormal: N = varying(normalW, `v${o.name.replace("-", "_")}N`);
    const vColour: N = varying(colour, `v${o.name.replace("-", "_")}C`);
    material.normalNode = normalize(cameraViewMatrix.mul(vec4(vNormal, 0)).xyz);
    material.colorNode = vColour;

    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = o.geometry.index;
    for (const [k, a] of Object.entries(o.geometry.attributes)) geometry.setAttribute(k, a);
    geometry.instanceCount = n * n;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false; // placed in the shader
    mesh.name = o.name;
    mesh.receiveShadow = true;

    const forward = new THREE.Vector3();
    return {
      mesh,
      update(camera: THREE.Camera) {
        // Centre the grid ahead of the camera: little grass is needed behind it.
        camera.getWorldDirection(forward);
        forward.y = 0;
        if (forward.lengthSq() > 1e-6) forward.normalize();
        const cx = camera.position.x + forward.x * o.outer * 0.5, cz = camera.position.z + forward.z * o.outer * 0.5;
        originCell.value.set(Math.floor(cx / o.spacing) - (n >> 1), Math.floor(cz / o.spacing) - (n >> 1));
        // Cells must stay non-negative for the hash; the shader skips cells outside the map anyway.
        originCell.value.max(new THREE.Vector2(0, 0));
      },
    };
  }

  return {
    meshes: layers.map((l) => l.mesh),
    update(camera) {
      for (const l of layers) l.update(camera);
      // Under the canopy no grass beyond GRASS_MID_M can be seen: skip the far layer (its triangles count).
      const far = layers[layers.length - 1].mesh;
      far.visible = data.rawAt(camera.position.x, camera.position.z) - camera.position.y < 2;
    },
  };
}

/**
 * Blades lean outward from the tussock centre and are lit by a normal bent towards up, so they come out
 * darker than flat ground under the same sun. This lifts them so the grass and the ground beyond it
 * have the same average brightness (checked by eye in the captures).
 */
const GRASS_BRIGHTNESS = 1.1;

/** One tussock: blades rising from a small base, leaning outward, curving, tapering to a point. */
function buildTussock(o: { blades: number; segments: number; width: number; seed: number }): THREE.BufferGeometry {
  let s = o.seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const pos: number[] = [], nrm: number[] = [], bt: number[] = [], idx: number[] = [];
  for (let b = 0; b < o.blades; b++) {
    const a0 = rnd() * Math.PI * 2, r0 = 0.07 * Math.sqrt(rnd());
    const base = [Math.cos(a0) * r0, Math.sin(a0) * r0];
    const leanDir = a0 + (rnd() - 0.5) * 1.2;
    const lean = 0.2 + rnd() * 0.5; // sideways reach at the tip, as a fraction of height
    const hf = 0.55 + rnd() * 0.45; // this blade's height as a fraction of the tussock's
    const width = o.width * (0.7 + rnd() * 0.6);
    const dir = [Math.cos(leanDir), Math.sin(leanDir)];
    const side = [-dir[1], dir[0]]; // across the blade, horizontal
    const centre = (t: number) => {
      const out = lean * Math.pow(t, 1.6) * hf;
      return [base[0] + dir[0] * out, t * hf * (1 - 0.25 * lean * t), base[1] + dir[1] * out];
    };
    const first = pos.length / 3;
    for (let i = 0; i <= o.segments; i++) {
      const t = i / o.segments;
      const c = centre(t), c2 = centre(Math.min(t + 0.01, 1)), c1 = centre(Math.max(t - 0.01, 0));
      const tan = [c2[0] - c1[0], c2[1] - c1[1], c2[2] - c1[2]];
      // normal = side x tangent
      const nx = side[1] * tan[2] - 0 * tan[1], ny = 0 * tan[0] - side[0] * tan[2], nz = side[0] * tan[1] - side[1] * tan[0];
      const nl = Math.hypot(nx, ny, nz) || 1;
      const half = (width / 2) * Math.pow(1 - t, 0.7);
      if (i < o.segments) {
        for (const sgn of [-1, 1]) {
          pos.push(c[0] + side[0] * half * sgn, c[1], c[2] + side[1] * half * sgn);
          nrm.push(nx / nl, ny / nl, nz / nl);
          bt.push(t * hf);
        }
      } else {
        pos.push(c[0], c[1], c[2]);
        nrm.push(nx / nl, ny / nl, nz / nl);
        bt.push(hf);
      }
    }
    for (let i = 0; i < o.segments; i++) {
      const a = first + i * 2, b2 = a + 1;
      if (i < o.segments - 1) {
        const c = a + 2, d = a + 3;
        idx.push(a, b2, c, b2, d, c);
      } else {
        idx.push(a, b2, a + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("bladeT", new THREE.Float32BufferAttribute(bt, 1));
  g.setIndex(idx);
  return g;
}

/** R8 texture on the data grid: grass density from land cover. */
function buildDensity(data: TerrainData): THREE.DataTexture {
  const { width_px: W, height_px: H } = data.info;
  const px = new Uint8Array(W * H * 4);
  // No grass on wet stream banks (data.wet, from streams.ts).
  // G holds the wet value itself: a stream is narrower than one 10 m cell, so the shader also drops tussocks
  // where the filtered wet value is high (the water and about 2 m of bare bank either side).
  // B: nearness to forest over about 150 m (as forest.ts uses for single trees on grass), for the tall grass.
  const forest = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) forest[i] = data.classes[i] === 10 ? 1 : 0;
  const near = boxBlur(boxBlur(forest, W, H, 8), W, H, 8);
  for (let i = 0; i < W * H; i++) {
    px[i * 4] = Math.round((CLASS_DENSITY[data.classes[i]] ?? 0) * (1 - smoothWet(data.wet[i])) * (1 - data.bare[i]) * 255);
    px[i * 4 + 1] = Math.round(data.wet[i] * 255);
    px[i * 4 + 2] = Math.round(Math.min(1, near[i] * 3) * 255);
  }
  const tex = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = false; // row 0 is north, which is z = 0
  tex.needsUpdate = true;
  return tex;
}

/** Tiling value noise (random texels, smoothed by linear filtering) for clumping. */
function buildNoise(size: number): THREE.DataTexture {
  let s = 12345;
  const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const px = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) px[i * 4] = Math.floor(rnd() * 256);
  const tex = new THREE.DataTexture(px, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const smoothWet = (w: number) => { const t = Math.min(Math.max((w - 0.3) / 0.4, 0), 1); return t * t * (3 - 2 * t); };
