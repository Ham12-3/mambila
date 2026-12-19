// Footpaths (realism plan D2): bare red-earth paths between the farms and settlements in the land cover, out to the
// edge of the map along the ridges, crossing streams where they must, avoiding steep ground and the forest.
//
// From the photos (reference/photos/08-farms-cattle-villages/ -12 and settlements-14): paths and tracks are bare,
// orange-red laterite in the dry season, worn below the grass. The network is made up: there is no path data for the
// area, so the routes are the cheapest walk over the real heights (least-cost paths on a 20 m grid, A*), between
// clusters of farm and built land and a few ridge exits at the map edge, joined as a minimum spanning tree plus a
// few loops. Routes share the ground they have already worn (walking an existing path is cheaper), so they merge
// into trunks. Widths, costs and colours are GUESSES.
import * as THREE from "three/webgpu";
import { abs, attribute, cameraPosition, float, max, mix, positionLocal, sin, smoothstep, varying, vec3 } from "three/tsl";
import { PATH_COLOUR, PATH_MIN_PX_M, PATH_VISIBLE_M, PATH_WIDTH_M } from "./config";
import type { TerrainData } from "./terrainData";
import { WET } from "./season";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

const FOREST = 10, FARM = 40, BUILT = 50;
const CELL = 2; // routing cells per side, in data cells (20 m)
const TILE_M = 1000;

export interface PathLine { x: Float32Array; z: Float32Array; width: number }

export interface Paths {
  lines: PathLine[];
  lengthKm: number;
  ms: number;
}

/** Trace the paths and thin the grass along them (data.bare). Call before the grass is built. */
export function tracePaths(data: TerrainData): Paths {
  const t0 = performance.now();
  const { width_px: W, height_px: H, metres_per_pixel: mpp } = data.info;
  const GW = Math.ceil(W / CELL), GH = Math.ceil(H / CELL), gm = mpp * CELL, n = GW * GH;
  // Per routing cell: height, forest share, wet share, farm/built share.
  const h = new Float32Array(n), forest = new Float32Array(n), wet = new Float32Array(n), farm = new Float32Array(n);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i, g = Math.floor(j / CELL) * GW + Math.floor(i / CELL), c = data.classes[k];
      h[g] += data.ground[k] / (CELL * CELL);
      if (c === FOREST) forest[g] += 1 / (CELL * CELL);
      if (c === FARM || c === BUILT) farm[g] += 1 / (CELL * CELL);
      wet[g] = Math.max(wet[g], data.wet[k]);
    }
  }

  // --- nodes: clusters of farm and built land, and ridge exits at the map edge ---
  const nodes: [number, number][] = [];
  const BLOCK = 5; // routing cells (100 m)
  const blocks: { gi: number; gj: number; v: number }[] = [];
  for (let bj = 0; bj < GH; bj += BLOCK) {
    for (let bi = 0; bi < GW; bi += BLOCK) {
      let v = 0, bestF = -1, best = [bi, bj];
      for (let j = bj; j < Math.min(GH, bj + BLOCK); j++) for (let i = bi; i < Math.min(GW, bi + BLOCK); i++) {
        v += farm[j * GW + i];
        if (farm[j * GW + i] > bestF) { bestF = farm[j * GW + i]; best = [i, j]; }
      }
      if (v >= 1.5) blocks.push({ gi: best[0], gj: best[1], v });
    }
  }
  blocks.sort((a, b) => b.v - a.v);
  for (const b of blocks) {
    if (nodes.length >= 24) break;
    if (nodes.some(([i, j]) => Math.hypot(i - b.gi, j - b.gj) * gm < 600)) continue;
    nodes.push([b.gi, b.gj]);
  }
  // Ridge tops on open grass, where herders' tracks run: local highs over about 600 m, at least 1.5 km apart.
  const tops: { i: number; j: number; s: number }[] = [];
  for (let j = 15; j < GH - 15; j += 6) {
    for (let i = 15; i < GW - 15; i += 6) {
      const k = j * GW + i;
      if (forest[k] > 0.1 || wet[k] > 0.2) continue;
      let higher = false, sum = 0, cnt = 0;
      for (let dj = -15; dj <= 15 && !higher; dj += 5) for (let di = -15; di <= 15; di += 5) {
        const v = h[(j + dj) * GW + i + di];
        if (v > h[k]) { higher = true; break; }
        sum += v; cnt++;
      }
      if (!higher) tops.push({ i, j, s: h[k] - sum / cnt });
    }
  }
  tops.sort((a, b) => b.s - a.s);
  for (const t of tops) {
    if (nodes.length >= 36) break;
    if (nodes.some(([i, j]) => Math.hypot(i - t.i, j - t.j) * gm < 1500)) continue;
    nodes.push([t.i, t.j]);
  }
  // Ridge exits: along each edge, open ground standing above its surroundings, at least 2.5 km apart.
  const exits: { i: number; j: number; s: number }[] = [];
  const edgeCells: [number, number][] = [];
  for (let i = 2; i < GW - 2; i += 5) edgeCells.push([i, 1], [i, GH - 2]);
  for (let j = 2; j < GH - 2; j += 5) edgeCells.push([1, j], [GW - 2, j]);
  for (const [i, j] of edgeCells) {
    const k = j * GW + i;
    if (forest[k] > 0.2 || wet[k] > 0.3) continue;
    let sum = 0, cnt = 0;
    for (let d = -30; d <= 30; d += 6) {
      const ii = Math.min(GW - 1, Math.max(0, i + (j === 1 || j === GH - 2 ? d : 0)));
      const jj = Math.min(GH - 1, Math.max(0, j + (i === 1 || i === GW - 2 ? d : 0)));
      sum += h[jj * GW + ii]; cnt++;
    }
    exits.push({ i, j, s: h[k] - sum / cnt });
  }
  exits.sort((a, b) => b.s - a.s);
  let nExit = 0;
  const hubs = nodes.length;
  for (const e of exits) {
    if (nExit >= 8) break;
    if (nodes.some(([i, j]) => Math.hypot(i - e.i, j - e.j) * gm < 2500)) continue;
    nodes.push([e.i, e.j]);
    nExit++;
  }

  // --- which pairs to join: a minimum spanning tree of the farm clusters, plus each to its next nearest within 3 km
  // (loops); each exit to its nearest cluster (exits joined to each other ran along the map's edge) ---
  const pairs: [number, number][] = [];
  const inTree = new Set<number>([0]);
  while (inTree.size < hubs) {
    let best: [number, number] = [-1, -1], bd = Infinity;
    for (const a of inTree) for (let b = 0; b < hubs; b++) {
      if (inTree.has(b)) continue;
      const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
      if (d < bd) { bd = d; best = [a, b]; }
    }
    pairs.push(best);
    inTree.add(best[1]);
  }
  for (let a = hubs; a < nodes.length; a++) {
    let best = 0, bd = Infinity;
    for (let b = 0; b < hubs; b++) {
      const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
      if (d < bd) { bd = d; best = b; }
    }
    pairs.push([a, best]);
  }
  for (let a = 0; a < hubs; a++) {
    const near = nodes.slice(0, hubs).map((p, b) => [b, Math.hypot(p[0] - nodes[a][0], p[1] - nodes[a][1])]).filter(([b]) => b !== a)
      .sort((x, y) => x[1] - y[1]);
    for (const [b, d] of near.slice(0, 2)) {
      if (d * gm > 3000) continue;
      if (pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) continue;
      pairs.push([a, b as number]);
      break;
    }
  }

  // --- least-cost routes (A*), reusing worn ground ---
  const used = new Uint16Array(n);
  const cost = new Float32Array(n), from = new Int32Array(n), closed = new Uint8Array(n);
  const heap = new MinHeap(n);
  // Rough ground: a smooth random cost field (tens of metres to a few hundred), so routes over the level plateau
  // meander as worn paths do, instead of running dead straight.
  const rough = new Float32Array(n);
  const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    let r = 0;
    for (const [cell, amp] of [[12, 0.6], [4, 0.4]] as const) {
      const fx = i / cell, fz = j / cell, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
      const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
      r += amp * ((hash(ix, iz) * (1 - sx) + hash(ix + 1, iz) * sx) * (1 - sz) + (hash(ix, iz + 1) * (1 - sx) + hash(ix + 1, iz + 1) * sx) * sz);
    }
    // The map's edge is costly to walk along (it is not the end of the world, only of the data).
    const edge = Math.min(i, j, GW - 1 - i, GH - 1 - j);
    rough[j * GW + i] = 0.6 * r + (edge < 8 ? 2 * (1 - edge / 8) : 0);
  }
  const stepCost = (a: number, b: number, dist: number) => {
    const grade = Math.abs(h[b] - h[a]) / dist;
    const terrain = 1 + rough[b] + 30 * grade * grade + (grade > 0.45 ? 40 : 0) + 12 * forest[b] + 4 * wet[b];
    return dist * terrain * (used[b] > 0 ? 0.35 : 1);
  };
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const routes: number[][] = [];
  for (const [a, b] of pairs) {
    const s = nodes[a][1] * GW + nodes[a][0], goal = nodes[b][1] * GW + nodes[b][0];
    const gx = nodes[b][0], gz = nodes[b][1];
    cost.fill(Infinity); closed.fill(0); heap.clear();
    cost[s] = 0; from[s] = -1;
    heap.push(s, 0);
    while (heap.size) {
      const c = heap.pop();
      if (c === goal) break;
      if (closed[c]) continue;
      closed[c] = 1;
      const ci = c % GW, cj = (c - ci) / GW;
      for (const [di, dj] of dirs) {
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
        const nb = nj * GW + ni;
        if (closed[nb]) continue;
        const nc = cost[c] + stepCost(c, nb, gm * (di && dj ? Math.SQRT2 : 1));
        if (nc < cost[nb]) {
          cost[nb] = nc; from[nb] = c;
          heap.push(nb, nc + 0.35 * gm * Math.hypot(ni - gx, nj - gz));
        }
      }
    }
    if (!Number.isFinite(cost[goal])) continue;
    const route: number[] = [];
    for (let c = goal; c >= 0; c = from[c]) { route.push(c); used[c]++; }
    routes.push(route.reverse());
  }

  // --- smooth lines; trunks (ground used by several routes) are wider ---
  const lines: PathLine[] = [];
  let length = 0;
  for (const route of routes) {
    let pts = route.map((c) => [((c % GW) + 0.5) * gm, (Math.floor(c / GW) + 0.5) * gm, used[c]]);
    for (let it = 0; it < 3; it++) { // Chaikin corner cutting
      const out = [pts[0]];
      for (let k = 0; k < pts.length - 1; k++) {
        const [x0, z0, u0] = pts[k], [x1, z1, u1] = pts[k + 1];
        out.push([0.75 * x0 + 0.25 * x1, 0.75 * z0 + 0.25 * z1, Math.min(u0, u1)], [0.25 * x0 + 0.75 * x1, 0.25 * z0 + 0.75 * z1, Math.min(u0, u1)]);
      }
      out.push(pts[pts.length - 1]);
      pts = out;
    }
    // Resample every 2.5 m with a small meander, so a path does not run dead straight.
    const xs: number[] = [], zs: number[] = [];
    let s = 0, wsum = 0, wn = 0;
    const ph = pts[0][0] * 0.013 + pts[0][1] * 0.007;
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, z0, u] = pts[k], [x1, z1] = pts[k + 1];
      const seg = Math.hypot(x1 - x0, z1 - z0);
      const tx = (x1 - x0) / (seg || 1), tz = (z1 - z0) / (seg || 1);
      for (let d = 0; d < seg; d += 2.5) {
        const m = Math.sin((s + d) / 23 + ph) * 0.9 + Math.sin((s + d) / 7.3 + ph * 3) * 0.3;
        xs.push(x0 + tx * d - tz * m);
        zs.push(z0 + tz * d + tx * m);
        wsum += u; wn++;
      }
      s += seg;
    }
    if (xs.length < 4) continue;
    length += s;
    lines.push({ x: new Float32Array(xs), z: new Float32Array(zs), width: PATH_WIDTH_M[0] + (PATH_WIDTH_M[1] - PATH_WIDTH_M[0]) * Math.min(1, (wsum / wn - 1) / 3) });
    // Worn ground: grass thins along the path (grass.ts reads data.bare).
    for (let k = 0; k < xs.length; k += 2) {
      const ci = Math.floor(xs[k] / mpp), cj = Math.floor(zs[k] / mpp);
      if (ci >= 0 && cj >= 0 && ci < W && cj < H) data.bare[cj * W + ci] = Math.max(data.bare[cj * W + ci], 0.6);
    }
  }
  return { lines, lengthKm: length / 1000, ms: performance.now() - t0 };
}

export interface PathMeshes {
  group: THREE.Group;
  update(camera: THREE.Camera): void;
}

/** How a set of ribbons looks: footpaths by default; roads (roads.ts) are wider, with wheel ruts or tarmac. */
export interface RibbonStyle {
  name: string;
  colour: [number, number, number];
  visibleM: number;
  /** Two darker worn lines a third of the way out from the middle (wheel ruts on earth roads). */
  ruts?: boolean;
  /** Shade of the strip's middle against its edges (footpaths: compacted and paler in the middle). */
  middle?: number;
}
const FOOTPATH: RibbonStyle = { name: "paths", colour: PATH_COLOUR, visibleM: PATH_VISIBLE_M, middle: 1.12 };

/** The paths as thin ribbons lying on the drawn ground, in tiles hidden past style.visibleM. */
export function createPathMeshes(paths: Paths, data: TerrainData, style: RibbonStyle = FOOTPATH): PathMeshes {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  material.name = style.name;
  material.transparent = true;
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -2;
  // Far off a path is narrower than a pixel and would flicker away: its strip widens to about a pixel and a half and
  // fades by as much, so it keeps the same weight on screen (as thin lines are drawn).
  const aAcross: N = attribute("across", "float"), aSide: N = attribute("side", "vec2"), aHalf: N = attribute("halfWidth", "float"); // not "half": a reserved word in GLSL (WebGL2)
  const dist: N = positionLocal.sub(cameraPosition).length();
  const want: N = max(aHalf, dist.mul(PATH_MIN_PX_M));
  // Lifted a little more with distance: far off the terrain is drawn from coarser triangles that rise above the strip
  // in places, and polygon offset does nothing with the logarithmic depth buffer (it writes depth itself).
  material.positionNode = positionLocal.add(vec3(aSide.x, 0, aSide.y).mul(aAcross).mul(want.sub(aHalf)))
    .add(vec3(0, max(dist.mul(0.0015).sub(0.04), 0), 0));
  const thin: N = varying(aHalf.div(want), "vPathThin");
  const across: N = varying(aAcross, "vPathAcross");
  const along: N = varying(attribute("along", "float"), "vPathAlong");
  // Worn and compacted in the middle, soft edges into the grass; patches where it is fainter (less used).
  const wear: N = sin(along.mul(0.11)).mul(0.5).add(sin(along.mul(0.037).add(2.1)).mul(0.5)).mul(0.5).add(0.5);
  // Wet season: darker, wetter earth.
  const ruts: N = style.ruts ? float(1).sub(smoothstep(0.12, 0.0, abs(abs(across).sub(0.42))).mul(0.3)) : float(1);
  material.colorNode = vec3(...style.colour).mul(WET ? 0.7 : 1).mul(mix(0.85, 1.15, wear)).mul(mix(style.middle ?? 1.12, 0.85, abs(across))).mul(ruts);
  // Tarmac is all there; earth roads and paths fade where they are less worn.
  material.opacityNode = smoothstep(float(1), float(0.4), abs(across)).mul(style.name === "roads-paved" ? float(1) : mix(0.7, 1, wear)).mul(thin);

  type Tile = { pos: number[]; acr: number[]; alo: number[]; side: number[]; half: number[]; idx: number[]; cx: number; cz: number };
  const tiles = new Map<string, Tile>();
  const tileAt = (x: number, z: number): Tile => {
    const cx = Math.floor(x / TILE_M), cz = Math.floor(z / TILE_M), key = `${cx},${cz}`;
    let t = tiles.get(key);
    if (!t) { t = { pos: [], acr: [], alo: [], side: [], half: [], idx: [], cx, cz }; tiles.set(key, t); }
    return t;
  };
  for (const line of paths.lines) {
    const m = line.x.length, along = new Float32Array(m);
    for (let k = 1; k < m; k++) along[k] = along[k - 1] + Math.hypot(line.x[k] - line.x[k - 1], line.z[k] - line.z[k - 1]);
    const add = (t: Tile, k: number): number => {
      const a = Math.max(0, k - 1), b = Math.min(m - 1, k + 1);
      const tx = line.x[b] - line.x[a], tz = line.z[b] - line.z[a], tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl, half = line.width / 2, base = t.pos.length / 3;
      for (const side of [-1, 0, 1]) {
        const x = line.x[k] + nx * half * side, z = line.z[k] + nz * half * side;
        t.pos.push(x, data.groundAt(x, z) + 0.04, z);
        t.acr.push(side);
        t.alo.push(along[k]);
        t.side.push(nx, nz);
        t.half.push(half);
      }
      return base;
    };
    let cur: Tile | null = null, prev = -1;
    for (let k = 0; k < m; k++) {
      const t = tileAt(line.x[k], line.z[k]);
      if (t !== cur) { cur = t; prev = k > 0 ? add(cur, k - 1) : -1; } // repeat the last point so the strip joins
      const base = add(cur, k);
      // Counter-clockwise seen from above, so the faces point up.
      if (prev >= 0) cur.idx.push(prev, prev + 1, base, prev + 1, base + 1, base, prev + 1, prev + 2, base + 1, prev + 2, base + 2, base + 1);
      prev = base;
    }
  }
  const group = new THREE.Group();
  group.name = "paths";
  const built: { mesh: THREE.Mesh; cx: number; cz: number }[] = [];
  for (const t of tiles.values()) {
    if (!t.idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(t.pos, 3));
    g.setAttribute("across", new THREE.Float32BufferAttribute(t.acr, 1));
    g.setAttribute("along", new THREE.Float32BufferAttribute(t.alo, 1));
    g.setAttribute("side", new THREE.Float32BufferAttribute(t.side, 2));
    g.setAttribute("halfWidth", new THREE.Float32BufferAttribute(t.half, 1));
    g.setIndex(t.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 6; // strips widen with distance
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `${style.name}-${t.cx}-${t.cz}`;
    mesh.receiveShadow = true;
    mesh.renderOrder = style.name === "roads-paved" ? 2 : 1; // tarmac over its earth shoulders
    group.add(mesh);
    built.push({ mesh, cx: (t.cx + 0.5) * TILE_M, cz: (t.cz + 0.5) * TILE_M });
  }
  const reach = TILE_M * 0.71;
  return {
    group,
    update(camera) {
      for (const t of built) t.mesh.visible = Math.hypot(camera.position.x - t.cx, camera.position.z - t.cz) < style.visibleM + reach;
    },
  };
}

/** Binary min-heap of cell indices by priority (duplicates allowed; stale entries are skipped by the caller). */
class MinHeap {
  private keys: Float32Array;
  private vals: Int32Array;
  size = 0;
  constructor(cap: number) { this.keys = new Float32Array(cap * 4); this.vals = new Int32Array(cap * 4); }
  clear() { this.size = 0; }
  push(v: number, k: number) {
    if (this.size >= this.keys.length) {
      const nk = new Float32Array(this.keys.length * 2), nv = new Int32Array(this.vals.length * 2);
      nk.set(this.keys); nv.set(this.vals); this.keys = nk; this.vals = nv;
    }
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= k) break;
      this.keys[i] = this.keys[p]; this.vals[i] = this.vals[p]; i = p;
    }
    this.keys[i] = k; this.vals[i] = v;
  }
  pop(): number {
    const top = this.vals[0];
    const k = this.keys[--this.size], v = this.vals[this.size];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= this.size) break;
      if (c + 1 < this.size && this.keys[c + 1] < this.keys[c]) c++;
      if (this.keys[c] >= k) break;
      this.keys[i] = this.keys[c]; this.vals[i] = this.vals[c]; i = c;
    }
    this.keys[i] = k; this.vals[i] = v;
    return top;
  }
}
