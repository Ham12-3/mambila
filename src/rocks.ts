// Boulders on the rocky crests (realism plan C2): grey rocks scattered where terrainFeatures.ts found rock, so the
// rock bands have some relief close up. One instanced draw call (plus shadow passes); only the boulders within
// BOULDER_M of the camera are drawn, re-picked when the camera has moved. Sizes and numbers are GUESSES.
import * as THREE from "three/webgpu";
import { mix, positionLocal, positionWorld, normalWorld, smoothstep, vec3 } from "three/tsl";
import { BOULDER_M, BOULDERS_PER_CELL } from "./config";
import { rockGeometry } from "./streams";
import type { TerrainData } from "./terrainData";
import type { TerrainFeatures } from "./terrainFeatures";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

export interface Boulders {
  mesh: THREE.InstancedMesh;
  update(camera: THREE.Camera): void;
}

export function createBoulders(data: TerrainData, features: TerrainFeatures): Boulders {
  const mpp = data.info.metres_per_pixel;
  // Every boulder once: x, y, z, size, yaw, tint.
  const all: number[] = [];
  const cells = features.rockCells;
  let s = 0x9e3779b9;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let c = 0; c < cells.length; c += 3) {
    const cx = cells[c], cz = cells[c + 1], r = cells[c + 2];
    const count = Math.floor(r * BOULDERS_PER_CELL + rnd());
    for (let k = 0; k < count; k++) {
      const x = cx + (rnd() - 0.5) * mpp, z = cz + (rnd() - 0.5) * mpp;
      const size = (0.5 + 2.2 * rnd() ** 2.2) * (0.6 + 0.6 * r);
      all.push(x, data.groundAt(x, z) - size * 0.25, z, size, rnd() * Math.PI * 2, rnd());
    }
  }
  const total = all.length / 6;
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  material.name = "boulders";
  // Grey stone, lichen-pale and a little greener on top (GUESS: no close photo of the plateau's rock).
  const top: N = smoothstep(0.3, 0.9, normalWorld.y);
  material.colorNode = mix(vec3(0.13, 0.125, 0.11), vec3(0.17, 0.17, 0.13), top).mul(
    mix(0.85, 1.15, smoothstep(-2, 2, positionWorld.x.mul(0.7).add(positionWorld.z.mul(1.3)).sin())),
  // Contact shade (realism plan P2): darker where the stone meets the ground, as little sky reaches there.
  ).mul(mix(0.45, 1, smoothstep(-0.3, 0.12, positionLocal.y)));
  const mesh = new THREE.InstancedMesh(rockGeometry(), material, Math.max(1, Math.min(total, 6000)));
  mesh.name = "boulders";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  const col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const last = new THREE.Vector3(Infinity, 0, 0);
  console.info(`[boulders] ${total} on the rocky ground`);
  return {
    mesh,
    update(camera) {
      const c = camera.position;
      if (c.distanceTo(last) < 20) return;
      last.copy(c);
      let n = 0;
      const r2 = BOULDER_M * BOULDER_M;
      for (let i = 0; i < total && n < mesh.instanceMatrix.count; i++) {
        const o = i * 6, dx = all[o] - c.x, dz = all[o + 2] - c.z;
        if (dx * dx + dz * dz > r2) continue;
        const size = all[o + 3];
        pos.set(all[o], all[o + 1], all[o + 2]);
        q.setFromAxisAngle(up, all[o + 4]);
        scl.set(size * 1.2, size * 0.9, size);
        m.compose(pos, q, scl);
        mesh.setMatrixAt(n, m);
        mesh.setColorAt(n, col.setScalar(0.8 + 0.4 * all[o + 5]));
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
