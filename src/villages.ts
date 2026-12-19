// Houses (realism plan K2, approved 2026-12-19): round thatched huts and rectangular houses with rusty metal roofs
// (blender/scripts/make_houses.py -> public/assets/village/houses.glb), in compounds on the land cover's built-up land,
// and a few homesteads at the edge of farms.
//
// A compound is 2-5 buildings round a bare yard, the houses turned to face it (photos: gembu-mountain, a cluster of
// huts in a fence; the-mambilla-plateau-nigeria-11, a village of rust-brown roofs among trees). No building stands on
// a road, a stream bank, in forest or on ground steeper than about 15 degrees. Yards are bare (data.bare), so call
// placeVillages before the grass is built. Shares and sizes are GUESSES; no buildings are mapped in OpenStreetMap here.
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { VILLAGE_FAR_M, VILLAGE_LOD_M } from "./config";
import type { TerrainData } from "./terrainData";

const FOREST = 10, FARM = 40, BUILT = 50;

/** One building: position, ground height, turn, size, 0 hut / 1 house. */
export interface Building { x: number; y: number; z: number; yaw: number; scale: number; kind: 0 | 1 }

export function placeVillages(data: TerrainData): Building[] {
  const { width_px: W, height_px: H, metres_per_pixel: mpp } = data.info;
  const cls = (x: number, z: number) => data.classes[Math.min(H - 1, Math.max(0, Math.floor(z / mpp))) * W + Math.min(W - 1, Math.max(0, Math.floor(x / mpp)))];
  const cell = (x: number, z: number) => Math.min(H - 1, Math.max(0, Math.floor(z / mpp))) * W + Math.min(W - 1, Math.max(0, Math.floor(x / mpp)));
  let s = 0x2f6b9d1;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out: Building[] = [];
  const okSite = (x: number, z: number) => {
    if (x < 10 || z < 10 || x > data.info.width_m - 10 || z > data.info.height_m - 10) return false;
    const c = cell(x, z);
    if (data.classes[c] === FOREST || data.wet[c] > 0.3 || data.bare[c] >= 0.95) return false;
    const g = (dx: number, dz: number) => data.groundAt(x + dx, z + dz);
    return Math.abs(g(5, 0) - g(-5, 0)) < 2.7 && Math.abs(g(0, 5) - g(0, -5)) < 2.7; // about 15 degrees
  };
  const compound = (cx: number, cz: number, n: number) => {
    const placed: [number, number, number][] = [];
    for (let k = 0; k < n * 4 && placed.length < n; k++) {
      const a = rnd() * Math.PI * 2, r = 6 + rnd() * 8;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const kind: 0 | 1 = rnd() < 0.55 ? 0 : 1;
      const size = kind === 0 ? 3.2 : 4.4; // clearance radius
      if (!okSite(x, z) || placed.some(([px, pz, ps]) => Math.hypot(px - x, pz - z) < ps + size + 1.5)) continue;
      placed.push([x, z, size]);
      // Sit on the lowest corner, so nothing floats on a slope.
      const y = Math.min(data.groundAt(x - 3, z - 3), data.groundAt(x + 3, z - 3), data.groundAt(x - 3, z + 3), data.groundAt(x + 3, z + 3));
      // Houses face the yard; huts any way.
      const yaw = kind === 1 ? Math.atan2(cx - x, cz - z) + (rnd() - 0.5) * 0.4 : rnd() * Math.PI * 2;
      out.push({ x, y, z, yaw, scale: 0.85 + rnd() * 0.3, kind });
    }
    // The yard and round the buildings: bare, trodden earth.
    for (let dz = -18; dz <= 18; dz += mpp) for (let dx = -18; dx <= 18; dx += mpp) {
      const d = Math.hypot(dx, dz);
      if (d > 18) continue;
      const c = cell(cx + dx, cz + dz);
      data.bare[c] = Math.max(data.bare[c], 0.75 * (1 - d / 18));
    }
  };
  // Built-up land: a compound in about half of the 30 m blocks that hold some.
  const B = 30;
  for (let bz = 0; bz < data.info.height_m; bz += B) {
    for (let bx = 0; bx < data.info.width_m; bx += B) {
      let n = 0;
      for (let z = bz + 5; z < bz + B; z += mpp) for (let x = bx + 5; x < bx + B; x += mpp) if (cls(x, z) === BUILT) n++;
      if (n < 2 || rnd() > 0.55) continue;
      compound(bx + B / 2 + (rnd() - 0.5) * 12, bz + B / 2 + (rnd() - 0.5) * 12, 2 + Math.floor(rnd() * 4));
    }
  }
  // Homesteads: one in about every twelve 100 m blocks of farmland, on the farm's edge.
  for (let bz = 0; bz < data.info.height_m; bz += 100) {
    for (let bx = 0; bx < data.info.width_m; bx += 100) {
      let n = 0;
      for (let z = bz + 5; z < bz + 100; z += 20) for (let x = bx + 5; x < bx + 100; x += 20) if (cls(x, z) === FARM) n++;
      if (n < 8 || rnd() > 0.085) continue;
      compound(bx + 20 + rnd() * 60, bz + 20 + rnd() * 60, 1 + Math.floor(rnd() * 3));
    }
  }
  return out;
}

export interface Villages {
  group: THREE.Group;
  update(camera: THREE.Camera): void;
}

/** The buildings as instanced meshes: the full model near, the simple one further, none past VILLAGE_FAR_M. */
export async function createVillages(buildings: Building[]): Promise<Villages | null> {
  if (!buildings.length) return null;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/village/houses.glb`);
  const group = new THREE.Group();
  group.name = "villages";
  // Per kind and detail level, the meshes (one per material) that share each building's matrix.
  const sets: THREE.InstancedMesh[][][] = [[[], []], [[], []]];
  const max = buildings.length;
  (["hut", "house"] as const).forEach((name, kind) => {
    for (const lod of [0, 1]) {
      const node = gltf.scene.getObjectByName(`${name}_LOD${lod}`);
      if (!node) throw new Error(`houses.glb: no ${name}_LOD${lod}`);
      node.updateMatrixWorld(true);
      node.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        // Plain float attributes first: the optimised file stores positions as normalised 16-bit integers, which
        // cannot hold metres once the node's scale is applied (they clamped every house to about a metre).
        const src = o.geometry as THREE.BufferGeometry, g = new THREE.BufferGeometry();
        for (const [k, attr] of Object.entries(src.attributes)) {
          const a = attr as THREE.BufferAttribute, n = a.count, size = a.itemSize, arr = new Float32Array(n * size);
          for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) arr[i * size + c] = a.getComponent(i, c);
          g.setAttribute(k, new THREE.BufferAttribute(arr, size));
        }
        if (src.index) g.setIndex(Array.from(src.index.array));
        g.applyMatrix4(o.matrixWorld);
        const m = new THREE.InstancedMesh(g, o.material, max);
        m.count = 0;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.name = `village-${name}-${lod}`;
        group.add(m);
        sets[kind][lod].push(m);
      });
    }
  });
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const last = new THREE.Vector3(Infinity, 0, 0);
  console.info(`[villages] ${buildings.length} buildings`);
  return {
    group,
    update(camera) {
      const c = camera.position;
      if (c.distanceTo(last) < 25) return;
      last.copy(c);
      const counts = [[0, 0], [0, 0]];
      const far2 = VILLAGE_FAR_M ** 2, lod2 = VILLAGE_LOD_M ** 2;
      for (const b of buildings) {
        const d2 = (b.x - c.x) ** 2 + (b.z - c.z) ** 2;
        if (d2 > far2) continue;
        const lod = d2 < lod2 ? 0 : 1;
        mtx.compose(p.set(b.x, b.y - 0.15, b.z), q.setFromAxisAngle(up, b.yaw), sc.setScalar(b.scale));
        const i = counts[b.kind][lod]++;
        for (const m of sets[b.kind][lod]) m.setMatrixAt(i, mtx);
      }
      for (const kind of [0, 1]) for (const lod of [0, 1]) for (const m of sets[kind][lod]) {
        m.count = counts[kind][lod];
        m.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
