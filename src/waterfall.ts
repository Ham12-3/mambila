// The Ngel Nyaki waterfall (user request, 18 Dec 2026).
//
// Where: no readable source gives its position (a travel article names an "Ngel Nyaki waterfall" in the forest), so
// it goes where the height data has the steepest real stream drop by the reserve: on a traced stream (streams.ts)
// about 900 m north-west of the reserve's centre, the water runs level at 531 m (world y), drops 41 m over about
// 95 m (12 m over the steepest 20 m), then levels out into a flat stretch at 490 m, the pool. Nothing here moves
// the ground: the 10 m height cells smooth a cliff into a steep slope, so this is a steep cascade over rock, not a
// sheer drop (CLAUDE.md rule 1).
//
// Look (reference/photos/05-streams-gullies/commons-leme-waterfall-BYSA.jpg, Leme waterfall on the plateau): a white
// veil of streaked water over dark rock, wider at the foot, mist at the base, a pool, boulders, green growth close
// round. The flow (dry season: less than in that May photo), widths and mist are GUESSES.
import * as THREE from "three/webgpu";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import {
  attribute, clamp, fract, mix, mx_noise_float, positionWorld, smoothstep, uv, varying, vec3,
} from "three/tsl";
import { WATERFALL_FOOT_XZ, WATERFALL_TOP_XZ } from "./config";
import type { HeightField } from "./heightField";
import type { StreamNet } from "./streams";
import type { TerrainData } from "./terrainData";
import { wind } from "./wind";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** Width of the falling water at the lip and at the foot (metres). GUESSES (Leme: wider at the foot). */
const WIDTH_TOP_M = 3.2, WIDTH_FOOT_M = 6.0;
/** How fast the white streaks run down the cascade (m/s): about free-fall speed over a few metres. */
const FALL_SPEED = 7;
/** Pool radius round the foot, and how many mist puffs. */
const POOL_R = 7, MIST_PUFFS = 10;

export interface Waterfall {
  group: THREE.Group;
  /** The foot of the fall (world), for the sound. */
  foot: THREE.Vector3;
  top: THREE.Vector3;
  /** Turn the mist towards the camera. Call each frame. */
  update(camera: THREE.Camera): void;
}

export function createWaterfall(net: StreamNet, data: TerrainData, heights: HeightField): Waterfall | null {
  // The stream point nearest the configured lip, and on that stream the point nearest the foot.
  let best = { r: -1, k: -1, d: Infinity };
  net.runs.forEach((run, r) => {
    for (let k = 0; k < run.x.length; k++) {
      const d = Math.hypot(run.x[k] - WATERFALL_TOP_XZ[0], run.z[k] - WATERFALL_TOP_XZ[1]);
      if (d < best.d) best = { r, k, d };
    }
  });
  if (best.d > 30) return null;
  const run = net.runs[best.r];
  let kFoot = best.k, dFoot = Infinity;
  for (let k = 0; k < run.x.length; k++) {
    const d = Math.hypot(run.x[k] - WATERFALL_FOOT_XZ[0], run.z[k] - WATERFALL_FOOT_XZ[1]);
    if (d < dFoot) { dFoot = d; kFoot = k; }
  }
  const step = kFoot > best.k ? 1 : -1;
  const ks: number[] = [];
  for (let k = best.k; k !== kFoot + step; k += step) ks.push(k);
  if (ks.length < 4) return null;

  const group = new THREE.Group();
  group.name = "waterfall";
  const top = new THREE.Vector3(run.x[ks[0]], run.y[ks[0]], run.z[ks[0]]);
  const last = ks[ks.length - 1];
  const foot = new THREE.Vector3(run.x[last], run.y[last], run.z[last]);
  const drop = top.y - foot.y;

  // --- the falling water: a ribbon down the cascade, lifted off the bed, white streaks running down it ---
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  let along = 0;
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i];
    const a = ks[Math.max(0, i - 1)], b = ks[Math.min(ks.length - 1, i + 1)];
    let tx = run.x[b] - run.x[a], tz = run.z[b] - run.z[a];
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    if (i > 0) along += Math.hypot(run.x[k] - run.x[ks[i - 1]], run.y[k] - run.y[ks[i - 1]], run.z[k] - run.z[ks[i - 1]]);
    const f = (top.y - run.y[k]) / Math.max(drop, 1); // 0 at the lip, 1 at the foot
    const half = (WIDTH_TOP_M + (WIDTH_FOOT_M - WIDTH_TOP_M) * f) / 2;
    for (const s of [-1, -0.5, 0, 0.5, 1]) {
      const x = run.x[k] - tz * half * s, z = run.z[k] + tx * half * s;
      // Bulges out over the bed in the middle, as a curtain of water does.
      const y = Math.max(run.y[k], data.groundAt(x, z)) + 0.12 + 0.35 * (1 - s * s);
      pos.push(x, y, z);
      uvs.push((s + 1) / 2, along);
    }
    if (i < ks.length - 1) {
      const v = i * 5;
      for (let j = 0; j < 4; j++) idx.push(v + j, v + j + 5, v + j + 1, v + j + 1, v + j + 5, v + j + 6);
    }
  }
  const fallGeo = new THREE.BufferGeometry();
  fallGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  fallGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  fallGeo.setIndex(idx);
  fallGeo.computeVertexNormals();

  const t: N = wind.time;
  const shade: N = varying(heights.canopyAO(positionWorld), "vFallAO");
  const fall = new THREE.MeshStandardNodeMaterial({ roughness: 0.35, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  fall.name = "waterfall-water";
  {
    const u: N = uv().x, v: N = uv().y;
    // Long streaks: noise stretched along the fall, running down at FALL_SPEED, broken up across.
    const streak: N = mx_noise_float(vec3(u.mul(9), v.sub(t.mul(FALL_SPEED)).mul(0.35), t.mul(0.4)));
    const fine: N = mx_noise_float(vec3(u.mul(31), v.sub(t.mul(FALL_SPEED * 1.2)).mul(1.3), t.mul(0.9)));
    const edge: N = smoothstep(0, 0.18, u).mul(smoothstep(1, 0.82, u));
    const white: N = clamp(streak.mul(0.7).add(fine.mul(0.4)).add(0.5), 0, 1);
    // Streaks: bright white threads with thinner, darker, see-through water between them (Leme photo).
    fall.colorNode = mix(vec3(0.32, 0.34, 0.33), vec3(0.9, 0.92, 0.92), smoothstep(0.25, 0.85, white));
    fall.opacityNode = clamp(white.mul(0.85).add(0.1), 0, 0.95).mul(edge);
    fall.aoNode = shade;
  }
  const fallMesh = new THREE.Mesh(fallGeo, fall);
  fallMesh.renderOrder = 5;
  group.add(fallMesh);

  // --- wet dark rock under and beside the cascade, and boulders (Leme: dark wet rock, brown boulders) ---
  // A lumpy boulder: a subdivided sphere pushed in and out by smooth noise (the same vertex gets the same push,
  // so the surface stays closed), flattened a little.
  const rockGeo = mergeVertices(new THREE.IcosahedronGeometry(1, 3).deleteAttribute("normal").deleteAttribute("uv"));
  {
    const p = rockGeo.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + 0.22 * Math.sin(x * 3.1 + 1.3) * Math.sin(y * 2.7 + 0.4) * Math.sin(z * 3.4 + 2.1)
        + 0.1 * Math.sin(x * 7.3 + y * 5.1) * Math.sin(z * 6.7 + 0.8);
      p.setXYZ(i, x * k, y * k * 0.72, z * k);
    }
    rockGeo.computeVertexNormals();
  }
  const rockMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, metalness: 0 });
  rockMat.name = "waterfall-rock";
  {
    const n: N = mx_noise_float(positionWorld.mul(1.7)).mul(0.5).add(0.5);
    const wet: N = smoothstep(4, 0, positionWorld.y.sub(attribute("instanceWaterY", "float")).abs());
    // Dark grey-brown, darker and glossier where wet.
    rockMat.colorNode = mix(vec3(0.075, 0.062, 0.05), vec3(0.11, 0.095, 0.075), n).mul(mix(1, 0.55, wet));
    rockMat.roughnessNode = mix(0.75, 0.25, wet);
    rockMat.aoNode = varying(mix(1, heights.canopyAO(positionWorld), 0.55), "vFallRockAO");
  }
  const rocks: { m: THREE.Matrix4; wy: number }[] = [];
  {
    let s = 99173;
    const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
    const q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
    const add = (x: number, z: number, size: number, wy: number, sink = -0.15) => {
      const g = data.groundAt(x, z);
      at.set(x, g - size * sink, z);
      q.setFromEuler(e.set(rnd() * 0.6, rnd() * Math.PI * 2, rnd() * 0.6));
      sc.set(size * (0.8 + 0.5 * rnd()), size * (0.6 + 0.5 * rnd()), size * (0.8 + 0.5 * rnd()));
      rocks.push({ m: new THREE.Matrix4().compose(at.clone(), q.clone(), sc.clone()), wy });
    };
    for (let i = 0; i < ks.length; i += 2) {
      const k = ks[i];
      const a = ks[Math.max(0, i - 1)], b = ks[Math.min(ks.length - 1, i + 1)];
      const tx = run.x[b] - run.x[a], tz = run.z[b] - run.z[a], tl = Math.hypot(tx, tz) || 1;
      const f = (top.y - run.y[k]) / Math.max(drop, 1);
      const half = (WIDTH_TOP_M + (WIDTH_FOOT_M - WIDTH_TOP_M) * f) / 2;
      // A few rocks in the fall's bed, mostly under the water (white water breaks over them), and big boulders
      // along both sides.
      if (i % 4 === 0) {
        const o = (rnd() - 0.5) * half * 1.2;
        add(run.x[k] - (tz / tl) * o, run.z[k] + (tx / tl) * o, 0.7 + 0.8 * rnd(), run.y[k], 0.45);
      }
      for (const side of [-1, 1]) {
        const off = side * (half + 0.8 + rnd() * 2.5);
        add(run.x[k] - (tz / tl) * off, run.z[k] + (tx / tl) * off, 1.2 + 2.0 * rnd(), run.y[k]);
      }
    }
    for (let i = 0; i < 14; i++) { // round the pool
      const ang = rnd() * Math.PI * 2, r = POOL_R * (0.9 + 0.5 * rnd());
      add(foot.x + Math.cos(ang) * r, foot.z + Math.sin(ang) * r, 0.6 + 1.4 * rnd(), foot.y);
    }
  }
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
  const wyArr = new Float32Array(rocks.length);
  rocks.forEach((r, i) => { rockMesh.setMatrixAt(i, r.m); wyArr[i] = r.wy; });
  rockGeo.setAttribute("instanceWaterY", new THREE.InstancedBufferAttribute(wyArr, 1));
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  group.add(rockMesh);

  // --- the pool: dark water round the foot, foam where the water lands ---
  const poolGeo = new THREE.CircleGeometry(POOL_R, 40);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.08, metalness: 0, transparent: true, depthWrite: false });
  poolMat.name = "waterfall-pool";
  {
    const c: N = uv().sub(0.5).mul(2); // -1..1 across the disc
    const r: N = c.length();
    const ripples: N = mx_noise_float(vec3(positionWorld.x.mul(0.9), t.mul(1.3), positionWorld.z.mul(0.9)));
    const foam: N = smoothstep(0.55, 0.05, r).mul(mx_noise_float(vec3(c.x.mul(7), c.y.mul(7).add(t.mul(2.5)), t)).mul(0.5).add(0.6));
    // Tea-brown forest water (the Leme pool is muddy brown in May; clearer in the dry season), foam near the fall.
    poolMat.colorNode = mix(vec3(0.03, 0.022, 0.012).mul(ripples.mul(0.15).add(1)), vec3(0.8, 0.82, 0.82), clamp(foam, 0, 1));
    poolMat.opacityNode = smoothstep(1, 0.8, r).mul(0.92);
    poolMat.aoNode = varying(heights.canopyAO(positionWorld), "vPoolAO");
  }
  const pool = new THREE.Mesh(poolGeo, poolMat);
  pool.position.set(foot.x, foot.y + 0.06, foot.z);
  pool.renderOrder = 4;
  group.add(pool);

  // --- mist: soft puffs at the foot, rising and fading (wind.time, so still in ?view captures) ---
  const puffGeo = new THREE.PlaneGeometry(1, 1);
  const mistMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  mistMat.name = "waterfall-mist";
  const phaseAttr = new Float32Array(MIST_PUFFS);
  for (let i = 0; i < MIST_PUFFS; i++) phaseAttr[i] = i / MIST_PUFFS;
  puffGeo.setAttribute("instancePhase", new THREE.InstancedBufferAttribute(phaseAttr, 1));
  {
    const c: N = uv().sub(0.5).mul(2);
    const life: N = fract(t.mul(0.08).add(attribute("instancePhase", "float")));
    const soft: N = smoothstep(1, 0.1, c.length());
    const n: N = mx_noise_float(vec3(c.x.mul(2), c.y.mul(2), life.mul(3).add(attribute("instancePhase", "float").mul(17))))
      .mul(0.5).add(0.6);
    // Brightest just after it leaves the foot, gone as it rises; less in deep shade.
    const mistAO: N = varying(heights.canopyAO(positionWorld), "vMistAO");
    mistMat.colorNode = vec3(0.78, 0.8, 0.82).mul(mistAO.mul(0.6).add(0.4));
    mistMat.opacityNode = soft.mul(n).mul(smoothstep(0, 0.15, life)).mul(smoothstep(1, 0.4, life)).mul(MIST_OPACITY);
  }
  const mist = new THREE.InstancedMesh(puffGeo, mistMat, MIST_PUFFS);
  mist.renderOrder = 6;
  mist.frustumCulled = false;
  group.add(mist);
  const puffBase = Array.from({ length: MIST_PUFFS }, (_, i) => {
    const ang = (i / MIST_PUFFS) * Math.PI * 2;
    return new THREE.Vector3(foot.x + Math.cos(ang) * 2.5, foot.y + 1 + (i % 3) * 2.2, foot.z + Math.sin(ang) * 2.5);
  });
  const mtx = new THREE.Matrix4(), scl = new THREE.Vector3(), camQ = new THREE.Quaternion();

  return {
    group, foot, top,
    update(camera) {
      camera.getWorldQuaternion(camQ);
      const time = wind.time.value as number;
      for (let i = 0; i < MIST_PUFFS; i++) {
        const life = ((time * 0.08 + phaseAttr[i]) % 1 + 1) % 1;
        const p = puffBase[i].clone();
        p.y += life * 9; // rises about 9 m as it fades
        const size = 3 + life * 5;
        scl.set(size, size, size);
        mtx.compose(p, camQ, scl);
        mist.setMatrixAt(i, mtx);
      }
      mist.instanceMatrix.needsUpdate = true;
    },
  };
}

/** How dense the mist is at its thickest. GUESS (Leme: a light haze at the foot, not a cloud). */
const MIST_OPACITY = 0.14;
