// Roads (realism plan K1, approved 2026-12-19): the roads OpenStreetMap has in the area (data/roads/roads.json, made
// by fetch_geo.py --roads; (c) OpenStreetMap contributors, ODbL), graded into the ground and drawn as ribbons.
//
// Grading: along each road the ground is smoothed over about 80 m into an even running surface, and the land across
// the road brought to it, blending back over the shoulders; never more than 2 m of cut or fill (CLAUDE.md rule 1), so
// steep sides keep a little cross-fall. Run before anything reads the ground, like the streams. The road's own strip is
// marked bare (data.bare 0.97): no grass on it, and forest.ts keeps trees off it. Widths and colours are GUESSES; the
// paved stretches (surface=paved) are dark tarmac, the rest red earth with wheel ruts (photos: the-mambilla-plateau-
// nigeria-06, a tarmac road with red shoulders; settlements-14, red earth).
import { ROAD_COLOUR, ROAD_PAVED_COLOUR, ROAD_VISIBLE_M, ROAD_WIDTH_M } from "./config";
import { createPathMeshes, type PathLine, type PathMeshes, type Paths } from "./paths";
import type { TerrainData } from "./terrainData";
import * as THREE from "three/webgpu";

interface RoadsFile { roads: { highway: string; surface: string | null; points: [number, number][] }[] }

export interface Roads { dirt: Paths; paved: Paths; lengthKm: number }

export async function loadRoads(): Promise<RoadsFile | null> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}data/roads/roads.json`);
    return r.ok ? ((await r.json()) as RoadsFile) : null;
  } catch { return null; }
}

/** Grade the roads into the ground (data.ground and data.raw) and return them as ribbon lines. */
export function gradeRoads(data: TerrainData, file: RoadsFile): Roads {
  const { width_px: W, height_px: H, metres_per_pixel: mpp, width_m: WM, height_m: HM } = data.info;
  const dirt: PathLine[] = [], paved: PathLine[] = [];
  const change = new Float32Array(W * H), weight = new Float32Array(W * H);
  let length = 0;
  for (const road of file.roads) {
    const width = ROAD_WIDTH_M[road.highway] ?? ROAD_WIDTH_M.default;
    // Resample every 4 m, keeping the stretches inside the area (with a 20 m margin).
    const xs: number[] = [], zs: number[] = [];
    const pts = road.points;
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], seg = Math.hypot(x1 - x0, z1 - z0);
      for (let d = 0; d < seg; d += 4) { xs.push(x0 + ((x1 - x0) * d) / seg); zs.push(z0 + ((z1 - z0) * d) / seg); }
    }
    xs.push(pts[pts.length - 1][0]); zs.push(pts[pts.length - 1][1]);
    // Split into the runs inside the area.
    const runs: number[][] = [];
    let cur: number[] = [];
    for (let k = 0; k < xs.length; k++) {
      if (xs[k] > 20 && zs[k] > 20 && xs[k] < WM - 20 && zs[k] < HM - 20) cur.push(k);
      else if (cur.length) { runs.push(cur); cur = []; }
    }
    if (cur.length) runs.push(cur);
    for (const run of runs) {
      if (run.length < 4) continue;
      const rx = run.map((k) => xs[k]), rz = run.map((k) => zs[k]);
      // Running surface: the ground along the road, smoothed over about 80 m (two passes of a 40 m window).
      let y = rx.map((x, k) => data.groundAt(x, rz[k]));
      for (let pass = 0; pass < 2; pass++) {
        y = y.map((_, k) => {
          let s = 0, n = 0;
          for (let j = Math.max(0, k - 5); j <= Math.min(y.length - 1, k + 5); j++) { s += y[j]; n++; }
          return s / n;
        });
      }
      // Grade the cells near each segment toward the running surface.
      const half = width / 2, reach = half + 6;
      for (let k = 0; k < rx.length - 1; k++) {
        const x0 = rx[k], z0 = rz[k], x1 = rx[k + 1], z1 = rz[k + 1];
        const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - reach) / mpp)), i1 = Math.min(W - 1, Math.floor((Math.max(x0, x1) + reach) / mpp));
        const j0 = Math.max(0, Math.floor((Math.min(z0, z1) - reach) / mpp)), j1 = Math.min(H - 1, Math.floor((Math.max(z0, z1) + reach) / mpp));
        const vx = x1 - x0, vz = z1 - z0, vv = vx * vx + vz * vz || 1;
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            const px = (i + 0.5) * mpp, pz = (j + 0.5) * mpp;
            const t = Math.min(1, Math.max(0, ((px - x0) * vx + (pz - z0) * vz) / vv));
            const d = Math.hypot(px - x0 - vx * t, pz - z0 - vz * t);
            if (d > reach) continue;
            const w = d <= half + 1 ? 1 : 1 - (d - half - 1) / (reach - half - 1);
            const c = j * W + i;
            if (w > weight[c]) {
              weight[c] = w;
              const target = y[k] + (y[k + 1] - y[k]) * t;
              change[c] = Math.max(-2, Math.min(2, target - data.ground[c])) * w * w * (3 - 2 * w);
            }
            // The road and its verges are bare (the grass density is per 10 m cell, so a margin keeps tufts off it).
            if (d <= half + 3) data.bare[c] = Math.max(data.bare[c], 0.97);
          }
        }
      }
      length += rx.length * 4;
      const line: PathLine = { x: new Float32Array(rx), z: new Float32Array(rz), width };
      if (road.surface === "paved" || road.surface === "asphalt") {
        paved.push(line);
        // Red-earth shoulders either side of the tarmac (photo -06): a wider earth strip under it.
        dirt.push({ x: line.x, z: line.z, width: width + 3.5 });
      } else dirt.push(line);
    }
  }
  for (let c = 0; c < W * H; c++) {
    if (weight[c] === 0) continue;
    data.ground[c] += change[c];
    // The canopy surface: a road through forest is a clearing, so the surface drops to the road there.
    data.raw[c] = weight[c] > 0.6 ? data.ground[c] : data.raw[c] + change[c];
  }
  return { dirt: { lines: dirt, lengthKm: 0, ms: 0 }, paved: { lines: paved, lengthKm: 0, ms: 0 }, lengthKm: length / 1000 };
}

/** Ribbons for both kinds of road, in one group. */
export function createRoadMeshes(roads: Roads, data: TerrainData): PathMeshes {
  const dirt = createPathMeshes(roads.dirt, data, { name: "roads", colour: ROAD_COLOUR, visibleM: ROAD_VISIBLE_M, ruts: true, middle: 1.0 });
  const paved = createPathMeshes(roads.paved, data, { name: "roads-paved", colour: ROAD_PAVED_COLOUR, visibleM: ROAD_VISIBLE_M, middle: 0.95 });
  const group = new THREE.Group();
  group.name = "roads";
  group.add(dirt.group, paved.group);
  return { group, update(camera) { dirt.update(camera); paved.update(camera); } };
}
