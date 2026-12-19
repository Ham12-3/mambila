// Streams (phase 7, prompts/07-water-and-life.md): traced from the ground heights, not drawn by hand.
//
// - Flow: priority-flood fill of the ground (raw surface minus the canopy offset), D8 steepest descent,
//   catchment area per cell. Everything comes from data/terrain/height.f32 and data/landcover.
// - Water shows where it would still run in the dry season: in forest from STREAM_MIN_AREA_KM2 of catchment,
//   in open grass only from STREAM_OPEN_AREA_KM2. Both are GUESSES (no stream photos yet).
// - traceStreams() lowers the ground along each stream into a shallow channel (never more than
//   STREAM_MAX_CARVE_M, CLAUDE.md rule 1) and fills data.wet (wet banks: mud, no grass, no trees). It must run
//   before anything reads data.ground (height field, grass, forest, sun horizon), so all of them agree.
// - createStreamMeshes() draws the water out to STREAM_VISIBLE_M (inside the near band, where the drawn
//   ground is the carved one) and wet rocks on the banks out to STREAM_ROCKS_M, in tiles culled per tile.
import * as THREE from "three/webgpu";
import {
  attribute, cameraPosition, dFdx, dFdy, dot, float, max, mix, normalize, normalWorld, positionWorld, pow, reflect,
  sin, smoothstep, uniform, varying, vec2, vec3,
} from "three/tsl";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import {
  AO_FLOOR, STREAM_BANK_DEPTH_M, STREAM_FLOW_SPEED, STREAM_FOREST_COVER, STREAM_MAX_CARVE_M, STREAM_MIN_AREA_KM2,
  STREAM_OPEN_AREA_KM2, STREAM_ROCKS_M, STREAM_VISIBLE_M,
} from "./config";
import type { HeightField } from "./heightField";
import type { Sky } from "./sky";
import { boxBlur, type TerrainData } from "./terrainData";
import { wind } from "./wind";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

const FOREST_CLASS = 10;
/** Spacing of the points along a stream. */
const STEP_M = 2.5;
/** Cells whose centre is this close to a stream are cut to the stream bed, rising CARVE_SLOPE per metre beyond
 *  CARVE_FLAT_M: on the 10 m grid the bilinear ground at a point mixes cells up to 14 m away. */
const CARVE_RADIUS_M = 12, CARVE_FLAT_M = 5, CARVE_SLOPE = 0.3;
/** Stream bed below the water surface. */
const BED_DEPTH_M = 0.4;
/** The water ribbon slopes down past its edge by this much, so the bank cuts it into a natural shore line. */
const SHORE_DROP_M = 1.0, SHORE_WIDTH_M = 1.5;
const TILE_M = 500;

export interface Run {
  x: Float32Array; z: Float32Array;
  /** Water surface, y (metres above the lowest point of the area). Never rises downstream. */
  y: Float32Array;
  /** Half the water width, metres. */
  half: Float32Array;
}

export interface StreamNet {
  runs: Run[];
  /** Water length, km. */
  lengthKm: number;
  /** Share of points where the drawn ground still covers the water's centre line (should be ~0). */
  hidden: number;
  /** Flow accumulation: how many cells drain through each cell (terrainFeatures.ts draws gullies from it). */
  acc: Float32Array;
  ms: number;
}

/** Trace the streams, lower the ground along them and fill data.wet. Call before data.ground is used. */
export function traceStreams(data: TerrainData): StreamNet {
  const t0 = performance.now();
  const { info } = data;
  const W = info.width_px, H = info.height_px, mpp = info.metres_per_pixel, n = W * H;
  const { acc, rec } = flow(data.ground, W, H);

  let forest: Float32Array = new Float32Array(n);
  for (let i = 0; i < n; i++) forest[i] = data.classes[i] === FOREST_CLASS ? 1 : 0;
  forest = boxBlur(boxBlur(forest, W, H, 2), W, H, 2);
  const cellKm2 = (mpp * mpp) / 1e6;
  const minCells = STREAM_MIN_AREA_KM2 / cellKm2, openCells = STREAM_OPEN_AREA_KM2 / cellKm2;
  const wetCell = (i: number) => acc[i] >= openCells || (acc[i] >= minCells && forest[i] >= STREAM_FOREST_COVER);

  // Channel paths: from each channel head down to the edge or to a channel already traced (the junction cell
  // is kept, so a tributary meets its main stream). Each path is split into its wet runs.
  const fed = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (acc[i] >= minCells && rec[i] >= 0) fed[rec[i]] = 1;
  const visited = new Uint8Array(n);
  const paths: number[][] = [];
  for (let s = 0; s < n; s++) {
    if (acc[s] < minCells || fed[s]) continue;
    let cur: number[] = [];
    for (let c = s; c >= 0; c = rec[c]) {
      const seen = visited[c] === 1;
      visited[c] = 1;
      if (wetCell(c)) cur.push(c);
      else { if (cur.length >= 3) paths.push(cur); cur = []; }
      if (seen) break;
    }
    if (cur.length >= 3) paths.push(cur);
  }

  // Smooth each run (the D8 path moves in 45-degree steps), resample it and set the water level: the closest
  // never-rising-downstream fit to the ground along it (isotonic regression), a little below the banks. The bed
  // is then cut or filled to that level, by at most STREAM_MAX_CARVE_M.
  const runs: Run[] = [];
  let points = 0;
  for (const p of paths) {
    let pts = p.map((c) => [((c % W) + 0.5) * mpp, (Math.floor(c / W) + 0.5) * mpp, acc[c] * cellKm2]);
    pts = chaikin(chaikin(pts));
    const r = resample(pts, STEP_M);
    const m = r.length;
    if (m < 4) continue;
    const x = new Float32Array(m), z = new Float32Array(m), y = new Float32Array(m), half = new Float32Array(m);
    const g = new Float32Array(m);
    for (let k = 0; k < m; k++) { x[k] = r[k][0]; z[k] = r[k][1]; }
    snapToFloor(data, x, z);
    for (let k = 0; k < m; k++) g[k] = data.groundAt(x[k], z[k]);
    y.set(downhillFit(g));
    for (let k = 0; k < m; k++) {
      // Width from the catchment (GUESS): about 1.3 m at 0.3 km2, 2.4 m at 3 km2, 5 m for the biggest.
      half[k] = 0.5 * Math.min(Math.max(0.8 + 0.9 * Math.sqrt(r[k][2]), 1), 5);
    }
    for (let k = 0; k < m; k++) y[k] -= STREAM_BANK_DEPTH_M;
    runs.push({ x, z, y, half });
    points += m;
  }

  // Each cell near a stream: its distance to the nearest stream point, and that point's level and width.
  const bestD = new Float32Array(n).fill(1e9), bestY = new Float32Array(n), bestHalf = new Float32Array(n);
  const R = 15;
  for (const run of runs) {
    for (let k = 0; k < run.x.length; k++) {
      const x0 = Math.max(0, Math.floor((run.x[k] - R) / mpp)), x1 = Math.min(W - 1, Math.floor((run.x[k] + R) / mpp));
      const z0 = Math.max(0, Math.floor((run.z[k] - R) / mpp)), z1 = Math.min(H - 1, Math.floor((run.z[k] + R) / mpp));
      for (let cz = z0; cz <= z1; cz++) {
        for (let cx = x0; cx <= x1; cx++) {
          const d = Math.hypot((cx + 0.5) * mpp - run.x[k], (cz + 0.5) * mpp - run.z[k]);
          const i = cz * W + cx;
          if (d < bestD[i]) { bestD[i] = d; bestY[i] = run.y[k]; bestHalf[i] = run.half[k]; }
        }
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const d = bestD[i];
    if (d > R) continue;
    const h = bestHalf[i];
    data.wet[i] = Math.max(data.wet[i], 1 - smooth(h + 2, h + 10, d));
    if (d < CARVE_RADIUS_M) {
      const g = data.ground[i], bed = bestY[i] - BED_DEPTH_M + Math.max(0, d - CARVE_FLAT_M) * CARVE_SLOPE;
      // Cut down to the channel profile; near the water also fill dips (DEM noise) up to it, so the water's
      // sloping edge always meets a bank and never floats.
      const want = g > bed || d < CARVE_FLAT_M + 3 ? bed : g;
      data.ground[i] = Math.min(Math.max(want, g - STREAM_MAX_CARVE_M), g + STREAM_MAX_CARVE_M);
    }
  }

  let hidden = 0;
  for (const run of runs) for (let k = 0; k < run.x.length; k++) if (data.groundAt(run.x[k], run.z[k]) > run.y[k] - 0.02) hidden++;
  return { runs, lengthKm: (points * STEP_M) / 1000, hidden: points ? hidden / points : 0, acc, ms: performance.now() - t0 };
}

export interface StreamMeshes {
  group: THREE.Group;
  update(camera: THREE.Camera): void;
}

/** Water ribbons and bank rocks, in tiles. */
export function createStreamMeshes(net: StreamNet, data: TerrainData, heights: HeightField, sky: Sky): StreamMeshes {
  const group = new THREE.Group();
  group.name = "streams";
  const water = waterMaterial(heights, sky);
  const rockGeo = rockGeometry();
  const rock = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.55 });
  rock.name = "stream-rocks";
  rock.aoNode = varying(mix(1, heights.canopyAO(positionWorld), 0.55), "vRockAO");
  // Moss on the upper faces (realism plan J2): green on top, more under the canopy (damp, shaded) than in the open.
  // The instance colour (wet dark / dry pale grey) multiplies this, so the tint is relative. GUESS (no photos of
  // these banks; the Leme photo shows brown stones in the open, mossy ones are typical in montane forest).
  {
    const top: N = smoothstep(0.25, 0.75, normalWorld.y);
    const shaded: N = float(1).sub(heights.canopyAO(positionWorld));
    rock.colorNode = mix(vec3(1, 1, 1), vec3(0.7, 1.15, 0.45), top.mul(mix(0.2, 0.7, shaded)));
  }

  // Split runs into tiles (each piece keeps one point of overlap, so there are no gaps).
  const tiles = new Map<string, { cx: number; cz: number; pieces: Run[]; rocks: number[] }>();
  const tileOf = (x: number, z: number) => {
    const cx = Math.floor(x / TILE_M), cz = Math.floor(z / TILE_M), key = `${cx},${cz}`;
    let t = tiles.get(key);
    if (!t) { t = { cx, cz, pieces: [], rocks: [] }; tiles.set(key, t); }
    return t;
  };
  let seed = 9871;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  for (const run of net.runs) {
    const m = run.x.length;
    let start = 0;
    let key = tileOf(run.x[0], run.z[0]);
    for (let k = 1; k <= m; k++) {
      const t = k < m ? tileOf(run.x[k], run.z[k]) : null;
      if (t !== key) {
        const end = Math.min(k + 1, m);
        key.pieces.push(slice(run, start, end));
        start = k;
        if (t) key = t;
      }
    }
    // Rocks (realism plan J2): along the banks, and in the bed, partly under the water; more and bigger where the
    // stream is steep (riffles and cascades run over stones), fewer on the flat (sand and mud settle). Slope over
    // about 40 m, as for the white water. Sizes and numbers are GUESSES.
    for (let k = 1; k < m - 1; k++) {
      const a8 = Math.max(0, k - 8), b8 = Math.min(m - 1, k + 8);
      const steep = Math.max(0, (run.y[a8] - run.y[b8]) / Math.max(STEP_M * (b8 - a8), 1));
      const rocky = Math.min(1, steep / 0.25); // 0 flat .. 1 a steep, rocky stretch
      if (rnd() > 0.35 + 0.55 * rocky) continue;
      const tx = run.x[k + 1] - run.x[k - 1], tz = run.z[k + 1] - run.z[k - 1], tl = Math.hypot(tx, tz) || 1;
      const inBed = rnd() < 0.25 + 0.35 * rocky;
      const side = rnd() < 0.5 ? -1 : 1;
      const off = inBed ? (rnd() - 0.5) * run.half[k] * 1.6 : side * (run.half[k] * (0.7 + 0.5 * rnd()) + rnd() * 1.8);
      const x = run.x[k] - (tz / tl) * off, z = run.z[k] + (tx / tl) * off;
      const size = (0.2 + 0.6 * Math.pow(rnd(), 2)) * (1 + 1.2 * rocky);
      const g = data.groundAt(x, z);
      // Bed stones sit in the water with their tops out; bank stones half sunk in the ground.
      const y = inBed ? Math.min(g, run.y[k] - size * 0.08) : g - size * 0.12;
      const wet = inBed || g < run.y[k] + 0.35 ? 1 : 0;
      tileOf(run.x[k], run.z[k]).rocks.push(x, y, z, size, rnd() * Math.PI * 2, wet, rnd());
    }
  }

  type Tile = { cx: number; cz: number; water: THREE.Mesh; rocks: THREE.InstancedMesh | null };
  const built: Tile[] = [];
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const dry = new THREE.Color(0.13, 0.12, 0.105), wetC = new THREE.Color(0.05, 0.046, 0.04);
  for (const t of tiles.values()) {
    const geo = ribbonGeometry(t.pieces, data);
    const mesh = new THREE.Mesh(geo, water);
    mesh.name = `stream-water-${t.cx}-${t.cz}`;
    mesh.receiveShadow = true;
    group.add(mesh);
    let rocks: THREE.InstancedMesh | null = null;
    const count = t.rocks.length / 7;
    if (count > 0) {
      rocks = new THREE.InstancedMesh(rockGeo, rock, count);
      rocks.name = `stream-rocks-${t.cx}-${t.cz}`;
      rocks.receiveShadow = true;
      const c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const [x, y, z, size, yaw, wet, v] = t.rocks.slice(i * 7, i * 7 + 7);
        e.set((v - 0.5) * 0.5, yaw, (v - 0.5) * 0.3);
        q.setFromEuler(e);
        s.set(size * (1 + 0.6 * v), size * 0.6, size * (0.8 + 0.5 * (1 - v)));
        mtx.compose(p.set(x, y, z), q, s);
        rocks.setMatrixAt(i, mtx);
        rocks.setColorAt(i, c.copy(wet ? wetC : dry).multiplyScalar(0.85 + 0.3 * v));
      }
      rocks.computeBoundingSphere();
      group.add(rocks);
    }
    built.push({ cx: (t.cx + 0.5) * TILE_M, cz: (t.cz + 0.5) * TILE_M, water: mesh, rocks });
  }

  const reach = TILE_M * 0.71;
  return {
    group,
    update(camera) {
      for (const t of built) {
        const d = Math.hypot(camera.position.x - t.cx, camera.position.z - t.cz);
        t.water.visible = d < STREAM_VISIBLE_M + reach;
        if (t.rocks) t.rocks.visible = d < STREAM_ROCKS_M + reach;
      }
    },
  };
}

/**
 * Forest stream water (realism plan J1). Tea-brown water over a muddy bed: the bed shows through in the shallows
 * at the edges, the middle is deeper and darker, and the water fades out at the shore instead of ending in a
 * line. Ripples are long and soft, running downstream; the sky (in the open) or the dark canopy (under trees) is
 * reflected more at low angles (Fresnel); white water where the stream is steep. Colours are GUESSES set from the
 * Leme waterfall photo (a brown pool) and darkened for clearer dry-season water.
 */
function waterMaterial(heights: HeightField, sky: Sky): THREE.MeshStandardNodeMaterial {
  // The light on the body colour uses a smooth, rough-ish surface: sharp sun highlights off the rippled normals at
  // low angles came out as pixel sparkle. The ripples drive the reflection (emissive) only.
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0, transparent: true, depthWrite: false });
  mat.name = "stream-water";
  // The water's edge sits only centimetres above the bank; pull the water forward in the depth test so the two do
  // not fight pixel by pixel at a distance (it showed as grain).
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -2;
  mat.polygonOffsetUnits = -4;
  const flowDir: N = attribute("flowDir", "vec2");
  const across: N = attribute("across", "float");
  const steep: N = attribute("steep", "float");
  const t: N = wind.time;
  // Flow frame: s along the stream, c across it, so ripples stretch along the flow and run downstream.
  const xz: N = vec2(positionWorld.x, positionWorld.z);
  // Wrapped to 256 m: at map scale (thousands of metres, times the noise scales) the noise lost precision and
  // returned pixel-by-pixel garbage, seen as grain. The wrap seam every 256 m is hidden in the flow.
  const s: N = dot(xz, flowDir).mod(256), c: N = dot(xz, vec2(flowDir.y.negate(), flowDir.x)).mod(256);
  const speed: N = float(STREAM_FLOW_SPEED).add(steep.mul(3));
  const along: N = s.sub(t.mul(speed));
  // Ripples from a few crossed sine waves, stretched along the flow (smooth by construction: the noise function gave
  // pixel grain on the water), with slow phase drift.
  const w1: N = sin(along.mul(0.9).add(c.mul(0.7)).add(t.mul(0.4))).add(sin(along.mul(0.55).sub(c.mul(1.3)).add(1.7)).mul(0.6));
  const w2: N = sin(c.mul(2.1).add(sin(along.mul(0.4)).mul(1.5)).add(t.mul(0.6))).add(sin(along.mul(1.9).add(c.mul(0.9)).add(2.3)).mul(0.5));
  const w3: N = sin(along.mul(2.7).sub(c.mul(1.7)).add(t.mul(1.1))).add(sin(c.mul(4.3).add(along.mul(0.8)).add(0.6)).mul(0.6));
  const w4: N = sin(along.mul(3.9).add(c.mul(2.6)).sub(t.mul(0.9))).add(sin(c.mul(5.7).sub(along.mul(1.3)).add(4.1)).mul(0.5));
  const n1: N = vec3(w1, 0, w2).mul(0.6);
  const n2: N = vec3(w3, 0, w4).mul(0.6);
  // Each ripple size fades out before it is finer than a pixel (at low angles one pixel spans metres of water,
  // and ripples finer than that flicker into grain), as the ground detail does (terrainMesh.ts).
  const footprint: N = max(dFdx(xz).length(), dFdy(xz).length());
  const dk: N = positionWorld.sub(cameraPosition).length();
  const k1: N = float(1).sub(smoothstep(0.25, 0.8, footprint.mul(0.35))).mul(float(1).sub(smoothstep(25, 60, dk)));
  const k2: N = float(1).sub(smoothstep(0.25, 0.8, footprint.mul(1.0))).mul(float(1).sub(smoothstep(8, 25, dk)));
  const amp: N = float(0.08).add(smoothstep(0.12, 0.35, steep).mul(0.12));
  const nW: N = normalize(vec3(n1.x.mul(amp).mul(k1).add(n2.x.mul(amp.mul(0.5)).mul(k2)), 1,
    n1.z.mul(amp).mul(k1).add(n2.z.mul(amp.mul(0.5)).mul(k2))));
  // Body colour: muddy bed in the shallows, darker tea-brown in the middle.
  const deep: N = float(1).sub(smoothstep(0.0, 0.62, across));
  // Water absorbs most light: even the shallows over a muddy bed are dark; the middle darker still.
  const bed: N = vec3(0.04, 0.031, 0.02);
  const body: N = mix(bed, vec3(0.011, 0.009, 0.006), deep);
  // White water where it is steep: streaks running fast downstream.
  // Riffles where the stream is steep: lighter, frothier water, evenly (a streak pattern broke up into grain and
  // moire at the distances streams are seen from).
  const white: N = smoothstep(0.15, 0.4, steep).mul(0.1).mul(float(1).sub(smoothstep(0.55, 0.9, across)));
  mat.colorNode = mix(body, vec3(0.78, 0.8, 0.8), white);
  const V: N = normalize(positionWorld.sub(cameraPosition));
  const cosT: N = max(dot(V.negate(), nW), 0);
  const fresnel: N = float(0.02).add(float(0.95).mul(pow(float(1).sub(cosT), 5))).mul(float(1).sub(white));
  // Under the canopy the water mirrors dark leaves, in the open the sky.
  // Under the canopy the water mirrors dark leaves, in the open the sky (canopy cover from the height data).
  const open: N = smoothstep(AO_FLOOR, 1, heights.canopyAO(positionWorld));
  // The reflected ray is lifted off the horizon: near it the cloud detail is squeezed into pixel-sized grain, and
  // round a forest stream the low sky is trees anyway.
  const R: N = reflect(V, nW);
  const mirrored: N = mix(vec3(0.014, 0.02, 0.011), sky.skyColour(normalize(vec3(R.x, max(R.y, 0.3), R.z))), open);
  // Sun glints off the ripples (dimmed under the canopy, where most of the sun is blocked).
  const sunDir: N = uniform(sky.sun.direction.clone().normalize());
  const glint: N = pow(max(dot(R, sunDir), 0), 220).mul(open).mul(3);
  mat.emissiveNode = mirrored.mul(fresnel).add(vec3(1, 0.95, 0.85).mul(glint));
  mat.aoNode = varying(heights.canopyAO(positionWorld), "vWaterShade");
  // Fade out over the shore, so the bank meets wet ground, not a cut edge.
  mat.opacityNode = float(1).sub(smoothstep(0.5, 0.95, across)).mul(0.96).add(white.mul(0.04));
  return mat;
}

/** A flat ribbon across each stream, its edges sloping down under the banks. */
function ribbonGeometry(pieces: Run[], data: TerrainData): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], flowDir: number[] = [], across: number[] = [], steep: number[] = [], idx: number[] = [];
  for (const r of pieces) {
    const m = r.x.length;
    const base = pos.length / 3;
    for (let k = 0; k < m; k++) {
      const a = Math.max(0, k - 1), b = Math.min(m - 1, k + 1);
      let tx = r.x[b] - r.x[a], tz = r.z[b] - r.z[a];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const px = -tz, pz = tx; // across the stream
      const h = r.half[k];
      // Slope of the water surface here (drop per metre) over about 40 m, for white water where it is steep: the traced
      // surface falls in small steps, and over a few metres every step looked like a rapid.
      const a8 = Math.max(0, k - 8), b8 = Math.min(m - 1, k + 8);
      let run = 0;
      for (let j = a8; j < b8; j++) run += Math.hypot(r.x[j + 1] - r.x[j], r.z[j + 1] - r.z[j]);
      const sl = Math.max(0, (r.y[a8] - r.y[b8]) / Math.max(run, 1));
      // Five points across: shore, edge, middle, edge, shore. "across" is 0 in the middle, about 0.6 at the water's
      // edge and 1 at the shore line under the bank, so the water can be deeper in the middle and fade at the edge.
      const edgeA = h / (h + SHORE_WIDTH_M);
      for (const [o, dy, ac] of [[-h - SHORE_WIDTH_M, -SHORE_DROP_M, 1], [-h, 0, edgeA], [0, 0, 0], [h, 0, edgeA],
        [h + SHORE_WIDTH_M, -SHORE_DROP_M, 1]]) {
        const vx = r.x[k] + px * o, vz = r.z[k] + pz * o;
        // The sloping shore edge never stands above the bank beside it (no floating slab edges), and where the bank
        // is lower than the water (a pool on the 10 m cells) the water's edge comes down to meet it.
        const g = data.groundAt(vx, vz);
        const vy = dy < 0 ? Math.min(r.y[k] + dy, g - 0.05) : o === 0 ? r.y[k] : Math.min(r.y[k], g + 0.03);
        pos.push(vx, vy, vz);
        nor.push(0, 1, 0);
        flowDir.push(tx, tz);
        across.push(ac);
        steep.push(sl);
      }
      if (k < m - 1) {
        const v = base + k * 5;
        for (let j = 0; j < 4; j++) idx.push(v + j, v + j + 1, v + j + 5, v + j + 1, v + j + 6, v + j + 5); // facing up
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("flowDir", new THREE.Float32BufferAttribute(flowDir, 2));
  g.setAttribute("across", new THREE.Float32BufferAttribute(across, 1));
  g.setAttribute("steep", new THREE.Float32BufferAttribute(steep, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** A lumpy, roughly rounded stone, 1 m across before scaling (80 triangles). */
export function rockGeometry(): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 1);
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  g = mergeVertices(g);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.5 * (1 + 0.18 * Math.sin(x * 4.1 + y * 2.3) + 0.14 * Math.sin(z * 5.3 - x * 1.7) + 0.1 * Math.sin(y * 7.1 + z * 3.1));
    p.setXYZ(i, x * k, Math.max(y, -0.3) * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * On the 10 m grid the traced path can run a few metres up the side of its valley. Move each point sideways to
 * the lowest ground within SNAP_M (a slight pull to the middle), smoothed along the stream.
 */
function snapToFloor(data: TerrainData, x: Float32Array, z: Float32Array): void {
  const SNAP_M = 8, m = x.length;
  const off = new Float32Array(m), px = new Float32Array(m), pz = new Float32Array(m);
  for (let k = 0; k < m; k++) {
    const a = Math.max(0, k - 2), b = Math.min(m - 1, k + 2);
    const tx = x[b] - x[a], tz = z[b] - z[a], tl = Math.hypot(tx, tz) || 1;
    px[k] = -tz / tl; pz[k] = tx / tl;
    let best = Infinity;
    for (let o = -SNAP_M; o <= SNAP_M; o += 1) {
      const h = data.groundAt(x[k] + px[k] * o, z[k] + pz[k] * o) + 0.03 * Math.abs(o);
      if (h < best) { best = h; off[k] = o; }
    }
  }
  for (let k = 0; k < m; k++) {
    let s = 0, w = 0;
    for (let j = Math.max(0, k - 3); j <= Math.min(m - 1, k + 3); j++) { s += off[j]; w++; }
    const o = s / w;
    x[k] += px[k] * o; z[k] += pz[k] * o;
  }
}

/** Closest non-increasing sequence to v (least squares): pool adjacent violators. */
function downhillFit(v: Float32Array): Float32Array {
  const mean: number[] = [], count: number[] = [];
  for (let i = 0; i < v.length; i++) {
    mean.push(v[i]); count.push(1);
    while (mean.length > 1 && mean[mean.length - 1] > mean[mean.length - 2]) {
      const c = count.pop()!, m = mean.pop()!;
      const j = mean.length - 1;
      mean[j] = (mean[j] * count[j] + m * c) / (count[j] + c);
      count[j] += c;
    }
  }
  const out = new Float32Array(v.length);
  let k = 0;
  for (let b = 0; b < mean.length; b++) for (let c = 0; c < count[b]; c++) out[k++] = mean[b];
  return out;
}

function slice(r: Run, a: number, b: number): Run {
  return { x: r.x.slice(a, b), z: r.z.slice(a, b), y: r.y.slice(a, b), half: r.half.slice(a, b) };
}

function chaikin(p: number[][]): number[][] {
  if (p.length < 3) return p;
  const out = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    out.push(a.map((v, j) => 0.75 * v + 0.25 * b[j]), a.map((v, j) => 0.25 * v + 0.75 * b[j]));
  }
  out.push(p[p.length - 1]);
  return out;
}

function resample(p: number[][], step: number): number[][] {
  const out = [p[0]];
  let carry = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = step - carry;
    while (t <= len) {
      const f = t / len;
      out.push(a.map((v, j) => v + (b[j] - v) * f));
      t += step;
    }
    carry = len - (t - step);
  }
  const last = p[p.length - 1], prev = out[out.length - 1];
  if (Math.hypot(last[0] - prev[0], last[1] - prev[1]) > step * 0.3) out.push(last);
  return out;
}

/**
 * Flow on the ground: fill pits (priority flood with a small rise, Barnes et al. 2014), give each cell the
 * neighbour of steepest descent (D8), then add up catchment cells downstream in topological order.
 */
function flow(ground: Float32Array, W: number, H: number): { acc: Float32Array; rec: Int32Array } {
  const n = W * H;
  const f = new Float64Array(ground);
  const done = new Uint8Array(n);
  // Min-heap of cell indices keyed on f.
  const heap = new Int32Array(n);
  let size = 0;
  const push = (i: number) => {
    let k = size++;
    while (k > 0) {
      const parent = (k - 1) >> 1;
      if (f[heap[parent]] <= f[i]) break;
      heap[k] = heap[parent];
      k = parent;
    }
    heap[k] = i;
  };
  const pop = (): number => {
    const top = heap[0], last = heap[--size];
    let k = 0;
    for (;;) {
      let c = 2 * k + 1;
      if (c >= size) break;
      if (c + 1 < size && f[heap[c + 1]] < f[heap[c]]) c++;
      if (f[heap[c]] >= f[last]) break;
      heap[k] = heap[c];
      k = c;
    }
    heap[k] = last;
    return top;
  };
  const pit = new Int32Array(n);
  let pitHead = 0, pitTail = 0;
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      if (x === 0 || z === 0 || x === W - 1 || z === H - 1) { const i = z * W + x; done[i] = 1; push(i); }
    }
  }
  const DX = [-1, 0, 1, -1, 1, -1, 0, 1], DZ = [-1, -1, -1, 0, 0, 1, 1, 1];
  while (size > 0 || pitHead < pitTail) {
    const c = pitHead < pitTail ? pit[pitHead++] : pop();
    const cx = c % W, cz = (c - cx) / W;
    for (let d = 0; d < 8; d++) {
      const x = cx + DX[d], z = cz + DZ[d];
      if (x < 0 || z < 0 || x >= W || z >= H) continue;
      const i = z * W + x;
      if (done[i]) continue;
      done[i] = 1;
      if (f[i] <= f[c]) { f[i] = f[c] + 1e-4; pit[pitTail++] = i; } else push(i);
    }
  }

  const rec = new Int32Array(n).fill(-1);
  const indeg = new Int32Array(n);
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = z * W + x;
      let best = 0, r = -1;
      for (let d = 0; d < 8; d++) {
        const xx = x + DX[d], zz = z + DZ[d];
        if (xx < 0 || zz < 0 || xx >= W || zz >= H) continue;
        const j = zz * W + xx;
        const s = (f[i] - f[j]) / (DX[d] && DZ[d] ? Math.SQRT2 : 1);
        if (s > best) { best = s; r = j; }
      }
      rec[i] = r;
      if (r >= 0) indeg[r]++;
    }
  }
  const acc = new Float32Array(n).fill(1);
  const queue = new Int32Array(n);
  let qh = 0, qt = 0;
  for (let i = 0; i < n; i++) if (indeg[i] === 0) queue[qt++] = i;
  while (qh < qt) {
    const i = queue[qh++], r = rec[i];
    if (r < 0) continue;
    acc[r] += acc[i];
    if (--indeg[r] === 0) queue[qt++] = r;
  }
  return { acc, rec };
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
