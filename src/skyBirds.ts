// Birds in the sky (phase 7): a few small flocks and single birds crossing, one draw call.
//
// Dove-sized dark silhouettes (Red-eyed Dove, Streptopelia semitorquata, is on the approved list in
// reference/realism-brief.md and flies in small groups over the edges and grassland): body about 30 cm,
// wings about 55 cm. Seen from a few hundred metres they are specks, as real birds are.
// Each flock flies a straight line past the camera at 15-90 m above the ground, 60-600 m away, at about
// 14 m/s, and is replaced by a new one when it has gone. Wings flap about 5 times a second, with glides.
// Numbers, heights and speeds are GUESSES. Frozen in ?view captures (the same seeded layout every time).
import * as THREE from "three/webgpu";
import { attribute, float, hash, instanceIndex, positionLocal, sin, uniform, vec3 } from "three/tsl";
import type { TerrainData } from "./terrainData";

type N = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const FLOCKS = 4, SINGLES = 3, MAX_IN_FLOCK = 8;
const SPEED_MS = 14, RANGE_M = 1100;

interface Group { x: number; z: number; y: number; dx: number; dz: number; n: number; offs: number[]; speed: number }

export interface SkyBirds {
  mesh: THREE.InstancedMesh;
  update(camera: THREE.Camera, dt: number, elapsed: number): void;
}

export function createSkyBirds(data: TerrainData): SkyBirds {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const count = FLOCKS * MAX_IN_FLOCK + SINGLES;

  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  mat.name = "sky-birds";
  const time = uniform(0);
  const wing: N = attribute("wing", "float"); // 0 on the body, 1 at the wing tips
  const ph: N = hash(instanceIndex).mul(6.28);
  // Flap, with a glide now and then (the flap fades out for a second or two).
  const glide: N = sin(time.mul(0.35).add(ph.mul(3))).mul(2).add(1).clamp(0, 1);
  const flap: N = sin(time.mul(float(31).add(ph))).mul(wing).mul(0.2).mul(glide).add(wing.mul(0.04));
  // positionLocal already holds the instance placement here (three applies instancing before positionNode).
  mat.positionNode = positionLocal.add(vec3(0, flap, 0));
  // Seen against a bright sky, birds read as near-black silhouettes.
  mat.colorNode = vec3(0.035, 0.03, 0.027);

  const mesh = new THREE.InstancedMesh(birdGeometry(), mat, count);
  mesh.name = "sky-birds";
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  const { width_m, height_m } = data.info;
  const groups: Group[] = [];
  const spawn = (g: Group | null, cam: THREE.Vector3, single: boolean, first: boolean): Group => {
    // A line passing the camera at 150-900 m, starting on one side (or anywhere on it, at the start).
    const heading = rnd() * Math.PI * 2, dx = Math.cos(heading), dz = Math.sin(heading);
    const pass = (60 + 540 * rnd() * rnd()) * (rnd() < 0.5 ? -1 : 1); // nearer passes more likely
    const along = first ? (rnd() * 2 - 1) * RANGE_M * 0.8 : -RANGE_M;
    const x = cam.x - dz * pass + dx * along, z = cam.z + dx * pass + dz * along;
    const n = single ? 1 : 3 + Math.floor(rnd() * (MAX_IN_FLOCK - 2));
    const offs: number[] = [];
    for (let i = 0; i < n; i++) offs.push((rnd() - 0.5) * 6 * Math.sqrt(n), (rnd() - 0.5) * 3, (rnd() - 0.5) * 8 * Math.sqrt(n));
    const ng: Group = { x, z, y: 15 + rnd() * 75, dx, dz, n, offs, speed: SPEED_MS * (0.85 + rnd() * 0.3) };
    if (g) Object.assign(g, ng);
    return ng;
  };

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const up = new THREE.Vector3(0, 1, 0);
  let started = false;

  return {
    mesh,
    update(camera, dt, elapsed) {
      const cam = camera.position;
      if (!started) {
        for (let i = 0; i < FLOCKS + SINGLES; i++) groups.push(spawn(null, cam, i >= FLOCKS, true));
        started = true;
      }
      time.value = elapsed;
      let k = 0;
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        g.x += g.dx * g.speed * dt;
        g.z += g.dz * g.speed * dt;
        // Gone past the camera, or off the map: a new one comes in.
        const rel = (g.x - cam.x) * g.dx + (g.z - cam.z) * g.dz;
        if (rel > RANGE_M || g.x < 0 || g.z < 0 || g.x > width_m || g.z > height_m) spawn(g, cam, gi >= FLOCKS, false);
        const ground = data.groundAt(Math.min(Math.max(g.x, 0), width_m), Math.min(Math.max(g.z, 0), height_m));
        q.setFromAxisAngle(up, Math.atan2(-g.dz, g.dx));
        const slots = gi >= FLOCKS ? 1 : MAX_IN_FLOCK;
        for (let i = 0; i < slots; i++, k++) {
          if (i >= g.n) { mesh.setMatrixAt(k, zero); continue; }
          // Loose flock, each bird drifting a little.
          const w = elapsed * 0.6 + i * 1.7;
          v.set(
            g.x - g.dz * g.offs[i * 3] + g.dx * g.offs[i * 3 + 2] + Math.sin(w) * 1.2,
            Math.max(ground + g.y, cam.y - 400) + g.offs[i * 3 + 1] + Math.sin(w * 1.3) * 0.8,
            g.z + g.dx * g.offs[i * 3] + g.dz * g.offs[i * 3 + 2] + Math.cos(w) * 1.2,
          );
          m.compose(v, q, s);
          mesh.setMatrixAt(k, m);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** A small bird seen from below: body along +x, two swept wings, a tail. "wing" = 0 body .. 1 tip. */
export function birdGeometry(): THREE.BufferGeometry {
  const P: number[] = [], Wt: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => { P.push(...a, ...b, ...c); Wt.push(a[3], b[3], c[3]); };
  const head = [0.17, 0, 0, 0], tail = [-0.16, 0, 0, 0];
  for (const sgn of [1, -1]) {
    const root1 = [0.06, 0, 0.025 * sgn, 0.05], root2 = [-0.05, 0, 0.025 * sgn, 0.05];
    const mid = [0.0, 0.01, 0.16 * sgn, 0.55], tip = [-0.08, 0.02, 0.28 * sgn, 1];
    tri(root1, mid, root2); tri(mid, tip, root2);
    tri(head, root1, tail.map((x, i) => (i === 2 ? 0.0 : x))); // body half
    tri([-0.12, 0, 0, 0], [-0.24, 0, 0.05 * sgn, 0], [-0.24, 0, 0, 0]); // tail fan
  }
  const geo = new THREE.BufferGeometry();
  // Points are [x, y, z, wing]: take xyz.
  const pos: number[] = [];
  for (let i = 0; i < P.length; i += 4) pos.push(P[i], P[i + 1], P[i + 2]);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("wing", new THREE.Float32BufferAttribute(Wt, 1));
  geo.scale(1, 1, 1);
  geo.computeVertexNormals();
  return geo;
}
