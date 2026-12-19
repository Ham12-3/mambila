// Farm plots and their eucalyptus windbreaks (realism plan K3-K4).
//
// The land cover only says "farm" for each 10 m cell; the fields themselves are made up here, the same way on the
// GPU (the ground's plot pattern, groundMaterials.ts) and on the CPU (the windbreak trees along some plot edges,
// forest.ts), so the trees stand on the plots' edges. The farm land is cut into blocks BLOCK_M across, each turned
// to its own angle and cut into rectangular plots of its own size. Hashes use only small integers and fractions
// (no sin), so float32 on the GPU and float64 here agree.
//
// GUESSES (from the farm photos in reference/photos/08-farms-cattle-villages/, no field survey): plot sizes
// (about 40-70 m by 20-40 m), the shares of ridged soil, stubble and fallow, the row spacing, and which edges
// carry a line of trees.
import { cos, float, floor, fract, min, select, sin, vec2, vec4 } from "three/tsl";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

export const BLOCK_M = 360;
/** Share of plot lines (one direction, then the other) that carry a windbreak (GUESS). */
const WINDBREAK_P_U = 0.11, WINDBREAK_P_V = 0.07;
/** Along a windbreak line, the share of plot-long pieces with trees, and the tree spacing in metres (GUESS). */
const WINDBREAK_KEEP = 0.85, WINDBREAK_SPACING_M = 3.2;

const fr = (v: number) => v - Math.floor(v);
const blockHash = (bx: number, bz: number) => fr(bx * 0.7548777 + bz * 0.5698403 + 0.31);
const plotSize = (hb: number): [number, number] => [38 + 30 * fr(hb * 7.13), 22 + 18 * fr(hb * 3.71)];

/**
 * GPU: the plot at world xz. x: the plot's hash (0..1), y: a second hash, z: distance to the plot's edge (m),
 * w: the coordinate across the plot's rows (m).
 */
export function plotAt(xz: N): N {
  const b: N = floor(xz.div(BLOCK_M));
  const hb: N = fract(b.x.mul(0.7548777).add(b.y.mul(0.5698403)).add(0.31));
  const a: N = hb.mul(Math.PI);
  const d: N = xz.sub(b.add(0.5).mul(BLOCK_M));
  const ca: N = cos(a), sa: N = sin(a);
  const p: N = vec2(d.x.mul(ca).add(d.y.mul(sa)), d.y.mul(ca).sub(d.x.mul(sa)));
  const size: N = vec2(fract(hb.mul(7.13)).mul(30).add(38), fract(hb.mul(3.71)).mul(18).add(22));
  const q: N = p.div(size);
  const id: N = floor(q), f: N = fract(q);
  const hp: N = fract(id.x.mul(0.7548777).add(id.y.mul(0.5698403)).add(hb.mul(17.17)));
  const hp2: N = fract(hp.mul(7.77).add(0.123));
  const edge: N = min(min(f.x, float(1).sub(f.x)).mul(size.x), min(f.y, float(1).sub(f.y)).mul(size.y));
  return vec4(hp, hp2, edge, select(hp2.lessThan(0.65), p.y, p.x));
}

/** CPU: calls back with each windbreak tree position (and a 0..1 hash) inside x0 <= x < x1, z0 <= z < z1. */
export function windbreakTrees(x0: number, z0: number, x1: number, z1: number,
  cb: (x: number, z: number, h: number) => void): void {
  for (let bz = Math.floor(z0 / BLOCK_M); bz <= Math.floor((z1 - 1e-6) / BLOCK_M); bz++) {
    for (let bx = Math.floor(x0 / BLOCK_M); bx <= Math.floor((x1 - 1e-6) / BLOCK_M); bx++) {
      const hb = blockHash(bx, bz), a = hb * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
      const [sx, sz] = plotSize(hb);
      const cxB = (bx + 0.5) * BLOCK_M, czB = (bz + 0.5) * BLOCK_M, R = BLOCK_M * 0.71;
      const put = (u: number, v: number, h: number) => {
        const x = cxB + u * ca - v * sa, z = czB + u * sa + v * ca;
        if (x < x0 || x >= x1 || z < z0 || z >= z1) return;
        if (Math.floor(x / BLOCK_M) !== bx || Math.floor(z / BLOCK_M) !== bz) return;
        cb(x, z, h);
      };
      // Lines of constant u (the plots' short edges) and of constant v (their long edges).
      for (const [along, across, pLine, salt] of [[sz, sx, WINDBREAK_P_U, 0.13], [sx, sz, WINDBREAK_P_V, 0.57]] as const) {
        for (let k = Math.floor(-R / across); k <= Math.ceil(R / across); k++) {
          if (fr(k * 0.618034 + hb * 9.1 + salt) >= pLine) continue;
          for (let m = Math.floor(-R / along); m <= Math.ceil(R / along); m++) {
            if (fr(k * 0.7548777 + m * 0.5698403 + hb * 3.3 + salt) >= WINDBREAK_KEEP) continue;
            const n = Math.max(1, Math.round((along - 2) / WINDBREAK_SPACING_M));
            for (let t = 0; t < n; t++) {
              const h = fr(k * 0.4142136 + m * 0.7320508 + t * 0.6180339 + hb * 5.7);
              const s = m * along + 1 + (t + 0.2 + 0.6 * h) * ((along - 2) / n);
              const off = (fr(h * 13.37) - 0.5) * 1.2;
              if (salt < 0.5) put(k * across + off, s, h);
              else put(s, k * across + off, h);
            }
          }
        }
      }
    }
  }
}
