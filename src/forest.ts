// The forest near the camera (phase 4): trees placed from the real forest land cover.
//
// Placement (CPU, deterministic, worked out lazily per FOREST_CHUNK_M chunk and kept):
// - candidate spots on a jittered TREE_SPACING_M grid; a spot is forest where data/landcover says so,
//   with a sharp edge (the mask is read bilinearly and cut at about half);
// - deep forest gets scattered emergents; edges and thin strips get more small trees;
// - thin stream forests keep only spots in the lowest ground (valley bottoms), so trees follow the streams;
// - canopy tree height follows the canopy offset there, so near-band trees reach about the height of the
//   raw surface model that is the forest further away.
//
// Drawing: GPU instancing, one draw call per tree kind and level of detail (near mesh, mid mesh, far
// camera-facing impostor). Only inside the near band. Across the blend band the trees shrink by the same
// weight that raises the ground back to the raw canopy surface, so they sink into it with no ring.
// Heights come from heightField.ts, so trees stand exactly on the drawn ground.
import * as THREE from "three/webgpu";
import {
  abs, atan, attribute, floor, cameraPosition, cameraViewMatrix, float, fract, max, mix, normalize, pow, select,
  sin, cos, smoothstep, sqrt, texture, uniform, varying, vec2, vec3, vec4, dFdx, dFdy, log2,
} from "three/tsl";
import {
  TREE_ALPHA_TO_COVERAGE, TREE_ALPHA_MIP_BOOST, BLOB_FAR_M, BLOB_SHADE, BLOB_CROWN_SCALE,
  BARK_ALBEDO_SCALE, BRANCH_CROWN_SHADE, CROWN_SHAPE_LIGHT, FOREST_BLEND_M, FOREST_CHUNK_M, FOREST_NEAR_M, SHADOW_CASCADES, TREE_AO_SHARE, TREE_SHADOW_RECEIVE_LOD, SHADOW_FAR_M, TREE_LOD_MID_M, TREE_LOD_NEAR_M,
  TREE_SPACING_M, EDGE_FILL_P, EDGE_SPACING_M, LOD_REF_HEIGHT_M, UNDERGROWTH, WATERFALL_CLEAR_M, WATERFALL_FOOT_XZ, WATERFALL_TOP_XZ, UNDERGROWTH_LODS_M, UNDERSTORY_M, UNDERSTORY_SPACING_M,
  EUCALYPTUS_HEIGHT_M,
} from "./config";
import { windbreakTrees } from "./farmPlots";
import type { HeightField } from "./heightField";
import { boxBlur, type TerrainData } from "./terrainData";
import type { TexturedTree, TreeKind } from "./treeKinds";
import { wind } from "./wind";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

const FOREST_CLASS = 10;
const RANGE_M = FOREST_NEAR_M + FOREST_BLEND_M;
/** Crowns lit by the sun come out darker than flat ground of the same colour; this matches them to the
 *  satellite-coloured canopy surface beyond the near band (checked in the drone capture). */
const CROWN_BRIGHTNESS = 1.25;
const TRUNK_COLOUR = new THREE.Color(0.075, 0.062, 0.05); // linear albedo: dark grey-brown bark
/** Shadow casters are picked this far beyond the shadow range, for long shadows of tall trees. */
const CASTER_PAD_M = 150;

type Lod = 0 | 1 | 2 | 3; // near, mid, far (real species only), impostor
const STRIDE = 4; // x, z, height, crown colour (sRGB packed as r * 65536 + g * 256 + b)
/** Mean deep-forest satellite colour, for a tree with no forest pixel nearby. */
const FALLBACK_CROWN = 38 * 65536 + 52 * 256 + 34;

interface Chunk {
  /** Per kind: x, z, height, seed for every tree. */
  trees: Float32Array[];
  /** Ground height (approx) per tree, per kind, for distances. */
  ys: Float32Array[];
  yMin: number;
  yMax: number;
  /** Understory, per understory kind, built only when the camera comes close. */
  under?: Float32Array[];
  underYs?: Float32Array[];
}

export interface Forest {
  group: THREE.Group;
  /**
   * Choose trees and detail levels for this camera, and the shadow casters for each shadow cascade
   * (sky.ts: shadowFrusta). Call once per frame, after the sky.
   */
  update(camera: THREE.Camera, shadowFrusta?: THREE.Frustum[]): void;
  /** Drawn last update: trees near, mid, far, impostor, then understory items. */
  readonly counts: [number, number, number, number, number];
  /** Far tree shadows (realism plan P3): call once the sky exists, with the sun's direction and its visibility. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setSun(direction: THREE.Vector3, visibility: (world: any) => any): void;
  /** Triangles drawn into the shadow maps last update (not visible triangles). */
  readonly shadowTriangles: number;
  /** Milliseconds the last re-pick of trees took on the CPU (0 when the camera had not moved). */
  readonly pickMs: number;
}

export function createForest(
  data: TerrainData, heights: HeightField, satellite: THREE.Texture, kinds: TreeKind[], under: TreeKind[] = [],
): Forest {
  const { info } = data;
  const W = info.width_px, H = info.height_px, mpp = info.metres_per_pixel;

  // CPU maps: forest (0/1) and forest thickness (blurred over about 60 m: 1 deep inside, low in strips).
  const mask = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) mask[i] = data.classes[i] === FOREST_CLASS ? 1 : 0;
  const thick = boxBlur(boxBlur(mask, W, H, 3), W, H, 3);
  // Nearness to forest over about 150 m, for the scattered trees on open grass (phase 8).
  const nearForest = boxBlur(boxBlur(mask, W, H, 8), W, H, 8);
  const bilinear = (a: Float32Array, x: number, z: number): number => {
    const px = x / mpp - 0.5, pz = z / mpp - 0.5;
    const x0 = Math.max(0, Math.min(W - 1, Math.floor(px))), z0 = Math.max(0, Math.min(H - 1, Math.floor(pz)));
    const x1 = Math.min(x0 + 1, W - 1), z1 = Math.min(z0 + 1, H - 1);
    const fx = Math.min(Math.max(px - x0, 0), 1), fz = Math.min(Math.max(pz - z0, 0), 1);
    return (a[z0 * W + x0] * (1 - fx) + a[z0 * W + x1] * fx) * (1 - fz) + (a[z1 * W + x0] * (1 - fx) + a[z1 * W + x1] * fx) * fz;
  };
  const smooth = (e0: number, e1: number, v: number) => {
    const t = Math.min(Math.max((v - e0) / (e1 - e0), 0), 1);
    return t * t * (3 - 2 * t);
  };

  // Crown colour per tree from the satellite, averaged over nearby forest pixels only. Edge pixels of the
  // 10 m satellite image mix in grass, which made edge crowns pale tan; deep-forest pixels count most.
  const sat = readPixels(satellite.image as CanvasImageSource & { width: number; height: number });
  const sx = sat.width / W, sz = sat.height / H;
  const crownColourAt = (x: number, z: number): number => {
    const px = Math.floor(x / mpp), pz = Math.floor(z / mpp);
    let r = 0, g = 0, b = 0, wsum = 0;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const qx = px + dx, qz = pz + dz;
        if (qx < 0 || qz < 0 || qx >= W || qz >= H || mask[qz * W + qx] === 0) continue;
        const w = thick[qz * W + qx] ** 3;
        const o = (Math.min(Math.floor(qz * sz), sat.height - 1) * sat.width + Math.min(Math.floor(qx * sx), sat.width - 1)) * 4;
        r += sat.data[o] * w; g += sat.data[o + 1] * w; b += sat.data[o + 2] * w; wsum += w;
      }
    }
    if (wsum === 0) return FALLBACK_CROWN;
    return Math.round(r / wsum) * 65536 + Math.round(g / wsum) * 256 + Math.round(b / wsum);
  };

  const kindIndex = (name: string) => Math.max(0, kinds.findIndex((k) => k.name === name));
  const KIND = { canopy: kindIndex("canopy"), emergent: kindIndex("emergent"), small: kindIndex("small") };
  const PIONEER = kinds.findIndex((k) => k.name === "pioneer"); // optional: Polyscias fulva
  const CARAPA = kinds.findIndex((k) => k.name === "carapa"); // optional: Carapa grandiflora
  const ENTANDRO = kinds.findIndex((k) => k.name === "entandrophragma"); // optional: Entandrophragma angolense
  const DOMBEYA = kinds.findIndex((k) => k.name === "dombeya"); // optional: Dombeya ledermannii
  const CELTIS = kinds.findIndex((k) => k.name === "celtis"); // optional: Celtis gomphophylla
  const CROTON = kinds.findIndex((k) => k.name === "croton"); // optional: Croton macrostachyus
  // Grassland plants (approved 2026-12-18): Protea on open grass, Maesa, Nuxia and Harungana at the forest margin,
  // bracken in patches on the grass along the forest edge.
  const PROTEA = kinds.findIndex((k) => k.name === "protea");
  const MAESA = kinds.findIndex((k) => k.name === "maesa");
  const NUXIA = kinds.findIndex((k) => k.name === "nuxia");
  const HARUNGANA = kinds.findIndex((k) => k.name === "harungana");
  const BRACKEN = kinds.findIndex((k) => k.name === "bracken");
  // Climbers (approved 2026-12-19): lianas on big trees inside the forest, drapes over the edge wall and margin shrubs.
  const GOUANIA = kinds.findIndex((k) => k.name === "gouania");
  const LANDOLPHIA = kinds.findIndex((k) => k.name === "landolphia");
  const CLEMATIS = kinds.findIndex((k) => k.name === "clematis");
  const JASMINUM = kinds.findIndex((k) => k.name === "jasminum");
  // Surface roots (realism plan I3) at the foot of most big trees.
  const ROOTS = kinds.findIndex((k) => k.name === "roots");
  // Eucalyptus windbreaks (realism plan K4) along some farm plot edges (farmPlots.ts).
  const EUCALYPTUS = kinds.findIndex((k) => k.name === "eucalyptus");
  /** A drape (Clematis or Jasminum) from a hash in 0..1, or -1 if neither loaded. */
  const drape = (h: number): number => (CLEMATIS >= 0 && (h < CLEMATIS_SHARE || JASMINUM < 0) ? CLEMATIS : JASMINUM);
  /** One of the three margin shrubs from a hash in 0..1 (shares GUESSED), or -1 if none loaded. */
  const marginShrub = (h: number): [number, number] => {
    if (MAESA >= 0 && h < 0.4) return [MAESA, 2.5 + (h * 37 % 1) * 2];
    if (NUXIA >= 0 && h < 0.7) return [NUXIA, 3.5 + (h * 53 % 1) * 3];
    if (HARUNGANA >= 0) return [HARUNGANA, 3.5 + (h * 71 % 1) * 3.5];
    return [-1, 0];
  };

  const chunks = new Map<number, Chunk>();
  const chunksX = Math.ceil(info.width_m / FOREST_CHUNK_M), chunksZ = Math.ceil(info.height_m / FOREST_CHUNK_M);

  /** Inside the open ground round the waterfall (config.ts): no trees, no undergrowth. */
  const waterfallDist = (x: number, z: number): number => {
    const [ax, az] = WATERFALL_TOP_XZ, [bx, bz] = WATERFALL_FOOT_XZ;
    const vx = bx - ax, vz = bz - az, t = Math.min(Math.max(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0), 1.15);
    return Math.hypot(x - ax - vx * t, z - az - vz * t);
  };
  const byWaterfall = (x: number, z: number): boolean => waterfallDist(x, z) < WATERFALL_CLEAR_M;
  /** On a road's strip (roads.ts marks it bare 0.97; rock and soil scars stay below that). */
  const onRoad = (x: number, z: number): boolean =>
    data.bare[Math.min(H - 1, Math.max(0, Math.floor(z / mpp))) * W + Math.min(W - 1, Math.max(0, Math.floor(x / mpp)))] >= 0.95;

  function buildChunk(cx: number, cz: number): Chunk {
    let s = (cx * 73856093) ^ (cz * 19349663) ^ 0x5bd1e995;
    const rnd = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const lists: number[][] = kinds.map(() => []);
    const ys: number[][] = kinds.map(() => []);
    let yMin = Infinity, yMax = -Infinity;
    const n = Math.round(FOREST_CHUNK_M / TREE_SPACING_M);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = cx * FOREST_CHUNK_M + (i + 0.1 + rnd() * 0.8) * TREE_SPACING_M;
        const z = cz * FOREST_CHUNK_M + (j + 0.1 + rnd() * 0.8) * TREE_SPACING_M;
        if (x >= info.width_m || z >= info.height_m) continue;
        const m = bilinear(mask, x, z);
        if (m < 0.35) {
          // Open ground: a few single trees (phase 8: the Ngel Nyaki photo of 29 Nov 2012 shows single trees
          // and short lines of them on the grass below the forest). Position hashes only, so the forest's
          // own random sequence, and so every forest tree, stays where it was.
          const cls = data.classes[Math.min(Math.floor(z / mpp), H - 1) * W + Math.min(Math.floor(x / mpp), W - 1)];
          if (cls !== GRASS_CLASS && cls !== SHRUB_CLASS) continue;
          const near = smooth(0.02, 0.35, bilinear(nearForest, x, z));
          const pOpen = cls === SHRUB_CLASS ? OPEN_SHRUB_P : OPEN_FAR_P + OPEN_EDGE_P * near * near;
          const h1 = pioneerHash(x * 1.91 + 101, z * 0.73 - 47);
          if (bilinear(data.wet, x, z) > 0.6 || onRoad(x, z)) continue;
          if (h1 >= pOpen) {
            // No tree here: perhaps a shrub (its own hash, so every tree above stays where it was). Protea anywhere
            // on the grass, more on shrubland; the margin shrubs near the forest only.
            const hs = pioneerHash(x * 0.67 - 211, z * 1.37 + 97), hk = pioneerHash(z * 0.59 + 13, x * 1.73 - 61);
            const pProtea = cls === SHRUB_CLASS ? PROTEA_SHRUBLAND_P : PROTEA_P;
            const pMargin = MARGIN_SHRUB_P * near * near;
            let kind = -1, height = 0;
            if (PROTEA >= 0 && hs < pProtea) { kind = PROTEA; height = 2 + hk * 2.5; }
            else if (hs < pProtea + pMargin) {
              [kind, height] = marginShrub(hk);
              // Some margin shrubs are buried under a climber (Clematis "draped over ... edge shrubs").
              const hd = pioneerHash(x * 1.23 + 37, z * 0.69 - 83);
              if (kind >= 0 && hd < SHRUB_DRAPE_P && drape(hd / SHRUB_DRAPE_P) >= 0) { kind = drape(hd / SHRUB_DRAPE_P); height += 0.5; }
            }
            if (kind < 0) continue;
            const y = data.groundAt(x, z);
            lists[kind].push(x, z, height, FALLBACK_CROWN);
            ys[kind].push(y);
            yMin = Math.min(yMin, y); yMax = Math.max(yMax, y + height);
            continue;
          }
          const h2 = pioneerHash(z * 1.17 - 59, x * 0.89 + 83), h3 = (h1 * 7919 + h2 * 104729) % 1;
          let kind = KIND.small, height = 5 + h3 * 5;
          if (DOMBEYA >= 0 && h2 < 0.45) { kind = DOMBEYA; height = 5 + h3 * 4; }
          else if (CROTON >= 0 && h2 < 0.8) { kind = CROTON; height = 7 + h3 * 6; }
          else if (PIONEER >= 0) { kind = PIONEER; height = 8 + h3 * 7; }
          const y = data.groundAt(x, z);
          lists[kind].push(x, z, height, crownColourAt(x, z));
          ys[kind].push(y);
          yMin = Math.min(yMin, y); yMax = Math.max(yMax, y + height);
          continue;
        }
        const thickness = bilinear(thick, x, z);
        let p = smooth(0.4, 0.6, m) * 0.92; // sharp edge, a few gaps inside
        // Thin strips: keep the valley bottom only.
        if (thickness < 0.7) {
          const g = data.groundAt(x, z);
          const avg = (data.groundAt(x - 15, z) + data.groundAt(x + 15, z) + data.groundAt(x, z - 15) + data.groundAt(x, z + 15)) / 4;
          const low = smooth(1.5, -0.5, g - avg);
          p *= low + (1 - low) * smooth(0.35, 0.7, thickness);
        }
        if (rnd() > p) continue;
        const offset = data.rawAt(x, z) - data.groundAt(x, z);
        const r = rnd();
        let kind: number, height: number;
        if (thickness > 0.85 && r < 0.01) { // about 1 emergent per hectare of deep forest: rare giants (GUESS)
          kind = KIND.emergent; height = 45 + rnd() * 5; // Pouteria altissima: 45-50 m (label: about 45 m)
        } else if (r < (thickness < 0.6 ? 0.3 : 0.08)) {
          kind = KIND.small; height = 7 + rnd() * 5;
          const dh = pioneerHash(x * 1.13 + 29, z * 0.57 - 13);
          if (DOMBEYA >= 0 && dh < (thickness < 0.7 ? DOMBEYA_EDGE : DOMBEYA_INSIDE)) {
            // Dombeya ledermannii: a small tree, 6-9 m (label: "up to 30 ft"), mostly at the edge (photos).
            kind = DOMBEYA; height = 6 + (dh * 113 % 1) * 3;
          } else {
            // The rest of the small places (no placeholders left): young trees of the real species. At the edge,
            // Croton and Polyscias (both edge and gap trees, as on open ground); inside, young Celtis and Carapa
            // under the canopy. Which young trees fill the sub-canopy is a GUESS (no understory survey to hand).
            const f = pioneerHash(x * 1.07 + 61, z * 0.79 - 37);
            const young = thickness < 0.7 ? (f < 0.5 ? CROTON : PIONEER) : (f < 0.5 ? CELTIS : CARAPA);
            if (young >= 0) kind = young;
          }
        } else if (PIONEER >= 0 && pioneerHash(x, z) < (thickness < 0.7 ? PIONEER_EDGE : PIONEER_INSIDE)) {
          // Polyscias fulva: a pioneer of edges and gaps, its crown clear above the canopy (photos).
          kind = PIONEER;
          height = Math.min(Math.max(Math.max(offset, 14) + 6 + pioneerHash(z, x) * 6, 20), 32);
          rnd(); // the canopy branch draws one number: keep the sequence, so other trees stay put
        } else {
          kind = KIND.canopy; height = Math.min(Math.max(Math.max(offset, 14) + (rnd() - 0.5) * 5, 10), 26);
          // Carapa grandiflora: a dominant canopy tree (brief) takes a share of the canopy places, in the upper canopy.
          const e = pioneerHash(x * 0.83 - 7, z * 1.21 + 3);
          if (ENTANDRO >= 0 && e < (thickness < 0.7 ? ENTANDRO_EDGE : ENTANDRO_INSIDE)) {
            // Entandrophragma angolense: a big tree, its crown above the canopy (photos; height a GUESS).
            kind = ENTANDRO; height = Math.min(Math.max(Math.max(offset, 14) + 8 + (e * 97 % 1) * 6, 24), 38);
          } else if (CROTON >= 0 && pioneerHash(x * 0.67 + 41, z * 1.43 - 31) < (thickness < 0.7 ? CROTON_EDGE : CROTON_INSIDE)) {
            // Croton macrostachyus: along the outside edge of the forest (label), about 12-18 m (label: "about 60 ft").
            kind = CROTON; height = Math.min(Math.max(height, 12), 18);
          } else if (CELTIS >= 0 && pioneerHash(z * 0.91 - 17, x * 1.29 + 23) < (thickness < 0.7 ? CELTIS_EDGE : CELTIS_INSIDE)) {
            // Celtis gomphophylla: a canopy tree, its broad crown a little above its neighbours (photos; height a GUESS).
            kind = CELTIS; height = Math.min(Math.max(height + 3, 18), 30);
          } else if (CARAPA >= 0 && pioneerHash(z * 1.37 + 11, x * 0.71 - 5) < (thickness < 0.7 ? CARAPA_EDGE : CARAPA_INSIDE)) {
            kind = CARAPA; height = Math.min(height + 2, 28);
          } else {
            // The rest of the canopy places (no placeholders left). Edge: Croton "along the outside edge"
            // (herbarium label), Celtis, and Carapa; inside: Carapa (a dominant, brief) and Celtis.
            // The split is a GUESS: no plot counts by species for Ngel Nyaki to hand.
            const f = pioneerHash(x * 1.07 + 61, z * 0.79 - 37);
            if (thickness < 0.7) {
              if (CROTON >= 0 && f < 0.4) { kind = CROTON; height = Math.min(Math.max(height, 12), 18); }
              else if (CELTIS >= 0 && f < 0.6) { kind = CELTIS; height = Math.min(Math.max(height + 3, 18), 30); }
              else if (CARAPA >= 0) { kind = CARAPA; height = Math.min(height + 2, 28); }
            } else {
              if (CELTIS >= 0 && f < 0.35) { kind = CELTIS; height = Math.min(Math.max(height + 3, 18), 30); }
              else if (CARAPA >= 0) { kind = CARAPA; height = Math.min(height + 2, 28); }
            }
          }
        }
        if (bilinear(data.wet, x, z) > 0.6 || byWaterfall(x, z) || onRoad(x, z)) continue; // stream banks (streams.ts), the waterfall, roads
        const y = data.groundAt(x, z), colour = crownColourAt(x, z);
        lists[kind].push(x, z, height, colour);
        ys[kind].push(y);
        yMin = Math.min(yMin, y); yMax = Math.max(yMax, y + height);
        // A liana on some of the big trees inside the forest: at the tree's own place and height, so its stems hang
        // from that crown (make_climber.py builds it round a host tree). Its own hash: nothing above moves.
        const big = kind === CARAPA || kind === CELTIS || kind === ENTANDRO || kind === KIND.emergent;
        if (big && ROOTS >= 0 && height >= 14 && pioneerHash(x * 0.93 - 41, z * 1.17 + 19) < ROOTS_P) {
          lists[ROOTS].push(x, z, height, colour);
          ys[ROOTS].push(y);
        }
        if (big && thickness >= 0.5 && height >= 14 && (GOUANIA >= 0 || LANDOLPHIA >= 0)) {
          const hl = pioneerHash(x * 1.41 + 7, z * 0.67 - 3);
          if (hl < LIANA_P) {
            const liana = (hl / LIANA_P < 0.5 && GOUANIA >= 0) || LANDOLPHIA < 0 ? GOUANIA : LANDOLPHIA;
            lists[liana].push(x, z, height, colour);
            ys[liana].push(y);
          }
        }
      }
    }
    // Eucalyptus windbreaks (realism plan K4): lines of planted trees along some of the farm plots' edges, on farm land
    // only, off roads, yards and stream banks.
    if (EUCALYPTUS >= 0) {
      const x0 = cx * FOREST_CHUNK_M, z0 = cz * FOREST_CHUNK_M;
      windbreakTrees(x0, z0, Math.min(x0 + FOREST_CHUNK_M, info.width_m), Math.min(z0 + FOREST_CHUNK_M, info.height_m), (x, z, h) => {
        const ci = Math.min(Math.floor(z / mpp), H - 1) * W + Math.min(Math.floor(x / mpp), W - 1);
        if (data.classes[ci] !== FARM_CLASS || data.bare[ci] > 0.5 || data.wet[ci] > 0.4 || bilinear(mask, x, z) > 0.2) return;
        const height = EUCALYPTUS_HEIGHT_M[0] + h * (EUCALYPTUS_HEIGHT_M[1] - EUCALYPTUS_HEIGHT_M[0]);
        const y = data.groundAt(x, z);
        lists[EUCALYPTUS].push(x, z, height, FALLBACK_CROWN);
        ys[EUCALYPTUS].push(y);
        yMin = Math.min(yMin, y); yMax = Math.max(yMax, y + height);
      });
    }
    // Edge wall (realism plan F1, F2): in the band along the forest edge (the blurred mask between about 0.3 and
    // 0.8, the outer 10-15 m), small trees of the edge species on a finer grid fill the space under the edge
    // crowns down to the ground, as in the 2012 Ngel Nyaki photo; a few stand just outside, so the line is
    // ragged. Position hashes only: every tree placed above stays where it was.
    const ne = Math.round(FOREST_CHUNK_M / EDGE_SPACING_M);
    for (let j = 0; j < ne; j++) {
      for (let i = 0; i < ne; i++) {
        const gx = cx * FOREST_CHUNK_M + i * EDGE_SPACING_M, gz = cz * FOREST_CHUNK_M + j * EDGE_SPACING_M;
        const x = gx + pioneerHash(gx * 0.37 + 11, gz * 1.19 - 5) * EDGE_SPACING_M;
        const z = gz + pioneerHash(gz * 0.53 - 23, gx * 0.91 + 7) * EDGE_SPACING_M;
        if (x >= info.width_m || z >= info.height_m) continue;
        const m = bilinear(mask, x, z);
        if (m < 0.15 || m > 0.95) continue;
        // Densest in the middle of the band, a ragged scatter outside it.
        const p = EDGE_FILL_P * (smooth(0.15, 0.4, m) - smooth(0.7, 0.95, m) * 0.85);
        const h1 = pioneerHash(x * 1.53 - 71, z * 0.61 + 19);
        if (h1 >= p || bilinear(data.wet, x, z) > 0.6 || byWaterfall(x, z) || onRoad(x, z)) continue;
        const h2 = pioneerHash(z * 1.71 + 43, x * 0.47 - 29), h3 = (h1 * 7919 + h2 * 104729) % 1;
        let kind = KIND.small, height = 4 + h3 * 6;
        // The margin shrubs (Maesa, Nuxia, Harungana) take a share of the edge wall (GUESS: about a third).
        const [shrub, shrubH] = h2 >= 1 - EDGE_SHRUB_SHARE ? marginShrub(h3) : [-1, 0];
        // Climbers draped over the edge (Clematis, Jasminum): their own hash, a share of the wall's places.
        const hd = pioneerHash(x * 0.79 + 53, z * 1.33 - 17);
        // Mostly on the outside of the band, where the edge faces the light.
        const pd = EDGE_DRAPE_SHARE * (0.4 + 1.2 * smooth(0.6, 0.25, m));
        if (hd < pd && drape(hd / pd) >= 0) { kind = drape(hd / pd); height = 3.5 + h3 * 3.5; }
        else if (shrub >= 0) { kind = shrub; height = shrubH; }
        else if (DOMBEYA >= 0 && h2 < 0.4) { kind = DOMBEYA; height = 4 + h3 * 5; }
        else if (CROTON >= 0 && h2 < 0.75) { kind = CROTON; height = 5 + h3 * 5; }
        else if (PIONEER >= 0) { kind = PIONEER; height = 5 + h3 * 5; }
        const y = data.groundAt(x, z);
        lists[kind].push(x, z, height, crownColourAt(x, z));
        ys[kind].push(y);
        yMin = Math.min(yMin, y); yMax = Math.max(yMax, y + height);
      }
    }
    // Bracken (approved 2026-12-18): patches on the grass along the forest edge, where it spreads out of the forest
    // (restoration study). One model is a patch about 2 m across; patches 10-40 m across from a coarse noise of
    // position hashes. Position hashes only, so nothing placed above moves.
    if (BRACKEN >= 0) {
      const nb = Math.round(FOREST_CHUNK_M / BRACKEN_SPACING_M);
      const patch = (px: number, pz: number) => {
        const gx = Math.floor(px / BRACKEN_PATCH_M), gz = Math.floor(pz / BRACKEN_PATCH_M);
        const fx = px / BRACKEN_PATCH_M - gx, fz = pz / BRACKEN_PATCH_M - gz;
        const v = (i: number, j: number) => pioneerHash((gx + i) * 13.7 + 5, (gz + j) * 7.3 - 11);
        const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
        return (v(0, 0) * (1 - sx) + v(1, 0) * sx) * (1 - sz) + (v(0, 1) * (1 - sx) + v(1, 1) * sx) * sz;
      };
      for (let j = 0; j < nb; j++) {
        for (let i = 0; i < nb; i++) {
          const gx = cx * FOREST_CHUNK_M + i * BRACKEN_SPACING_M, gz = cz * FOREST_CHUNK_M + j * BRACKEN_SPACING_M;
          const x = gx + pioneerHash(gx * 0.71 + 3, gz * 1.13 - 9) * BRACKEN_SPACING_M;
          const z = gz + pioneerHash(gz * 0.43 - 17, gx * 0.97 + 29) * BRACKEN_SPACING_M;
          if (x >= info.width_m || z >= info.height_m) continue;
          const m = bilinear(mask, x, z);
          if (m > 0.45) continue;                       // the forest itself and its edge wall
          const near = bilinear(nearForest, x, z);
          if (near < 0.15) continue;
          const cls = data.classes[Math.min(Math.floor(z / mpp), H - 1) * W + Math.min(Math.floor(x / mpp), W - 1)];
          if (cls !== GRASS_CLASS && cls !== SHRUB_CLASS) continue;
          // Densest next to the forest, thinning out over about 60 m.
          const want = BRACKEN_SHARE + 0.12 * smooth(0.15, 0.45, near) + 0.06 * smooth(0.45, 0.2, m);
          if (patch(x, z) < 1 - want || bilinear(data.wet, x, z) > 0.6 || byWaterfall(x, z) || onRoad(x, z)) continue;
          const height = 0.8 + pioneerHash(x * 1.31 - 7, z * 0.83 + 41) * 0.6;
          const y = data.groundAt(x, z);
          lists[BRACKEN].push(x, z, height, FALLBACK_CROWN);
          ys[BRACKEN].push(y);
          yMin = Math.min(yMin, y); yMax = Math.max(yMax, y + height);
        }
      }
    }
    return { trees: lists.map((l) => new Float32Array(l)), ys: ys.map((l) => new Float32Array(l)), yMin, yMax };
  }

  /** Shrubs, ferns and logs on a finer grid, inside the forest only (not in thin edges). */
  function buildUnder(cx: number, cz: number, chunk: Chunk) {
    let s = (cx * 83492791) ^ (cz * 2654435761) ^ 0x2545f491;
    const rnd = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const lists: number[][] = under.map(() => []), ys: number[][] = under.map(() => []);
    const useTable = under.length === UNDERGROWTH.length && under.every((u) => u.textured);
    const n = Math.round(FOREST_CHUNK_M / UNDERSTORY_SPACING_M);
    const step = FOREST_CHUNK_M / n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = cx * FOREST_CHUNK_M + (i + rnd()) * step, z = cz * FOREST_CHUNK_M + (j + rnd()) * step;
        if (x >= info.width_m || z >= info.height_m || bilinear(mask, x, z) < 0.6 || onRoad(x, z)) continue;
        // Close round the waterfall only the bank plants grow (ferns on wet rock), and not on the cascade itself.
        let k = -1, size = 0;
        const wet = bilinear(data.wet, x, z);
        if (useTable) {
          // Realism plan I1 (config.ts: UNDERGROWTH): the habitat triples a plant's chance where it holds and cuts
          // it to 0.3 elsewhere. Edge: the outer part of the forest mask, or a gap where the canopy is low.
          const m = bilinear(mask, x, z), canopy = data.rawAt(x, z) - data.groundAt(x, z);
          const edge = m < 0.85 || canopy < 12, bank = wet > 0.25;
          let r = rnd();
          for (let u = 0; u < UNDERGROWTH.length; u++) {
            const g = UNDERGROWTH[u];
            const here = g.habitat === "any" ? 1 : (g.habitat === "wet" ? bank : edge) ? 3 : 0.3;
            r -= g.share * here;
            if (r < 0) { k = u; size = g.height[0] + rnd() * (g.height[1] - g.height[0]); break; }
          }
          if (k < 0) continue;
          if (wet > (UNDERGROWTH[k].habitat === "wet" ? 0.85 : 0.6)) continue; // only the bank plants stand at the water
          const wd = waterfallDist(x, z);
          if (wd < WATERFALL_CLEAR_M && (UNDERGROWTH[k].habitat !== "wet" || wd < 5)) continue;
        } else {
          const r = rnd();
          if (r < 0.3) { k = 0; size = 1 + rnd() * 2.2; } // shrub
          else if (r < 0.62) { k = 1; size = 0.7 + rnd() * 0.8; } // fern
          else if (r < 0.65) { k = 2; size = 4 + rnd() * 7; } // log (length)
          else continue;
          if (k >= under.length) continue;
          if (wet > (k === 1 ? 0.85 : 0.6)) continue; // ferns may stand on stream banks
        }
        lists[k].push(x, z, size, crownColourAt(x, z));
        ys[k].push(data.groundAt(x, z));
      }
    }
    chunk.under = lists.map((l) => new Float32Array(l));
    chunk.underYs = ys.map((l) => new Float32Array(l));
  }

  const getChunk = (cx: number, cz: number): Chunk => {
    const key = cz * chunksX + cx;
    let c = chunks.get(key);
    if (!c) { c = buildChunk(cx, cz); chunks.set(key, c); }
    return c;
  };

  // --- drawing ---
  const camRight = uniform(new THREE.Vector3(1, 0, 0));
  const camUp = uniform(new THREE.Vector3(0, 1, 0));
  const camBack = uniform(new THREE.Vector3(0, 0, 1));
  const group = new THREE.Group();
  group.name = "forest";

  interface Batch { mesh: THREE.Mesh; attr: THREE.InstancedBufferAttribute; data: Float32Array; count: number }
  // Per kind: near, mid, far (only kinds that have a far mesh; others go straight to the impostor), impostor.
  const batches: (Batch | null)[][] = kinds.map((kind) =>
    ([0, 1, 2, 3] as Lod[]).map((lod) => (lod === 2 && !kind.far ? null : makeBatch(kind, lod))));
  const maxD2 = kinds.map((kind) => Math.min(RANGE_M, kind.maxDistanceM ?? RANGE_M) ** 2);
  const shadowD2 = kinds.map((kind) => (kind.shadowM ?? Infinity) ** 2);
  const lodLimits = kinds.map((kind) => {
    const [n, m, f] = kind.lodDistances ?? [TREE_LOD_NEAR_M, TREE_LOD_MID_M, TREE_LOD_MID_M];
    return [n * n, m * m, f * f];
  });
  // Undergrowth: full plants near, simpler further (realism plan I1); the placeholders have one mesh only.
  const underBatches: Batch[][] = under.map((kind) => (kind.textured
    ? ([0, 1, 2] as Lod[]).map((lod) => makeBatch(kind, lod, true))
    : [makeBatch(kind, 0, true)]));
  const underLod2 = UNDERGROWTH_LODS_M.map((d) => d * d);

  function makeBatch(kind: TreeKind, lod: Lod, understory = false): Batch {
    const src = lod === 0 ? kind.near : lod === 1 ? kind.mid : lod === 2 ? kind.far! : impostorQuad;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = src.index;
    for (const [k, a] of Object.entries(src.attributes)) geometry.setAttribute(k, a);
    const capacity = 1024;
    const arr = new Float32Array(capacity * STRIDE);
    const attr = new THREE.InstancedBufferAttribute(arr, STRIDE);
    attr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("tree", attr);
    geometry.instanceCount = 0;

    // Per tree.
    const inst: N = attribute("tree", "vec4");
    const p: N = inst.xy;
    const packed: N = inst.w;
    const seed: N = fract(sin(p.x.mul(12.9898).add(p.y.mul(78.233))).mul(43758.5453));
    const srgb: N = vec3(floor(packed.div(65536)), floor(packed.div(256)).mod(256), packed.mod(256)).div(255);
    const sat: N = pow(srgb, vec3(2.2));
    const hs: N = heights.sample(p);
    const w: N = heights.nearWeight(p, hs.x);
    const baseY: N = mix(hs.x, hs.y, w);
    const treeH: N = inst.z.mul(w); // shrink into the rising canopy surface across the blend band
    const widthJitter: N = mix(0.85, 1.15, fract(seed.mul(13.7)));
    const tint: N = mix(vec3(1.06, 1.0, 0.88), vec3(0.9, 1.04, 1.02), fract(seed.mul(3.71))).mul(mix(0.8, 1.2, fract(seed.mul(7.13))));
    const crownColour: N = sat.mul(tint).mul(CROWN_BRIGHTNESS);

    const material = new THREE.MeshLambertNodeMaterial();
    // Fern fronds and leaf cards are single-sided strips.
    if (kind.name === "fern" || (kind.textured && lod < 3)) material.side = THREE.DoubleSide;
    const tex = kind.textured;
    material.name = `${understory ? "under" : "tree"}-${kind.name}-${lod}`;

    if (lod < 3) {
      const local: N = attribute("position", "vec3");
      const ln: N = attribute("normal", "vec3");
      const part: N = attribute("part", "float");
      const shade: N = attribute("shade", "float");
      const yaw: N = seed.mul(Math.PI * 2);
      const c: N = cos(yaw), s: N = sin(yaw);
      const sxz: N = treeH.mul(widthJitter);
      const lx: N = local.x.mul(sxz), lz: N = local.z.mul(sxz);
      // Wind (wind.ts, shared with the grass). Amplitudes are GUESSES, kept small: a breeze, not a storm.
      // 1. The whole tree leans downwind and rocks slowly, bending more towards the top (taller trees sway
      //    slower and further), driven by the gust rolling across the land.
      const gustHere: N = wind.gust(p);
      const rock: N = sin(wind.time.mul(float(4.2).div(sqrt(max(treeH, 2)))).add(seed.mul(40))).mul(0.35).add(0.65);
      const bend: N = wind.strength.mul(gustHere).mul(rock).mul(treeH).mul(0.04).mul(pow(local.y, 2));
      // 2. Leaves flutter: a quick, small shake with a phase that changes across the crown, so neighbouring
      //    leaf cards do not move together.
      const ph: N = local.x.mul(23.1).add(local.y.mul(17.3)).add(local.z.mul(29.7)).mul(max(treeH, 2)).mul(0.12).add(seed.mul(61));
      const flutterAmp: N = wind.strength.mul(gustHere).mul(part).mul(local.y).mul(kind.name === "fern" ? 0.06 : understory ? 0.05 : 0.15);
      const flutter: N = vec3(sin(wind.time.mul(5.3).add(ph)), sin(wind.time.mul(6.1).add(ph.mul(1.3))).mul(0.6), sin(wind.time.mul(4.7).add(ph.mul(0.7))))
        .mul(flutterAmp);
      const wx: N = p.x.add(lx.mul(c).sub(lz.mul(s))), wz: N = p.y.add(lx.mul(s).add(lz.mul(c)));
      // Sunk a little so nothing floats on slopes; shrubs more, as they sit low and wide. A conforming kind (surface
      // roots) stands each vertex on the ground beneath it instead.
      const groundY: N = kind.conform
        ? (() => { const hv: N = heights.sample(vec2(wx, wz)); return mix(hv.x, hv.y, w); })()
        : baseY.sub(treeH.mul(kind.name === "shrub" ? 0.12 : 0.015));
      material.positionNode = vec3(
        wx.add(wind.direction.x.mul(bend)).add(flutter.x),
        groundY.add(local.y.mul(treeH)).add(flutter.y),
        wz.add(wind.direction.y.mul(bend)).add(flutter.z),
      );
      // Leaf cards: light them halfway between the card and the crown shape, so cards do not flash.
      const crownOut: N = normalize(vec3(local.x, local.y.sub(kind.crown.centreY).mul(0.7), local.z));
      // Realism plan G1: mostly the crown shape (CROWN_SHAPE_LIGHT), so each crown reads as a lit dome with a
      // shaded side, as in the 2012 photo, rather than a flat sheet of cards.
      const lnLit: N = tex ? mix(ln, crownOut, part.mul(CROWN_SHAPE_LIGHT)) : ln;
      const nW: N = normalize(vec3(lnLit.x.mul(c).sub(lnLit.z.mul(s)), lnLit.y, lnLit.x.mul(s).add(lnLit.z.mul(c))));
      const vN: N = varying(nW, `v${understory ? "Under" : "Tree"}N${lod}`);
      material.normalNode = normalize(cameraViewMatrix.mul(vec4(vN, 0)).xyz);
      // Sky light under the canopy (the sun is shadowed by the shadow maps and sunHorizon.ts).
      material.aoNode = varying(mix(1, heights.canopyAO(material.positionNode), TREE_AO_SHARE), `v${understory ? "Under" : "Tree"}AO${lod}`);
      const trunk: N = vec3(TRUNK_COLOUR.r, TRUNK_COLOUR.g, TRUNK_COLOUR.b);
      // Understory leaves: a little greener than the crowns seen from above.
      const leaves: N = understory ? crownColour.mul(vec3(0.9, 1.1, 0.85)) : crownColour;
      if (tex) {
        // Real species: textures, leaves tinted so their mean matches the satellite colour of the forest
        // there. Alpha goes in the colour so the shadow maps cut the leaf shapes out too.
        const vUv: N = varying(attribute("uv", "vec2"), `vTreeUv${lod}`);
        const vPart: N = varying(part, `vTreePart${lod}`);
        const vShade: N = varying(shade, `vTreeShade${lod}`);
        const vTint: N = varying(leafTint(tex, crownColour), `vTreeTint${lod}`);
        const leafTex: N = texture(tex.leaves, vUv);
        const barkTex: N = texture(tex.bark, vUv);
        const isLeaf: N = vPart.greaterThan(0.5);
        // Trees past the shadow-receiving detail level get no shadow maps, so their trunks stood in full sun
        // deep under the canopy (rows of white poles in stream-gully). Their bark takes the canopy shade
        // instead: the same depth-below-the-canopy factor as the sky light (heightField.ts).
        // Bark (realism plan H1): the textures come from photos exposed for the bark, about twice real bark's
        // albedo, so trunks glowed white under the canopy; scaled by BARK_ALBEDO_SCALE. Branches inside the
        // leafy crown (above its base) sit in the leaves' shade: darker by BRANCH_CROWN_SHADE, so pale sticks
        // no longer poke out of the canopy seen from above (plan G3).
        const inCrown: N = smoothstep(tex.crownBaseY - 0.05, tex.crownBaseY + 0.1, local.y);
        // Contact shade (realism plan P2): the foot of the trunk, among roots and litter, sees little sky.
        const foot: N = mix(float(0.5), float(1), smoothstep(0, 0.035, local.y));
        const barkOwn: N = barkTex.rgb.mul(BARK_ALBEDO_SCALE).mul(mix(float(1), float(BRANCH_CROWN_SHADE), inCrown)).mul(foot);
        const bark: N = lod > TREE_SHADOW_RECEIVE_LOD
          ? barkOwn.mul(varying(heights.canopyAO(material.positionNode), `vTreeBarkShade${lod}`))
          : barkOwn;
        material.colorNode = vec4(select(isLeaf, leafTex.rgb.mul(vTint), bark).mul(vShade), select(isLeaf, mipAlpha(leafTex.a, vUv, 1024), float(1)));
        material.alphaTest = 0.5;
        // Realism plan P1: leaf edges by alpha-to-coverage (MSAA), not a hard cut, so cards do not shimmer as the
        // camera moves. The shadow maps still cut at alphaTest.
        material.alphaToCoverage = TREE_ALPHA_TO_COVERAGE;
      } else {
        const colour: N = select(part.greaterThan(0.5), leaves.mul(shade), trunk);
        const vC: N = varying(colour, `v${understory ? "Under" : "Tree"}C${lod}`);
        material.colorNode = vec4(vC, 1);
      }
    } else if (tex) {
      // Real species impostor: a camera-facing quad showing the atlas view closest to the camera's
      // direction (relative to the tree's own turn) and height.
      const a = tex.atlas;
      const quad: N = attribute("position", "vec3");
      const centre: N = vec3(p.x, baseY.add(treeH.mul(a.centreY)), p.y);
      const half: N = treeH.mul(a.size * 0.5).mul(widthJitter);
      // Far trees lean with the gusts too (the top of the card moves, the base stays).
      const lean: N = wind.strength.mul(wind.gust(p)).mul(treeH).mul(0.02).mul(quad.y.add(1).mul(0.5));
      material.positionNode = centre.add(camRight.mul(quad.x.mul(half))).add(camUp.mul(quad.y.mul(half)))
        .add(vec3(wind.direction.x, 0, wind.direction.y).mul(lean));
      const v: N = normalize(cameraPosition.sub(centre));
      const yaw: N = seed.mul(Math.PI * 2);
      const c: N = cos(yaw), s: N = sin(yaw);
      const az: N = atan(c.mul(v.x).add(s.mul(v.z)), c.mul(v.z).sub(s.mul(v.x)));
      const step = (Math.PI * 2) / a.azimuths;
      const ai: N = floor(az.div(step).add(0.5)).mod(a.azimuths).add(a.azimuths).mod(a.azimuths);
      const splitDeg = (a.elevationsDeg[0] + a.elevationsDeg[1]) / 2;
      const ei: N = select(v.y.greaterThan(Math.sin((splitDeg * Math.PI) / 180)), float(1), float(0));
      const cell: N = ei.mul(a.azimuths).add(ai);
      const vCell: N = varying(vec2(cell.mod(a.columns), floor(cell.div(a.columns))), "vImpCell");
      const vUv: N = varying(quad.xy.mul(0.5).add(0.5), "vImpUv");
      const vTint: N = varying(leafTint(tex, crownColour), "vImpTint");
      const atlasUv: N = vec2(vCell.x.add(vUv.x).div(a.columns), vCell.y.add(float(1).sub(vUv.y)).div(a.rows));
      const t4: N = texture(tex.impostor, atlasUv);
      material.colorNode = t4.rgb.mul(vTint);
      material.opacityNode = mipAlpha(t4.a, atlasUv, 2048);
      material.alphaTest = 0.5;
      // No alpha-to-coverage on the impostors: tens of thousands far off, where it cost about 4 fps for little gain.
      // Light it as a dome: brighter on top, like the meshes it replaces.
      const nn: N = quad.xy;
      const nz: N = sqrt(max(float(1).sub(nn.dot(nn).mul(0.5)), 0));
      const nW: N = normalize(camRight.mul(nn.x.mul(0.6)).add(camUp.mul(nn.y.mul(0.6))).add(camBack.mul(nz)).add(vec3(0, 0.5, 0)));
      const vImpN: N = varying(nW, "vImpN");
      material.normalNode = normalize(cameraViewMatrix.mul(vec4(vImpN, 0)).xyz);
    } else {
      // Impostor: a camera-facing quad with a round, lumpy crown drawn in the fragment shader and lit as
      // if it were a sphere, so it shades like the meshes it replaces.
      const quad: N = attribute("position", "vec3"); // x, y in -1..1
      const centre: N = vec3(p.x, baseY.add(treeH.mul(kind.crown.centreY)), p.y);
      const rXZ: N = treeH.mul(kind.crown.radiusXZ).mul(widthJitter);
      const toCam: N = normalize(cameraPosition.sub(centre));
      const rY: N = mix(treeH.mul(kind.crown.radiusY), rXZ, abs(toCam.y));
      const lean: N = wind.strength.mul(wind.gust(p)).mul(treeH).mul(0.02).mul(quad.y.add(1).mul(0.5));
      material.positionNode = centre.add(camRight.mul(quad.x.mul(rXZ))).add(camUp.mul(quad.y.mul(rY)))
        .add(vec3(wind.direction.x, 0, wind.direction.y).mul(lean));
      const uv: N = varying(quad.xy, "vImpUv");
      const vSeed: N = varying(seed, "vImpSeed");
      const vCrown: N = varying(crownColour, "vImpC");
      const ang: N = atan(uv.y, uv.x);
      const edge: N = sin(ang.mul(5).add(vSeed.mul(20))).mul(0.08).add(sin(ang.mul(11).add(vSeed.mul(9))).mul(0.05)).add(0.85);
      const r: N = uv.length();
      material.opacityNode = select(r.lessThan(edge), 1, 0);
      material.alphaTest = 0.5;
      const nn: N = uv.div(edge);
      const nz: N = sqrt(max(float(1).sub(nn.dot(nn)), 0));
      const nW: N = normalize(camRight.mul(nn.x).add(camUp.mul(nn.y)).add(camBack.mul(nz)).add(vec3(0, 0.35, 0)));
      material.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
      material.colorNode = vCrown.mul(mix(0.55, 1, smoothstep(-1, 1, uv.y)));
    }

    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false; // chunks are culled on the CPU
    // Nearest detail level drawn first, so further trees hidden behind them fail the depth test before
    // shading (phase 9: inside the forest most impostors are behind near crowns).
    mesh.renderOrder = understory ? 0 : lod;
    mesh.receiveShadow = lod <= TREE_SHADOW_RECEIVE_LOD; // further crowns and impostors: canopy AO and sun-horizon shade
    mesh.name = material.name;
    group.add(mesh);
    return { mesh, attr, data: arr, count: 0 };
  }

  // Shadow casters: per kind and cascade, the trees that cascade's shadow camera sees, drawn only into that
  // cascade (layer 1 + cascade, sky.ts) with the detail level that matches its distance: near, mid, far.
  function makeCaster(main: Batch, cascade: number): Batch {
    const src = main.mesh.geometry as THREE.InstancedBufferGeometry;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = src.index;
    for (const [k, a] of Object.entries(src.attributes)) if (k !== "tree") geometry.setAttribute(k, a);
    const arr = new Float32Array(1024 * STRIDE);
    const attr = new THREE.InstancedBufferAttribute(arr, STRIDE);
    attr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("tree", attr);
    geometry.instanceCount = 0;
    const mesh = new THREE.Mesh(geometry, main.mesh.material);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.layers.set(1 + cascade);
    mesh.name = `${main.mesh.name}-shadow${cascade}`;
    group.add(mesh);
    return { mesh, attr, data: arr, count: 0 };
  }
  // Cascade 0 (nearest) uses the full trees for dappled light; further cascades the simplest mesh a kind has
  // (phase 9: their shadow texels are too coarse to show leaf detail).
  const casters: Batch[][] = kinds.map((kind, k) => Array.from({ length: SHADOW_CASCADES }, (_, c) =>
    makeCaster(batches[k][c === 0 ? 0 : kind.far ? 2 : 1]!, c)));
  // In the nearest cascade, trees beyond their own near-detail distance cast with their mid mesh: their
  // shadow texels are already coarser than its leaf cards (shadow-map time was most of the cost once the
  // real species filled the forest).
  const castersMid: Batch[] = kinds.map((_, k) => makeCaster(batches[k][1]!, 0));

  // --- per frame ---
  const frustum = new THREE.Frustum(), projView = new THREE.Matrix4(), box = new THREE.Box3(), sphere = new THREE.Sphere();
  let shadowTris = 0, pickMs = 0;
  const lastPos = new THREE.Vector3(Infinity, 0, 0), lastQuat = new THREE.Quaternion();
  const counts: [number, number, number, number, number] = [0, 0, 0, 0, 0];

  const push = (b: Batch, src: Float32Array, k: number) => {
    if ((b.count + 1) * STRIDE > b.data.length) {
      const bigger = new Float32Array(b.data.length * 2);
      bigger.set(b.data);
      b.data = bigger;
      b.attr = new THREE.InstancedBufferAttribute(bigger, STRIDE);
      b.attr.setUsage(THREE.DynamicDrawUsage);
      (b.mesh.geometry as THREE.InstancedBufferGeometry).setAttribute("tree", b.attr);
    }
    const o = b.count * STRIDE, i = k * STRIDE;
    b.data[o] = src[i]; b.data[o + 1] = src[i + 1]; b.data[o + 2] = src[i + 2]; b.data[o + 3] = src[i + 3];
    b.count++;
  };

  /**
   * Under the canopy (phase 9): how far the eye can see in each direction, from the height data, or null
   * when the camera is not under the crowns. Rays at a spread of angles march out from the eye; a ray stops
   * at the ground, in the crown layer (the upper part of the canopy: raw surface minus ground), or after
   * running OCCLUSION_TRUNK_M among trunks and undergrowth. Rays that climb out above the canopy or cross
   * open ground go on. Trees past the furthest ray in their direction are hidden behind nearer trees, so
   * they are not drawn (inside Ngel Nyaki that is most of the 45 000 impostors).
   */
  const reachBuf = new Float32Array(REACH_BINS);
  const rayTan = Array.from({ length: 19 }, (_, i) => Math.tan(((i * 3 - 30) * Math.PI) / 180));
  function underCanopyReach(cam: THREE.Vector3): Float32Array | null {
    const g0 = data.groundAt(cam.x, cam.z), canopy0 = data.rawAt(cam.x, cam.z) - g0;
    if (canopy0 < 10 || cam.y > g0 + CROWN_BASE_FRAC * canopy0) return null;
    for (let a = 0; a < REACH_BINS; a++) {
      const ang = ((a + 0.5) / REACH_BINS) * 2 * Math.PI, sx = Math.sin(ang), sz = -Math.cos(ang);
      let best = 0;
      for (const tn of rayTan) {
        let trunkRun = 0, s = 0, stop = Infinity;
        while (s < RANGE_M) {
          const step = s < 40 ? 4 : 8;
          s += step;
          const x = cam.x + sx * s, z = cam.z + sz * s;
          if (x < 0 || z < 0 || x > info.width_m || z > info.height_m) break;
          const y = cam.y + s * tn, g = data.groundAt(x, z);
          if (y < g) { stop = s; break; }
          const r = data.rawAt(x, z), canopy = r - g;
          if (canopy < 8 || y > r) { trunkRun = 0; continue; } // open ground, or above the crowns
          if (y > g + CROWN_BASE_FRAC * canopy) { stop = s; break; } // into the crown layer
          trunkRun += step;
          if (trunkRun > OCCLUSION_TRUNK_M) { stop = s; break; } // too many trunks and shrubs in the way
        }
        best = Math.max(best, stop);
        if (best === Infinity) break;
      }
      reachBuf[a] = best;
    }
    return reachBuf;
  }

  // Nearest trees first within a batch, so leaves behind them fail the depth test before they are shaded
  // (alpha-tested leaf cards in many layers were most of the frame once the real species filled the forest).
  let sortKeys = new Float32Array(0), sortIdx = new Uint32Array(0), sortTmp = new Float32Array(0);
  const sortNearFirst = (b: Batch, cam: THREE.Vector3) => {
    const n = b.count;
    if (n < 2) return;
    if (sortKeys.length < n) { sortKeys = new Float32Array(n * 2); sortIdx = new Uint32Array(n * 2); sortTmp = new Float32Array(n * 2 * STRIDE); }
    for (let i = 0; i < n; i++) {
      const dx = b.data[i * STRIDE] - cam.x, dz = b.data[i * STRIDE + 1] - cam.z;
      sortKeys[i] = dx * dx + dz * dz;
      sortIdx[i] = i;
    }
    const idx = sortIdx.subarray(0, n).sort((a, c) => sortKeys[a] - sortKeys[c]);
    for (let i = 0; i < n; i++) for (let j = 0; j < STRIDE; j++) sortTmp[i * STRIDE + j] = b.data[idx[i] * STRIDE + j];
    b.data.set(sortTmp.subarray(0, n * STRIDE));
  };
  const flush = (b: Batch) => {
    (b.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = b.count;
    b.attr.clearUpdateRanges();
    b.attr.addUpdateRange(0, b.count * STRIDE);
    b.attr.needsUpdate = true;
  };

  // --- far tree shadows (realism plan P3) ---
  // The shadow maps reach SHADOW_FAR_M; past that every tree with a crown lays a soft oval on the ground, away from
  // the sun by the crown's height and stretched as the sun gets lower. It multiplies what is already drawn (so the
  // ground keeps its colour, only darker), less where hills or clouds already block the sun, and fades out with
  // distance as the haze takes over. Darkness, sizes and distances are GUESSES.
  const blobKind = kinds.map((k) =>
    // crown radius / height (the impostor's half-size is about the tree's half-height, so capped at a crown's share)
    k.maxDistanceM !== undefined && k.maxDistanceM < 1000 ? 0 : Math.min(k.crown.radiusXZ, 0.3) * BLOB_CROWN_SCALE);
  const BLOB_FROM2 = (SHADOW_FAR_M - 25) ** 2, BLOB_TO2 = BLOB_FAR_M ** 2;
  let blobs: Batch | null = null;
  const growBlobs = () => {
    const b = blobs!, bigger = new Float32Array(b.data.length * 2);
    bigger.set(b.data);
    b.data = bigger;
    b.attr = new THREE.InstancedBufferAttribute(bigger, STRIDE);
    b.attr.setUsage(THREE.DynamicDrawUsage);
    (b.mesh.geometry as THREE.InstancedBufferGeometry).setAttribute("tree", b.attr);
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const setSun = (direction: THREE.Vector3, visibility: (world: any) => any) => {
    if (blobs || direction.y < 0.05) return;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = impostorQuad.index;
    geometry.setAttribute("position", impostorQuad.getAttribute("position"));
    const arr = new Float32Array(4096 * STRIDE), attr = new THREE.InstancedBufferAttribute(arr, STRIDE);
    attr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("tree", attr);
    geometry.instanceCount = 0;
    const inst: N = attribute("tree", "vec4");
    const p: N = inst.xy, h: N = inst.z, r: N = inst.w;
    const away = new THREE.Vector2(-direction.x, -direction.z).normalize();
    const tanE = direction.y / Math.hypot(direction.x, direction.z);
    const along: N = vec2(away.x, away.y), across: N = vec2(-away.y, away.x);
    const q: N = attribute("position", "vec3").xy; // -1..1
    // Crown centre at about 0.62 of the height: its shadow falls that height over tan(elevation) away from the trunk.
    const centre: N = p.add(along.mul(h.mul(0.62 / tanE)));
    const xz: N = centre.add(along.mul(q.y.mul(r).mul(1 / Math.min(1, Math.max(direction.y, 0.25))))).add(across.mul(q.x.mul(r)));
    const hs: N = heights.sample(xz);
    const ground: N = mix(hs.x, hs.y, heights.nearWeight(xz, hs.x));
    const world: N = vec3(xz.x, ground.add(0.3), xz.y);
    const material = new THREE.MeshBasicNodeMaterial();
    material.name = "tree-far-shadows";
    material.positionNode = world;
    material.transparent = true;
    material.depthWrite = false;
    material.fog = false;
    material.blending = THREE.CustomBlending;
    material.blendEquation = THREE.AddEquation;
    material.blendSrc = THREE.DstColorFactor; // result = this colour x what is there
    material.blendDst = THREE.ZeroFactor;
    material.polygonOffset = true;
    material.polygonOffsetFactor = -2;
    material.polygonOffsetUnits = -2;
    const vQ: N = varying(q, "vBlobQ");
    const vDist: N = varying(world.sub(cameraPosition).length(), "vBlobDist");
    const vis: N | null = visibility(world);
    const vSun: N = vis ? varying(vis, "vBlobSun") : float(1);
    const shape: N = smoothstep(1, 0.45, vQ.length());
    const fade: N = smoothstep(SHADOW_FAR_M - 25, SHADOW_FAR_M + 15, vDist).mul(smoothstep(BLOB_FAR_M, BLOB_FAR_M * 0.5, vDist));
    material.colorNode = vec4(vec3(mix(float(1), float(BLOB_SHADE), shape.mul(fade).mul(vSun))), 1);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2; // after the ground and the trees
    mesh.name = material.name;
    group.add(mesh);
    blobs = { mesh, attr, data: arr, count: 0 };
    lastPos.set(Infinity, 0, 0); // re-pick, so the shadows appear at once
  };

  return {
    group,
    counts,
    setSun,
    get shadowTriangles() { return shadowTris; },
    get pickMs() { return pickMs; },
    update(camera, shadowFrusta = []) {
      pickMs = 0;
      camera.updateMatrixWorld();
      const m = camera.matrixWorld.elements;
      camRight.value.set(m[0], m[1], m[2]);
      camUp.value.set(m[4], m[5], m[6]);
      camBack.value.set(m[8], m[9], m[10]);
      // Re-pick only when the camera has moved or turned a little.
      const cam = camera.position;
      if (cam.distanceTo(lastPos) < 2 && Math.abs(camera.quaternion.dot(lastQuat)) > 0.99995) return;
      lastPos.copy(cam); lastQuat.copy(camera.quaternion);
      const t0 = performance.now();

      projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projView, camera.coordinateSystem);
      const reach = underCanopyReach(cam);
      for (const row of batches) for (const b of row) if (b) b.count = 0;
      for (const row of underBatches) for (const b of row) b.count = 0;
      if (blobs) blobs.count = 0;

      const c0x = Math.max(0, Math.floor((cam.x - RANGE_M) / FOREST_CHUNK_M));
      const c1x = Math.min(chunksX - 1, Math.floor((cam.x + RANGE_M) / FOREST_CHUNK_M));
      const c0z = Math.max(0, Math.floor((cam.z - RANGE_M) / FOREST_CHUNK_M));
      const c1z = Math.min(chunksZ - 1, Math.floor((cam.z + RANGE_M) / FOREST_CHUNK_M));
      const r2 = RANGE_M * RANGE_M;
      for (let cz = c0z; cz <= c1z; cz++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          // Skip chunks wholly out of range before building them.
          const nx = Math.max(cx * FOREST_CHUNK_M, Math.min(cam.x, (cx + 1) * FOREST_CHUNK_M)) - cam.x;
          const nz = Math.max(cz * FOREST_CHUNK_M, Math.min(cam.z, (cz + 1) * FOREST_CHUNK_M)) - cam.z;
          if (nx * nx + nz * nz > r2) continue;
          const chunk = getChunk(cx, cz);
          if (!Number.isFinite(chunk.yMin)) continue;
          box.min.set(cx * FOREST_CHUNK_M - 15, chunk.yMin - 5, cz * FOREST_CHUNK_M - 15);
          box.max.set((cx + 1) * FOREST_CHUNK_M + 15, chunk.yMax + 25, (cz + 1) * FOREST_CHUNK_M + 15);
          if (!frustum.intersectsBox(box)) continue;
          // Understory, near the camera only.
          if (under.length && nx * nx + nz * nz < UNDERSTORY_M * UNDERSTORY_M) {
            if (!chunk.under) buildUnder(cx, cz, chunk);
            const u2 = UNDERSTORY_M * UNDERSTORY_M;
            for (let k = 0; k < under.length; k++) {
              const t = chunk.under![k], ys = chunk.underYs![k];
              for (let i = 0; i < ys.length; i++) {
                const dx = t[i * STRIDE] - cam.x, dz = t[i * STRIDE + 1] - cam.z, dy = ys[i] - cam.y;
                const h2 = dx * dx + dz * dz;
                if (h2 + dy * dy > u2) continue;
                // Hide a plant the camera stands in (as if pushed aside); logs stay.
                const clear = Math.min(t[i * STRIDE + 2], 2) * 0.5 + 0.4;
                if (under[k].name !== "log" && h2 < clear * clear && cam.y - ys[i] < t[i * STRIDE + 2] + 0.5) continue;
                const d2 = h2 + dy * dy, row = underBatches[k];
                push(row[Math.min(row.length - 1, d2 < underLod2[0] ? 0 : d2 < underLod2[1] ? 1 : 2)], t, i);
              }
            }
          }
          for (let k = 0; k < kinds.length; k++) {
            const t = chunk.trees[k], ys = chunk.ys[k], [n2, m2, f2] = lodLimits[k], row = batches[k];
            const kr2 = maxD2[k];
            if (nx * nx + nz * nz > kr2) continue; // the whole chunk is beyond this kind's distance
            for (let i = 0; i < ys.length; i++) {
              const dx = t[i * STRIDE] - cam.x, dz = t[i * STRIDE + 1] - cam.z, dy = ys[i] + 10 - cam.y;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 > kr2) continue;
              // A low plant the camera stands in is hidden (as if pushed aside), like the undergrowth.
              const ph = t[i * STRIDE + 2];
              if (ph < 3 && dx * dx + dz * dz < (ph + 0.6) ** 2 && cam.y - ys[i] < ph + 0.8) continue;
              if (reach && d2 > OCCLUSION_MIN_M * OCCLUSION_MIN_M) {
                const bin = Math.floor(((Math.atan2(dx, -dz) / (2 * Math.PI)) + 1) * REACH_BINS) % REACH_BINS;
                const far = Math.max(reach[bin], reach[(bin + 1) % REACH_BINS], reach[(bin + REACH_BINS - 1) % REACH_BINS]);
                if (dx * dx + dz * dz > (far + REACH_MARGIN_M) ** 2) continue;
              }
              // Detail by apparent size (realism plan F1): a small tree far enough away looks like a big one further
              // off, so its distance counts as larger (the edge wall's 4-10 m trees were drawn at full detail).
              const sc = Math.min(Math.max(t[i * STRIDE + 2] / LOD_REF_HEIGHT_M, 0.3), 1);
              const e2 = d2 / (sc * sc);
              push((e2 < n2 ? row[0] : e2 < m2 ? row[1] : e2 < f2 && row[2] ? row[2] : row[3])!, t, i);
              // Past the shadow maps, a soft shadow on the ground for trees with a crown (not climbers, roots, bracken).
              if (blobs && blobKind[k] > 0 && d2 > BLOB_FROM2 && d2 < BLOB_TO2) {
                if ((blobs.count + 1) * STRIDE > blobs.data.length) growBlobs();
                const o = blobs.count * STRIDE, h = t[i * STRIDE + 2];
                blobs.data[o] = t[i * STRIDE]; blobs.data[o + 1] = t[i * STRIDE + 1]; blobs.data[o + 2] = h; blobs.data[o + 3] = h * blobKind[k];
                blobs.count++;
              }
            }
          }
        }
      }
      // Shadow casters: every tree near enough that a cascade's shadow camera sees it, in front of the
      // camera or not (a tree behind it can throw its shadow into view).
      for (const row of casters) for (const b of row) b.count = 0;
      for (const b of castersMid) b.count = 0;
      if (shadowFrusta.length) {
        const R = SHADOW_FAR_M + CASTER_PAD_M, R2 = R * R;
        const k0x = Math.max(0, Math.floor((cam.x - R) / FOREST_CHUNK_M));
        const k1x = Math.min(chunksX - 1, Math.floor((cam.x + R) / FOREST_CHUNK_M));
        const k0z = Math.max(0, Math.floor((cam.z - R) / FOREST_CHUNK_M));
        const k1z = Math.min(chunksZ - 1, Math.floor((cam.z + R) / FOREST_CHUNK_M));
        for (let cz = k0z; cz <= k1z; cz++) {
          for (let cx = k0x; cx <= k1x; cx++) {
            const chunk = getChunk(cx, cz);
            if (!Number.isFinite(chunk.yMin)) continue;
            box.min.set(cx * FOREST_CHUNK_M - 15, chunk.yMin - 5, cz * FOREST_CHUNK_M - 15);
            box.max.set((cx + 1) * FOREST_CHUNK_M + 15, chunk.yMax + 60, (cz + 1) * FOREST_CHUNK_M + 15);
            if (!shadowFrusta.some((f) => f.intersectsBox(box))) continue;
            for (let k = 0; k < kinds.length; k++) {
              const t = chunk.trees[k], ys = chunk.ys[k], kR2 = Math.min(R2, shadowD2[k]);
              for (let i = 0; i < ys.length; i++) {
                const x = t[i * STRIDE], z = t[i * STRIDE + 1], h = t[i * STRIDE + 2];
                const dx = x - cam.x, dz = z - cam.z;
                if (dx * dx + dz * dz > kR2) continue;
                if (reach) {
                  // Under the canopy only what the eye can reach is seen, so a tree whose shadow cannot land
                  // there casts for nothing. Its shadow reaches about 1.5 tree heights (sun above about 35
                  // degrees; a lower sun is mostly blocked by the canopy anyway, sunHorizon.ts).
                  const bin = Math.floor(((Math.atan2(dx, -dz) / (2 * Math.PI)) + 1) * REACH_BINS) % REACH_BINS;
                  const far = Math.max(reach[bin], reach[(bin + 1) % REACH_BINS], reach[(bin + REACH_BINS - 1) % REACH_BINS]);
                  if (dx * dx + dz * dz > (far + REACH_MARGIN_M + 1.5 * h) ** 2) continue;
                }
                sphere.center.set(x, ys[i] + h * 0.55, z);
                sphere.radius = h * 0.6;
                const near = dx * dx + dz * dz < lodLimits[k][0];
                for (let c = 0; c < shadowFrusta.length; c++) {
                  if (shadowFrusta[c].intersectsSphere(sphere)) push(c === 0 && !near ? castersMid[k] : casters[k][c], t, i);
                }
              }
            }
          }
        }
      }

      if (blobs) flush(blobs);
      counts[0] = counts[1] = counts[2] = counts[3] = 0;
      for (const row of underBatches) for (const b of row) flush(b);
      counts[4] = underBatches.flat().reduce((a, b) => a + b.count, 0);
      batches.forEach((row) => row.forEach((b, lod) => {
        if (!b) return;
        if (lod < 3) sortNearFirst(b, cam);
        flush(b);
        counts[lod] += b.count;
      }));
      pickMs = performance.now() - t0;
      shadowTris = 0;
      for (const row of [...casters, castersMid]) {
        for (const b of row) {
          flush(b);
          const g = b.mesh.geometry;
          shadowTris += b.count * ((g.index ? g.index.count : g.attributes.position.count) / 3);
        }
      }
    },
  };
}

/**
 * Alpha of a cut-out texture, raised with its mip level (Ben Golus, "Anti-aliased alpha test"): mipmaps average a
 * leaf's edge with the empty space round it, so far-off leaves thin out; with alpha-to-coverage that showed as
 * see-through crowns. A quarter more per mip level keeps their coverage, while near leaves are unchanged.
 */
function mipAlpha(alpha: N, uv: N, size: number): N {
  const d: N = max(dFdx(uv).mul(size).length(), dFdy(uv).mul(size).length());
  return alpha.mul(float(1).add(max(log2(d), 0).mul(TREE_ALPHA_MIP_BOOST)));
}

/** Multiplier for a species' leaf texture: its mean colour moves `ownColour` of the way from the satellite
 *  colour of the forest there back to the leaves' own colour, and the baked inner-crown shade is undone on
 *  average, so crowns stay in step with the satellite but a species can stand out a little. */
function leafTint(tex: TexturedTree, crownColour: N): N {
  const toSat: N = crownColour.div(vec3(tex.leafMean.r, tex.leafMean.g, tex.leafMean.b));
  return mix(toSat, vec3(1, 1, 1), tex.ownColour).div(tex.leafShadeMean);
}

/** Share of canopy trees that are Polyscias fulva at forest edges and thin strips, and inside (GUESS). */
const PIONEER_EDGE = 0.1, PIONEER_INSIDE = 0.04;
/** Share of canopy places that are Carapa grandiflora, at edges and inside (GUESS: "dominant" in the brief). */
const CARAPA_EDGE = 0.15, CARAPA_INSIDE = 0.3;
/** Share of canopy places that are Entandrophragma angolense (GUESS: a big tree, fewer than Carapa). */
const ENTANDRO_EDGE = 0.01, ENTANDRO_INSIDE = 0.05;
/** Share of the small-tree places that are Dombeya ledermannii (GUESS: common at edges, a few inside). */
const DOMBEYA_EDGE = 0.4, DOMBEYA_INSIDE = 0.15;
/** Share of canopy places that are Celtis gomphophylla (GUESS: less common than Carapa). */
const CELTIS_EDGE = 0.04, CELTIS_INSIDE = 0.1;
/** Share of canopy places that are Croton macrostachyus (GUESS: common at the edge, rare inside). */
const CROTON_EDGE = 0.15, CROTON_INSIDE = 0.01;

/**
 * Single trees on open ground (phase 8), as a chance per candidate spot (one per 64 m2): near a forest edge
 * (within about 150 m) about 4 trees per hectare, far out on the grass about one per 4 hectares, and more
 * where the land cover says shrubland. Edge species only: Dombeya, Croton, Polyscias, smaller than in the
 * forest. From the 2012 Ngel Nyaki photo; the numbers are GUESSES.
 */
const OPEN_EDGE_P = 0.028, OPEN_FAR_P = 0.0016, OPEN_SHRUB_P = 0.1;
/**
 * Grassland shrubs (approved 2026-12-18), as a chance per 64 m2 spot with no tree: Protea madiensis scattered over
 * the grass (about 2 per hectare, more on shrubland), the margin shrubs near the forest (about 12 per hectare next
 * to it, fewer out to about 150 m); and their share of the edge wall. GUESSES: no counts for Ngel Nyaki to hand;
 * the slopes below the reserve in the 2012 photo are dotted with shrubs.
 */
const PROTEA_P = 0.014, PROTEA_SHRUBLAND_P = 0.08, MARGIN_SHRUB_P = 0.08, EDGE_SHRUB_SHARE = 0.3;
/** Bracken: candidate spots BRACKEN_SPACING_M apart, patches about BRACKEN_PATCH_M across, base share (GUESSES). */
const BRACKEN_SPACING_M = 1.8, BRACKEN_PATCH_M = 14, BRACKEN_SHARE = 0.04;
const GRASS_CLASS = 30, SHRUB_CLASS = 20, FARM_CLASS = 40;
/**
 * Climbers (approved 2026-12-19): the share of big trees (Carapa, Celtis, Entandrophragma, Pouteria) inside the forest
 * that carry a liana (fewer in thin strips), half Gouania, half Landolphia; the share of edge-wall places and of margin shrubs on the grass
 * draped in a climber; and of those, the share that are Clematis (the rest Jasminum). All GUESSES: no counts for Ngel
 * Nyaki to hand.
 */
/** Share of big trees (at least 14 m) with surface roots showing round their foot (GUESS). */
const ROOTS_P = 0.7;
const LIANA_P = 0.4, EDGE_DRAPE_SHARE = 0.12, SHRUB_DRAPE_P = 0.15, CLEMATIS_SHARE = 0.6;

/** Occlusion under the canopy (phase 9): directions (bins), the crown layer's base as a share of canopy height,
 *  how far the eye sees among trunks and undergrowth (GUESS: montane forest understory), trees always kept
 *  within OCCLUSION_MIN_M, and the margin past the furthest ray (crown radius and bin width). */
const REACH_BINS = 180, CROWN_BASE_FRAC = 0.4, OCCLUSION_TRUNK_M = 100, OCCLUSION_MIN_M = 60, REACH_MARGIN_M = 40;

/** A second random number from the position, so adding a kind does not move every other tree. */
function pioneerHash(x: number, z: number): number {
  const v = Math.sin(x * 0.1731 + z * 0.0937) * 24634.6345;
  return v - Math.floor(v);
}

/** Quad in -1..1 for impostors. */
const impostorQuad = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
})();

/** RGBA pixels of an image (the satellite texture's), read once on the CPU. */
function readPixels(img: CanvasImageSource & { width: number; height: number }): ImageData {
  const canvas = new OffscreenCanvas(img.width, img.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2D canvas to read the satellite image");
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, img.width, img.height);
}
