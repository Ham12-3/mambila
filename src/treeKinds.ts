// Tree kinds: the swappable part of the forest. Phase 5 replaces these placeholders with the real species
// (Blender .glb) by providing the same TreeKind objects; forest.ts (placement and drawing) stays as it is.
//
// Every geometry is built for a tree 1 unit tall (base at y = 0) and scaled to the tree's real height
// per instance. Attributes besides position and normal:
//   part   0 = trunk, 1 = crown
//   shade  0..1, baked darkening (crown underside and inside darker, like ambient occlusion)
import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export interface TreeKind {
  name: string;
  /** Full-detail mesh (near) and simple mesh (middle distance), both 1 unit tall. */
  near: THREE.BufferGeometry;
  mid: THREE.BufferGeometry;
  /** Optional third mesh level between mid and the impostor (real species have one). */
  far?: THREE.BufferGeometry;
  /** For the far impostor: crown centre height and crown radii, as fractions of tree height. */
  crown: { centreY: number; radiusXZ: number; radiusY: number };
  /** Distances (m) where near, mid and far end; defaults from config.ts. */
  lodDistances?: [number, number, number];
  /** Optional: not drawn beyond this distance (m), e.g. low plants in dense patches (bracken). */
  maxDistanceM?: number;
  /** Optional: casts shadows only within this distance (m) of the camera. */
  shadowM?: number;
  /** Optional: every vertex stands on the ground beneath it, not on the ground at the plant's centre (surface roots
   *  lying on a slope). */
  conform?: boolean;
  /** Real species (treeAssets.ts): textures and a baked impostor atlas instead of flat colours. */
  textured?: TexturedTree;
}

export interface TexturedTree {
  bark: THREE.Texture;
  leaves: THREE.Texture;
  /** Mean linear colour of the leaf texture, so leaves can be tinted to the satellite colour. */
  leafMean: THREE.Color;
  /** Mean baked shade of the leaf cards (inner crown darker), undone on average when tinting. */
  leafShadeMean: number;
  /** 0 = leaves take the satellite colour exactly, 1 = they keep their own texture colour. */
  ownColour: number;
  /** Height (fraction of the tree's) below which there are almost no leaves: the bottom of the crown. */
  crownBaseY: number;
  /** Impostor atlas: views around (azimuths) at a few heights (elevations), in a columns x rows grid. */
  impostor: THREE.Texture;
  atlas: { columns: number; rows: number; azimuths: number; elevationsDeg: number[]; size: number; centreY: number };
}

/**
 * Placeholders with the proportions of an Afromontane canopy tree, an emergent and a small understory /
 * edge tree. Heights are set by placement (forest.ts): canopy about 14 to 24 m (matched to the canopy
 * offset), emergents 30 to 38 m, small trees 6 to 11 m. All three are guesses until phase 5's species
 * references.
 */
export function placeholderKinds(): TreeKind[] {
  return [
    makeKind("canopy", { trunkTop: 0.55, trunkR: 0.022, centreY: 0.68, rXZ: 0.3, rY: 0.24, lumps: 6, seed: 11 }),
    makeKind("emergent", { trunkTop: 0.78, trunkR: 0.02, centreY: 0.85, rXZ: 0.25, rY: 0.14, lumps: 7, seed: 23 }),
    makeKind("small", { trunkTop: 0.5, trunkR: 0.03, centreY: 0.7, rXZ: 0.27, rY: 0.24, lumps: 4, seed: 37 }),
  ];
}

interface Shape { trunkTop: number; trunkR: number; centreY: number; rXZ: number; rY: number; lumps: number; seed: number }

function makeKind(name: string, s: Shape): TreeKind {
  return {
    name,
    near: buildTree(s, { detail: 1, lumps: s.lumps, trunkSides: 7 }),
    mid: buildTree(s, { detail: 0, lumps: 2, trunkSides: 4 }),
    crown: { centreY: s.centreY, radiusXZ: s.rXZ, radiusY: s.rY },
  };
}

function buildTree(s: Shape, lod: { detail: number; lumps: number; trunkSides: number }): THREE.BufferGeometry {
  let seed = s.seed * 7919 + lod.detail * 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const parts: THREE.BufferGeometry[] = [];

  // Trunk: a tapered cylinder up into the crown.
  const trunk = new THREE.CylinderGeometry(s.trunkR * 0.6, s.trunkR, s.trunkTop, lod.trunkSides, 1, true);
  trunk.translate(0, s.trunkTop / 2, 0);
  parts.push(tag(trunk, 0, () => 0.75));

  // Crown: overlapping lumps inside the crown ellipsoid, each a noisy squashed sphere.
  for (let i = 0; i < lod.lumps; i++) {
    const a = rnd() * Math.PI * 2;
    const r = lod.lumps === 1 ? 0 : (0.35 + rnd() * 0.4) * s.rXZ;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const cy = s.centreY + (rnd() - 0.4) * s.rY * 0.6;
    const size = lod.lumps <= 2 ? 1 : 0.55 + rnd() * 0.25;
    const lump = new THREE.IcosahedronGeometry(1, lod.detail);
    const pos = lump.getAttribute("position");
    for (let k = 0; k < pos.count; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, k);
      const bump = 1 + 0.18 * Math.sin(v.x * 5.1 + i) * Math.sin(v.y * 4.3 + 2 * i) * Math.sin(v.z * 3.7 + i);
      pos.setXYZ(k, v.x * s.rXZ * size * bump + cx, v.y * s.rY * size * bump + cy, v.z * s.rXZ * size * bump + cz);
    }
    lump.computeVertexNormals();
    // Normals for foliage: halfway between the lump's own and outward from the crown centre.
    const nrm = lump.getAttribute("normal");
    for (let k = 0; k < nrm.count; k++) {
      const out = new THREE.Vector3(pos.getX(k), (pos.getY(k) - s.centreY) * 0.6, pos.getZ(k)).normalize();
      const n = new THREE.Vector3().fromBufferAttribute(nrm, k).add(out).normalize();
      nrm.setXYZ(k, n.x, n.y, n.z);
    }
    parts.push(tag(lump, 1, (y) => 0.55 + 0.45 * smooth((y - (s.centreY - s.rY)) / (2 * s.rY))));
  }
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  if (!merged) throw new Error("could not merge tree parts");
  return merged;
}

/** Add the part and shade attributes to one piece. */
function tag(g: THREE.BufferGeometry, part: number, shadeAtY: (y: number) => number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute("uv");
  const pos = geo.getAttribute("position");
  const partArr = new Float32Array(pos.count).fill(part);
  const shadeArr = new Float32Array(pos.count);
  for (let k = 0; k < pos.count; k++) shadeArr[k] = shadeAtY(pos.getY(k));
  geo.setAttribute("part", new THREE.BufferAttribute(partArr, 1));
  geo.setAttribute("shade", new THREE.BufferAttribute(shadeArr, 1));
  return geo;
}

const smooth = (t: number) => { const x = Math.min(Math.max(t, 0), 1); return x * x * (3 - 2 * x); };

/**
 * Understory placeholders (phase 4): a shrub, a fern and a fallen log, all 1 unit "tall" (for the log:
 * 1 unit long), drawn only near the camera inside the forest. Generic shapes, not species.
 */
export function understoryKinds(): TreeKind[] {
  const shrubShape: Shape = { trunkTop: 0.2, trunkR: 0.025, centreY: 0.42, rXZ: 0.42, rY: 0.45, lumps: 7, seed: 51 };
  const shrub = buildTree(shrubShape, { detail: 0, lumps: 7, trunkSides: 3 });
  const fern = buildFern(9);
  const log = buildLog();
  const flat = { centreY: 0.5, radiusXZ: 0.5, radiusY: 0.5 };
  return [
    { name: "shrub", near: shrub, mid: shrub, crown: flat },
    { name: "fern", near: fern, mid: fern, crown: flat },
    { name: "log", near: log, mid: log, crown: flat },
  ];
}

/** A fern: fronds arching out from the centre, each a strip that is wide in the middle. */
function buildFern(fronds: number): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], part: number[] = [], shade: number[] = [];
  const SEG = 5;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + Math.sin(f * 7.3) * 0.3;
    const dx = Math.cos(a), dz = Math.sin(a), lean = 0.55 + 0.25 * Math.abs(Math.sin(f * 3.1));
    const pts: [number, number, number, number][] = [];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const out = Math.sin(t * Math.PI * 0.5) * lean * 1.2;
      const up = Math.sin(t * Math.PI * 0.85) * 0.9 * (1 - lean * 0.4);
      const w = 0.16 * Math.sin(Math.PI * Math.min(t * 1.1 + 0.05, 1));
      pts.push([dx * out, up, dz * out, w]);
    }
    for (let i = 0; i < SEG; i++) {
      const [x0, y0, z0, w0] = pts[i], [x1, y1, z1, w1] = pts[i + 1];
      const sx = -dz, sz = dx; // side direction
      const quad = [
        [x0 - sx * w0, y0, z0 - sz * w0], [x0 + sx * w0, y0, z0 + sz * w0], [x1 + sx * w1, y1, z1 + sz * w1],
        [x0 - sx * w0, y0, z0 - sz * w0], [x1 + sx * w1, y1, z1 + sz * w1], [x1 - sx * w1, y1, z1 - sz * w1],
      ];
      for (const q of quad) {
        pos.push(q[0], q[1], q[2]);
        nrm.push(dx * 0.3, 1, dz * 0.3);
        part.push(1);
        shade.push(0.6 + 0.4 * (q[1] / 0.9));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.normalizeNormals();
  g.setAttribute("part", new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute("shade", new THREE.Float32BufferAttribute(shade, 1));
  return g;
}

/** A fallen log lying along x, 1 unit long, resting on the ground, with a slightly lumpy surface. */
function buildLog(): THREE.BufferGeometry {
  const r = 0.035;
  const log = new THREE.CylinderGeometry(r * 0.8, r, 1, 8, 4, false);
  log.rotateZ(Math.PI / 2);
  log.translate(0, r * 0.7, 0); // half sunk into the leaf litter
  return tag(log, 0, () => 1);
}
