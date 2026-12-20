// Birds in the trees and butterflies near the camera (realism plan L2-L3, approved 2026-12-19). Two draw calls.
//
// Birds: the approved soundscape birds that live in the crowns, Red-eyed Dove (Streptopelia semitorquata),
// Tambourine Dove (Turtur tympanistria) and Variable Sunbird (Cinnyris venustus), seen in short flights from one crown
// to another near the forest and hidden in the leaves the rest of the time. The ground near the camera is cut into
// BIRD_CELL_M cells; a forest cell sends a bird across every 9-21 s, 2.5-4.5 s from a crown to another crown
// 25-60 m off along a shallow arc. Daytime only.
// Butterflies: four species recorded within 40 km of Ngel Nyaki (reference/species/): Citrus Swallowtail (Papilio
// demodocus) and Blue Diadem (Hypolimnas salmacis) at forest edges and farms, Fashion Commodore (Precis pelarga) and
// African Grass Blue (Zizeeria knysna) over the open grass, at their real sizes. Cells of BUTTERFLY_CELL_M near the
// camera may hold one, flitting round its spot 0.3-1.6 m above the ground; none in the forest's interior or on wet
// banks. Their wing patterns are drawn from the wing's UV (photos: the species folders), no textures.
// Everything is worked out from the clock (stopped at 0 in ?view captures), so the world stays put as you move.
// Densities, timings and flight paths are GUESSES.
import * as THREE from "three/webgpu";
import {
  abs, attribute, cameraViewMatrix, positionLocal, cos, float, instanceIndex, hash as tslHash, length, mix, normalize, select, sin,
  smoothstep, uniform, varying, vec2, vec3, vec4,
} from "three/tsl";
import { birdGeometry } from "./skyBirds";
import type { TerrainData } from "./terrainData";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

const FOREST = 10, SHRUB = 20, GRASS = 30, FARM = 40;
const BIRD_CELL_M = 40, BIRD_RANGE_M = 160, BIRD_MAX = 64;
const BUTTERFLY_CELL_M = 12, BUTTERFLY_RANGE_M = 48, BUTTERFLY_MAX = 96;
const BIRD_HOURS: [number, number] = [6, 18.5], BUTTERFLY_HOURS: [number, number] = [8, 17];

/** Birds: colour (linear), size (1 = the sky birds' dove, about 0.56 m across), flap rate (rad/s). */
const BIRDS = [
  { share: 0.45, colour: [0.2, 0.17, 0.15], scale: 1.0, flap: 34 }, // Red-eyed Dove: grey-brown
  { share: 0.3, colour: [0.22, 0.13, 0.08], scale: 0.72, flap: 40 }, // Tambourine Dove: brown back
  { share: 0.25, colour: [0.03, 0.06, 0.035], scale: 0.4, flap: 75 }, // Variable Sunbird: dark glossy green
];
/** Butterflies: wingspan (m), flap rate (rad/s), height band above the ground (m). */
const BUTTERFLIES = [
  { span: 0.1, flap: 55, low: 0.5, high: 1.6 }, // Papilio demodocus
  { span: 0.08, flap: 60, low: 0.4, high: 1.4 }, // Hypolimnas salmacis
  { span: 0.055, flap: 70, low: 0.3, high: 1.0 }, // Precis pelarga
  { span: 0.024, flap: 95, low: 0.15, high: 0.6 }, // Zizeeria knysna
];

/** Hash of three numbers, 0..1 (CPU only). */
const h3 = (a: number, b: number, c: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

export function createNearLife(data: TerrainData, hour: number) {
  const { width_px: W, height_px: H, metres_per_pixel: mpp, width_m, height_m } = data.info;
  const cell = (x: number, z: number) =>
    Math.min(H - 1, Math.max(0, Math.floor(z / mpp))) * W + Math.min(W - 1, Math.max(0, Math.floor(x / mpp)));
  const inside = (x: number, z: number) => x > 5 && z > 5 && x < width_m - 5 && z < height_m - 5;
  /** Share of forest round x, z within r metres (nine spot checks). */
  const forestNear = (x: number, z: number, r: number) => {
    let n = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (data.classes[cell(x + i * r, z + j * r)] === FOREST) n++;
    return n / 9;
  };
  const group = new THREE.Group();
  group.name = "near-life";
  const time = uniform(0);

  // ---- Birds in the trees ----
  const birdGeo = birdGeometry();
  const birdInfo = new THREE.InstancedBufferAttribute(new Float32Array(BIRD_MAX * 2), 2); // scale, flap rate
  birdInfo.setUsage(THREE.DynamicDrawUsage);
  birdGeo.setAttribute("birdInfo", birdInfo);
  const birdMat = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  birdMat.name = "tree-birds";
  {
    const info: N = attribute("birdInfo", "vec2");
    const wing: N = attribute("wing", "float");
    const ph: N = tslHash(instanceIndex).mul(6.28);
    // Instancing is applied before positionNode, so the flap is added in world metres, scaled to the bird.
    const flap: N = sin(time.mul(info.y).add(ph)).mul(wing).mul(0.2).mul(info.x);
    birdMat.positionNode = positionLocal.add(vec3(0, flap, 0));
  }
  const birds = new THREE.InstancedMesh(birdGeo, birdMat, BIRD_MAX);
  birds.name = "tree-birds";
  birds.frustumCulled = false;
  birds.count = 0;
  for (let i = 0; i < BIRD_MAX; i++) birds.setColorAt(i, new THREE.Color(1, 1, 1));
  group.add(birds);

  // ---- Butterflies ----
  // Two wing quads hinged on the body axis (local x forward): uv.x 0 at the body to 1 at the tip, uv.y 0 at the back
  // to 1 at the front; "side" is +1 for the left wing (+z), -1 for the right.
  const P: number[] = [], UV: number[] = [], SIDE: number[] = [], IDX: number[] = [];
  for (const s of [1, -1]) {
    const b = P.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(v - 0.5, 0, s * u); UV.push(u, v); SIDE.push(s); }
    IDX.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const wingGeo = new THREE.InstancedBufferGeometry();
  wingGeo.setIndex(IDX);
  wingGeo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  wingGeo.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
  wingGeo.setAttribute("side", new THREE.Float32BufferAttribute(SIDE, 1));
  const bPos = new THREE.InstancedBufferAttribute(new Float32Array(BUTTERFLY_MAX * 4), 4); // x, y, z, heading
  const bInfo = new THREE.InstancedBufferAttribute(new Float32Array(BUTTERFLY_MAX * 4), 4); // species, phase, span, flap
  bPos.setUsage(THREE.DynamicDrawUsage); bInfo.setUsage(THREE.DynamicDrawUsage);
  wingGeo.setAttribute("bPos", bPos);
  wingGeo.setAttribute("bInfo", bInfo);
  wingGeo.instanceCount = 0;
  const wingMat = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  wingMat.name = "butterflies";
  wingMat.alphaTest = 0.5;
  {
    const pos: N = attribute("bPos", "vec4"), info: N = attribute("bInfo", "vec4");
    const uvW: N = attribute("uv", "vec2"), side: N = attribute("side", "float");
    const species: N = info.x;
    // Wings beat between nearly flat and nearly closed above the back, each butterfly at its own rate and phase.
    const beat: N = sin(time.mul(info.w).add(info.y)).mul(0.5).add(0.5);
    const theta: N = mix(float(0.12), float(1.35), beat);
    const half: N = info.z.mul(0.5); // one wing's length
    const chord: N = info.z.mul(0.42);
    const r: N = uvW.x.mul(half);
    const lx: N = uvW.y.sub(0.5).mul(chord), ly: N = sin(theta).mul(r), lz: N = side.mul(cos(theta)).mul(r);
    const local: N = vec3(lx, ly, lz);
    const ny: N = cos(theta), nz: N = side.mul(sin(theta)).negate();
    const nLocal: N = vec3(float(0), ny, nz);
    const ch: N = cos(pos.w), sh: N = sin(pos.w);
    const toWorld = (v: N): N => vec3(v.x.mul(ch).sub(v.z.mul(sh)), v.y, v.x.mul(sh).add(v.z.mul(ch)));
    wingMat.positionNode = toWorld(local).add(pos.xyz);
    const nW: N = varying(toWorld(nLocal), "vWingN");
    wingMat.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    // Wing outline: a forewing reaching out and forward, a rounder hindwing behind (swallowtails with a short tail).
    const q: N = vec2(uvW.x, uvW.y);
    const fore: N = length(q.sub(vec2(0.48, 0.66)).div(vec2(0.55, 0.3)));
    const hind: N = length(q.sub(vec2(0.3, 0.3)).div(vec2(0.36, 0.3)));
    const tail: N = select(species.lessThan(0.5), length(q.sub(vec2(0.42, 0.05)).div(vec2(0.07, 0.12))), float(9));
    const shape: N = select(fore.lessThan(1).or(hind.lessThan(1)).or(tail.lessThan(1)), float(1), float(0));
    wingMat.opacityNode = shape.mul(select(uvW.x.lessThan(0.04), float(0), float(1)));
    // Patterns (photos). Swallowtail: black with a broken pale-yellow band and spots along the edge. Diadem: black
    // with a white band blued at its edges. Commodore: dark brown with an orange band. Grass blue: pale violet-blue
    // with a grey margin.
    const band = (a: number, b: number): N => smoothstep(a - 0.04, a + 0.02, uvW.x).mul(smoothstep(b + 0.04, b - 0.02, uvW.x));
    const edge: N = smoothstep(0.78, 0.9, min1(fore, hind));
    const spots: N = smoothstep(0.6, 0.4, abs(sin(uvW.y.mul(23)))).mul(smoothstep(0.7, 0.78, min1(fore, hind))).mul(smoothstep(0.95, 0.88, min1(fore, hind)));
    const breaks: N = smoothstep(0.15, 0.4, abs(sin(uvW.y.mul(13))));
    const swallow: N = mix(vec3(0.02, 0.02, 0.018), vec3(0.75, 0.66, 0.28), band(0.4, 0.62).mul(breaks).add(spots).clamp(0, 1));
    const diadem: N = mix(vec3(0.02, 0.02, 0.025), mix(vec3(0.85, 0.86, 0.88), vec3(0.35, 0.45, 0.8), smoothstep(0.06, 0.1, abs(uvW.x.sub(0.52)))), band(0.4, 0.64));
    const commodore: N = mix(vec3(0.06, 0.035, 0.02), vec3(0.9, 0.42, 0.06), band(0.4, 0.76).mul(float(1).sub(edge.mul(0.7))));
    const blue: N = mix(vec3(0.42, 0.36, 0.78), vec3(0.4, 0.38, 0.42), edge);
    wingMat.colorNode = select(species.lessThan(0.5), swallow, select(species.lessThan(1.5), diadem, select(species.lessThan(2.5), commodore, blue)));
  }
  const wings = new THREE.Mesh(wingGeo, wingMat);
  wings.name = "butterflies";
  wings.frustumCulled = false;
  group.add(wings);

  const birdsOn = hour >= BIRD_HOURS[0] && hour <= BIRD_HOURS[1];
  const flyOn = hour >= BUTTERFLY_HOURS[0] && hour <= BUTTERFLY_HOURS[1];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  /** A spot on a crown near x, z (forest round it), or null. */
  const crown = (x: number, z: number) => (inside(x, z) && data.classes[cell(x, z)] === FOREST && forestNear(x, z, 8) >= 0.6
    // A few metres over the leaves (inside a crown they would hide it): canopy trees stand 14-26 m (forest.ts), and
    // their crowns reach a little above the data's canopy surface.
    ? data.groundAt(x, z) + Math.max(data.rawAt(x, z) - data.groundAt(x, z), 22) + 7 : null);

  /** Where a butterfly is at time t (relative to its spot), for its heading too. */
  const flutter = (ph: number, t: number) => [
    3.5 * Math.sin(t * 0.45 + ph) + 1.5 * Math.sin(t * 1.3 + 2 * ph),
    3.5 * Math.cos(t * 0.37 + 3 * ph) + 1.5 * Math.sin(t * 1.7 + ph),
  ];

  return {
    group,
    update(camera: THREE.Camera, t: number) {
      time.value = t;
      const cx = camera.position.x, cz = camera.position.z;
      // Birds.
      let nb = 0;
      if (birdsOn) {
        const r = Math.ceil(BIRD_RANGE_M / BIRD_CELL_M);
        const ci = Math.floor(cx / BIRD_CELL_M), cj = Math.floor(cz / BIRD_CELL_M);
        for (let j = cj - r; j <= cj + r && nb < BIRD_MAX; j++) for (let i = ci - r; i <= ci + r && nb < BIRD_MAX; i++) {
          if (h3(i, j, 0.1) > 0.6) continue;
          const ox = (i + 0.2 + 0.6 * h3(i, j, 0.2)) * BIRD_CELL_M, oz = (j + 0.2 + 0.6 * h3(i, j, 0.3)) * BIRD_CELL_M;
          if (Math.hypot(ox - cx, oz - cz) > BIRD_RANGE_M || crown(ox, oz) === null) continue;
          const period = 9 + 12 * h3(i, j, 0.4), tc = t + h3(i, j, 0.5) * period, k = Math.floor(tc / period);
          const dur = 2.5 + 2 * h3(i, j, k + 0.6), u = tc - k * period;
          if (u > dur) continue;
          // This flight: from a crown in the cell to another crown 25-60 m off.
          const ax = ox + (h3(i, j, k + 0.7) - 0.5) * 20, az = oz + (h3(i, j, k + 0.8) - 0.5) * 20;
          const ay = crown(ax, az);
          if (ay === null) continue;
          let bx = 0, bz = 0, by: number | null = null;
          for (let tries = 0; tries < 4 && by === null; tries++) {
            const a = h3(i, j, k * 5 + tries) * Math.PI * 2, d = 25 + 35 * h3(j, i, k * 5 + tries);
            bx = ax + Math.cos(a) * d; bz = az + Math.sin(a) * d; by = crown(bx, bz);
          }
          if (by === null) continue;
          const s = u / dur, e = s * s * (3 - 2 * s) * 0.6 + s * 0.4;
          const dist = Math.hypot(bx - ax, bz - az);
          v.set(ax + (bx - ax) * e, ay + (by - ay) * e + Math.sin(Math.PI * e) * (1.5 + 0.06 * dist), az + (bz - az) * e);
          const sp = h3(i, j, 0.9), kind = sp < BIRDS[0].share ? 0 : sp < BIRDS[0].share + BIRDS[1].share ? 1 : 2;
          const b = BIRDS[kind];
          q.setFromAxisAngle(up, Math.atan2(-(bz - az), bx - ax));
          sc.setScalar(b.scale);
          m.compose(v, q, sc);
          birds.setMatrixAt(nb, m);
          birds.setColorAt(nb, col.setRGB(b.colour[0], b.colour[1], b.colour[2]));
          birdInfo.array[nb * 2] = b.scale; birdInfo.array[nb * 2 + 1] = b.flap;
          nb++;
        }
      }
      birds.count = nb;
      birds.visible = nb > 0;
      birds.instanceMatrix.needsUpdate = true;
      if (birds.instanceColor) birds.instanceColor.needsUpdate = true;
      birdInfo.needsUpdate = true;

      // Butterflies.
      let nf = 0;
      if (flyOn) {
        const r = Math.ceil(BUTTERFLY_RANGE_M / BUTTERFLY_CELL_M);
        const ci = Math.floor(cx / BUTTERFLY_CELL_M), cj = Math.floor(cz / BUTTERFLY_CELL_M);
        for (let j = cj - r; j <= cj + r && nf < BUTTERFLY_MAX; j++) for (let i = ci - r; i <= ci + r && nf < BUTTERFLY_MAX; i++) {
          const ax = (i + 0.5) * BUTTERFLY_CELL_M, az = (j + 0.5) * BUTTERFLY_CELL_M;
          if (Math.hypot(ax - cx, az - cz) > BUTTERFLY_RANGE_M || !inside(ax, az)) continue;
          const c = cell(ax, az), k = data.classes[c];
          if (data.wet[c] > 0.3) continue;
          const f = forestNear(ax, az, 20);
          const edge = (f > 0.05 && f < 0.7 && k !== FOREST) || k === FARM;
          const open = (k === GRASS || k === SHRUB) && f <= 0.05;
          const hp = h3(i, j, 1.1);
          if (!(edge && hp < 0.35) && !(open && hp < 0.22)) continue;
          const sp = edge ? (h3(i, j, 1.2) < 0.55 ? 0 : 1) : (h3(i, j, 1.2) < 0.5 ? 2 : 3);
          const ph = h3(i, j, 1.3) * 100;
          const [dx, dz] = flutter(ph, t), [dx2, dz2] = flutter(ph, t + 0.05);
          const x = ax + dx, z = az + dz;
          const bf = BUTTERFLIES[sp];
          const y = data.groundAt(x, z) + bf.low + (bf.high - bf.low) * (0.5 + 0.5 * Math.sin(t * 0.9 + ph)) + 0.12 * Math.sin(t * 7 + ph);
          bPos.array[nf * 4] = x; bPos.array[nf * 4 + 1] = y; bPos.array[nf * 4 + 2] = z;
          bPos.array[nf * 4 + 3] = Math.atan2(dz2 - dz, dx2 - dx);
          bInfo.array[nf * 4] = sp; bInfo.array[nf * 4 + 1] = ph; bInfo.array[nf * 4 + 2] = bf.span;
          bInfo.array[nf * 4 + 3] = bf.flap * (0.9 + 0.2 * h3(i, j, 1.4));
          nf++;
        }
      }
      wingGeo.instanceCount = nf;
      if (import.meta.env.DEV) (window as unknown as { __NEAR_LIFE__?: unknown }).__NEAR_LIFE__ = { birds: nb, butterflies: nf, at: [cx, cz] };
      wings.visible = nf > 0;
      bPos.needsUpdate = true; bInfo.needsUpdate = true;
    },
  };
}

/** The smaller of two values, as a TSL node: how far in from the outline of the wing part a point lies. */
function min1(a: N, b: N): N {
  return select(a.lessThan(b), a, b);
}
