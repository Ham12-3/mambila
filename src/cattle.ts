// White Fulani cattle (realism plan L1, approved 2026-12-19): small herds grazing on the open grass and walking
// between grazing grounds, as on the plateau. The cow is blender/scripts/make_cattle.py
// (public/assets/animals/cattle.glb), two detail levels, its colours per vertex.
//
// Each herd has a home on open grass (land cover grass or shrub, away from forest, stream banks, roads and steep
// ground) and wanders round it: it grazes for a few minutes, the cows drifting and turning with heads down, then
// walks to another spot within HERD_RANGE_M, the cows strung out behind the leader. Positions are worked out from
// the clock, so a ?view capture (clock stopped at 0) is always the same. The legs swing, the head lowers and the
// tail sways in the vertex shader, from each vertex's part and weight (its UV, see make_cattle.py).
// Numbers, sizes and speeds are GUESSES; no herd counts for the area to hand.
import * as THREE from "three/webgpu";
import {
  attribute, cameraViewMatrix, cos, float, mix, normalize, select, sin, varying, vec3, vec4,
} from "three/tsl";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { CATTLE_FAR_M, CATTLE_HERDS, CATTLE_LOD_M, HERD_RANGE_M } from "./config";
import type { TerrainData } from "./terrainData";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

const GRASS = 30, SHRUB = 20;
const WALK_SPEED = 0.9; // m/s (GUESS)
const GRAZE_S = [120, 300], WALK_S_MAX = 260;

interface Cow { ox: number; oz: number; phase: number; scale: number; seed: number; i: number }
interface Herd { hx: number; hz: number; cows: Cow[]; seed: number }

export function placeHerds(data: TerrainData): Herd[] {
  const { width_px: W, height_px: H, metres_per_pixel: mpp, width_m, height_m } = data.info;
  let s = 0x51c3a7;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const herds: Herd[] = [];
  for (let tries = 0; tries < 4000 && herds.length < CATTLE_HERDS; tries++) {
    const x = 300 + rnd() * (width_m - 600), z = 300 + rnd() * (height_m - 600);
    if (!grazing(data, x, z, 60)) continue;
    if (herds.some((h) => Math.hypot(h.hx - x, h.hz - z) < 700)) continue;
    const n = 5 + Math.floor(rnd() * 10), cows: Cow[] = [];
    // Spread on a sunflower spiral, about 4 m apart, so no two cows stand in each other.
    const turn = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = turn + i * 2.39996, r = 4.2 * Math.sqrt(i + 0.6) + rnd() * 0.8;
      cows.push({ ox: Math.cos(a) * r, oz: Math.sin(a) * r, phase: rnd() * 100, scale: 0.88 + rnd() * 0.2, seed: rnd(), i });
    }
    herds.push({ hx: x, hz: z, cows, seed: rnd() * 1000 });
  }
  void W; void H; void mpp;
  return herds;
}

/** Open grass fit for grazing at x, z, with the ground round it within r metres also open (spot checks). */
function grazing(data: TerrainData, x: number, z: number, r: number): boolean {
  const { width_px: W, height_px: H, metres_per_pixel: mpp, width_m, height_m } = data.info;
  for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
    const px = x + dx, pz = z + dz;
    if (px < 20 || pz < 20 || px > width_m - 20 || pz > height_m - 20) return false;
    const c = Math.min(H - 1, Math.floor(pz / mpp)) * W + Math.min(W - 1, Math.floor(px / mpp));
    const k = data.classes[c];
    if ((k !== GRASS && k !== SHRUB) || data.wet[c] > 0.2 || data.bare[c] >= 0.7) return false;
  }
  const g = (dx: number, dz: number) => data.groundAt(x + dx, z + dz);
  return Math.abs(g(8, 0) - g(-8, 0)) < 3.4 && Math.abs(g(0, 8) - g(0, -8)) < 3.4; // about 12 degrees
}

/** Hash of two numbers, 0..1. */
const hash = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export async function createCattle(data: TerrainData, herds: Herd[]) {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/animals/cattle.glb`);
  const geos: THREE.BufferGeometry[] = [];
  for (const name of ["cow_LOD0", "cow_LOD1"]) {
    const o = gltf.scene.getObjectByName(name) as THREE.Mesh;
    if (!o) throw new Error(`cattle.glb has no ${name}`);
    geos.push(o.geometry as THREE.BufferGeometry);
  }
  const group = new THREE.Group();
  group.name = "cattle";
  const total = herds.reduce((n, h) => n + h.cows.length, 0);

  // Where each herd's centre is at time t, and whether it is walking (and which way).
  // The day is cut into legs: graze at a spot, then walk to the next. Spot k is a hashed point near home that is
  // still open grass (else home), so a herd never walks far from where it was placed.
  const spot = (h: Herd, k: number): [number, number] => {
    for (let i = 0; i < 6; i++) {
      const a = hash(h.seed, k * 7 + i) * Math.PI * 2, r = HERD_RANGE_M * Math.sqrt(hash(k + i * 3, h.seed));
      const x = h.hx + Math.cos(a) * r, z = h.hz + Math.sin(a) * r;
      if (grazing(data, x, z, 25) && grazing(data, (x + h.hx) / 2, (z + h.hz) / 2, 10)) return [x, z];
    }
    return [h.hx, h.hz];
  };
  const legCache = new Map<Herd, { k: number; t0: number; graze: number; walk: number; a: [number, number]; b: [number, number] }>();
  const herdAt = (h: Herd, t: number) => {
    let L = legCache.get(h);
    if (!L || t < L.t0) L = { k: 0, t0: -hash(h.seed, 0.5) * 300, graze: 0, walk: 0, a: spot(h, 0), b: spot(h, 1) };
    for (;;) {
      L.graze = GRAZE_S[0] + hash(h.seed, L.k + 0.3) * (GRAZE_S[1] - GRAZE_S[0]);
      L.walk = Math.min(Math.hypot(L.b[0] - L.a[0], L.b[1] - L.a[1]) / WALK_SPEED, WALK_S_MAX);
      if (t < L.t0 + L.graze + L.walk) break;
      L.t0 += L.graze + L.walk; L.k++; L.a = L.b; L.b = spot(h, L.k + 1);
    }
    legCache.set(h, L);
    const u = t - L.t0;
    if (u < L.graze) return { x: L.a[0], z: L.a[1], walking: 0, dir: 0 };
    const f = Math.min((u - L.graze) / Math.max(L.walk, 1e-3), 1);
    const dx = L.b[0] - L.a[0], dz = L.b[1] - L.a[1];
    return { x: L.a[0] + dx * f, z: L.a[1] + dz * f, walking: f < 1 ? 1 : 0, dir: Math.atan2(dz, dx) };
  };

  interface Batch { mesh: THREE.Mesh; pos: THREE.InstancedBufferAttribute; anim: THREE.InstancedBufferAttribute }
  const batches: Batch[] = geos.map((src, lod) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = src.index;
    for (const [k, a] of Object.entries(src.attributes)) geometry.setAttribute(k, a);
    const pos = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4);
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4);
    pos.setUsage(THREE.DynamicDrawUsage); anim.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("cowPos", pos);
    geometry.setAttribute("cowAnim", anim);
    geometry.instanceCount = 0;

    const P: N = attribute("cowPos", "vec4"); // x, y, z, heading
    const A: N = attribute("cowAnim", "vec4"); // walk phase, walking 0..1, grazing 0..1, scale
    const uvA: N = attribute("uv", "vec2");
    const part: N = uvA.x.mul(8).add(0.5).floor(), w: N = uvA.y;
    const p0: N = attribute("position", "vec3"), n0: N = attribute("normal", "vec3");
    // Legs: swing about the hip, the diagonal pairs together (left front with right hind).
    const isLeg: N = part.greaterThan(0.5).and(part.lessThan(4.5));
    const front: N = part.lessThan(2.5);
    const legOff: N = select(part.equal(1).or(part.equal(4)), float(0), float(Math.PI));
    const swing: N = sin(A.x.add(legOff)).mul(0.42).mul(A.y).mul(w);
    const hip: N = vec3(select(front, float(0.42), float(-0.5)), select(front, float(0.95), float(1.0)), 0);
    // Head and neck: lowered to the grass from the shoulder while grazing, nodding a little while walking.
    const isHead: N = part.equal(5);
    const nod: N = sin(A.x.mul(2)).mul(0.05).mul(A.y);
    const headA: N = A.z.mul(-1.12).add(nod).mul(w);
    const shoulder: N = vec3(0.45, 1.12, 0);
    const angle: N = select(isLeg, swing, select(isHead, headA, float(0)));
    const pivot: N = select(isLeg, hip, shoulder);
    const d: N = p0.sub(pivot);
    const ca: N = cos(angle), sa: N = sin(angle);
    const bent: N = pivot.add(vec3(d.x.mul(ca).sub(d.y.mul(sa)), d.x.mul(sa).add(d.y.mul(ca)), d.z));
    // Tail: sways from side to side about the tailhead.
    const isTail: N = part.equal(6);
    const tb: N = sin(A.x.mul(0.31).add(P.w.mul(5))).mul(0.3).mul(w);
    const tp: N = vec3(-0.9, 1.1, 0), td: N = p0.sub(tp);
    const tailed: N = tp.add(vec3(td.x, td.y.mul(cos(tb)).sub(td.z.mul(sin(tb))), td.y.mul(sin(tb)).add(td.z.mul(cos(tb)))));
    const bob: N = sin(A.x.mul(2)).mul(0.015).mul(A.y);
    const local: N = select(isTail, tailed, bent).mul(A.w).add(vec3(float(0), bob, float(0)));
    const nl: N = select(isHead.or(isLeg), vec3(n0.x.mul(ca).sub(n0.y.mul(sa)), n0.x.mul(sa).add(n0.y.mul(ca)), n0.z), n0);
    // Turn to the heading: local x is forward, world forward (cos h, 0, sin h); local z to (-sin h, 0, cos h).
    const ch: N = cos(P.w), sh: N = sin(P.w);
    const toWorld = (v: N): N => vec3(v.x.mul(ch).sub(v.z.mul(sh)), v.y, v.x.mul(sh).add(v.z.mul(ch)));
    const material = new THREE.MeshLambertNodeMaterial();
    material.name = `cattle-${lod}`;
    material.positionNode = toWorld(local).add(P.xyz);
    const nW: N = varying(toWorld(nl), "vCowN");
    material.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    // Coat colour per vertex; some cows a little creamier or greyer (photos).
    const tintMix: N = sin(P.x.mul(0.37).add(P.z.mul(0.11))).mul(0.5).add(0.5);
    const tint: N = mix(vec3(1.0, 0.97, 0.9), vec3(0.92, 0.93, 0.94), vec3(tintMix, tintMix, tintMix));
    material.colorNode = attribute("color", "vec4").xyz.mul(tint);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `cattle-${lod}`;
    mesh.frustumCulled = false;
    mesh.castShadow = lod === 0;
    // Not shadow-receiving: the shadow map sees the unanimated cow's neighbours' shapes only roughly, and self-
    // shadowing on a moving low-poly body showed as dark stripes.
    mesh.receiveShadow = false;
    group.add(mesh);
    return { mesh, pos, anim };
  });

  const lod2 = CATTLE_LOD_M * CATTLE_LOD_M, far2 = CATTLE_FAR_M * CATTLE_FAR_M;
  const fwd = new THREE.Vector3();
  return {
    group,
    count: total,
    /** Places every cow for time t (seconds) and picks its detail level from the camera. */
    update(camera: THREE.Camera, t: number) {
      camera.getWorldDirection(fwd);
      const n = [0, 0];
      const cx = camera.position.x, cz = camera.position.z;
      for (const h of herds) {
        if (Math.hypot(h.hx - cx, h.hz - cz) > CATTLE_FAR_M + HERD_RANGE_M + 30) continue;
        const c = herdAt(h, t);
        for (const cow of h.cows) {
          let x: number, z: number, heading: number, graze: number;
          const walk = c.walking;
          if (walk) {
            // Strung out behind the leader along the way, a little to either side.
            const back = 3.2 * cow.i + cow.seed * 1.5, side = (cow.seed - 0.5) * 3.5 + Math.sin(cow.i * 1.7) * 1.2;
            x = c.x - Math.cos(c.dir) * back - Math.sin(c.dir) * side;
            z = c.z - Math.sin(c.dir) * back + Math.cos(c.dir) * side;
            heading = c.dir + (cow.seed - 0.5) * 0.3;
            graze = 0;
          } else {
            // Grazing: drift a few metres round its place, turning now and then, head down most of the time.
            const tt = t * 0.02 + cow.phase;
            x = c.x + cow.ox + Math.sin(tt) * 1.2;
            z = c.z + cow.oz + Math.cos(tt * 0.8) * 1.2;
            heading = cow.seed * 6.283 + Math.sin(t * 0.013 + cow.phase) * 1.2;
            graze = 0.15 + 0.85 * Math.min(Math.max((Math.sin(t * 0.05 + cow.phase) + 0.6) * 3, 0), 1);
          }
          const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
          if (d2 > far2) continue;
          // Behind the camera (with a margin): skip.
          if (dx * fwd.x + dz * fwd.z < -40 && d2 > 1600) continue;
          const lod = d2 < lod2 ? 0 : 1;
          const b = batches[lod], i = n[lod]++;
          const y = data.groundAt(x, z);
          b.pos.array[i * 4] = x; b.pos.array[i * 4 + 1] = y; b.pos.array[i * 4 + 2] = z; b.pos.array[i * 4 + 3] = heading;
          const phase = walk ? t * 4.4 + cow.phase : cow.phase;
          b.anim.array[i * 4] = phase; b.anim.array[i * 4 + 1] = walk; b.anim.array[i * 4 + 2] = graze; b.anim.array[i * 4 + 3] = cow.scale;
        }
      }
      batches.forEach((b, lod) => {
        (b.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n[lod];
        b.mesh.visible = n[lod] > 0;
        b.pos.needsUpdate = true; b.anim.needsUpdate = true;
      });
    },
  };
}
