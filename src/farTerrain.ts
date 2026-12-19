// The horizon ring (realism plan C1): coarse real terrain out to about 80 km, drawn only past the edge of the main
// height grid, so the far ranges of the escarpment photos stand where the haze alone used to be.
//
// Data: data/terrain_far/ (scripts/fetch_geo.py --far-only): Copernicus DEM GLO-90 heights and WorldCover land
// cover on a 200 m grid, 160 km square, centred on the main grid. Drawn as a polar mesh round the main grid in
// FAR_SECTORS slices (each culled on its own): fine near the data edge, coarse far out. Colour: the mean satellite
// colour of each land-cover class inside the main grid (so forest and grass far off look like they do near), blended
// into the satellite colour itself along the edge, where heights also blend into the main grid's.
// The earth curves away: past the data edge each vertex drops by (d^2 - s^2) / 2R, d its distance from the camera,
// s the distance to where its line from the camera leaves the main grid (about), R the earth's radius stretched by
// refraction. Over the main grid itself nothing drops (13 km: under 12 m), so the edge has no step.
import * as THREE from "three/webgpu";
import { attribute, cameraPosition, clamp, Discard, float, Fn, select, max, positionLocal, positionWorld, varying, vec2, vec3 } from "three/tsl";
import { EARTH_RADIUS_EFF_M, FAR_EDGE_BLEND_M, FAR_OVERLAP_M, FAR_INNER_M, FAR_RINGS, FAR_RING_M, FAR_SECTORS, FAR_SEGMENTS } from "./config";
import type { TerrainData } from "./terrainData";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

interface FarInfo {
  width_px: number; height_px: number; metres_per_pixel: number; offset_from_main_m: [number, number];
}

export interface FarTerrain {
  group: THREE.Group;
  triangles: number;
}

/** Linear colours for WorldCover classes missing from the main grid (GUESSES). */
const FALLBACK: Record<number, [number, number, number]> = {
  80: [0.02, 0.03, 0.035], // water
  90: [0.05, 0.06, 0.03], // wetland
  60: [0.25, 0.16, 0.1], // bare
};

export async function createFarTerrain(data: TerrainData, satellite: THREE.Texture): Promise<FarTerrain> {
  const base = `${import.meta.env.BASE_URL}data/terrain_far/`;
  const [info, heightBuf, classImg] = await Promise.all([
    fetch(base + "far.json").then((r) => r.json() as Promise<FarInfo>),
    fetch(base + "height_far.f32").then((r) => r.arrayBuffer()),
    new THREE.ImageLoader().loadAsync(base + "classes_far.png"),
  ]);
  const FW = info.width_px, FH = info.height_px, fm = info.metres_per_pixel, [ox, oz] = info.offset_from_main_m;
  // Heights in the app are above the main grid's lowest point (terrainData.ts), as here.
  const farH = new Float32Array(heightBuf).map((h) => h - data.info.min_height_m);
  const farCls = readGray(classImg);
  const { width_px: W, height_px: H, metres_per_pixel: mpp, width_m: WM, height_m: HM } = data.info;

  // Mean linear satellite colour per land-cover class over the main grid.
  const sat = readRGBA(satellite.image as CanvasImageSource & { width: number; height: number });
  const sx = sat.width / W, sz = sat.height / H;
  const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const satAt = (x: number, z: number): [number, number, number] => {
    const px = Math.min(sat.width - 1, Math.max(0, Math.floor((x / mpp) * sx)));
    const pz = Math.min(sat.height - 1, Math.max(0, Math.floor((z / mpp) * sz)));
    const o = (pz * sat.width + px) * 4;
    return [lin(sat.data[o]), lin(sat.data[o + 1]), lin(sat.data[o + 2])];
  };
  const sums = new Map<number, [number, number, number, number]>();
  for (let j = 0; j < H; j += 2) {
    for (let i = 0; i < W; i += 2) {
      const c = data.classes[j * W + i], s = satAt((i + 0.5) * mpp, (j + 0.5) * mpp);
      const t = sums.get(c) ?? [0, 0, 0, 0];
      t[0] += s[0]; t[1] += s[1]; t[2] += s[2]; t[3]++;
      sums.set(c, t);
    }
  }
  const grass = sums.get(30);
  const classColour = (c: number): [number, number, number] => {
    const t = sums.get(c);
    if (t && t[3] > 50) return [t[0] / t[3], t[1] / t[3], t[2] / t[3]];
    if (FALLBACK[c]) return FALLBACK[c];
    return grass ? [grass[0] / grass[3], grass[1] / grass[3], grass[2] / grass[3]] : [0.15, 0.12, 0.06];
  };
  const palette = new Map<number, [number, number, number]>();
  const colourOfCell = (c: number) => { let p = palette.get(c); if (!p) { p = classColour(c); palette.set(c, p); } return p; };

  /** Far grid, bilinear on pixel centres: height, and the class colour averaged over the four cells. */
  const farAt = (x: number, z: number): { h: number; col: [number, number, number] } => {
    const px = (x - ox) / fm - 0.5, pz = (z - oz) / fm - 0.5;
    const x0 = Math.max(0, Math.min(FW - 2, Math.floor(px))), z0 = Math.max(0, Math.min(FH - 2, Math.floor(pz)));
    const fx = Math.min(Math.max(px - x0, 0), 1), fz = Math.min(Math.max(pz - z0, 0), 1);
    const w = [(1 - fx) * (1 - fz), fx * (1 - fz), (1 - fx) * fz, fx * fz];
    const idx = [z0 * FW + x0, z0 * FW + x0 + 1, (z0 + 1) * FW + x0, (z0 + 1) * FW + x0 + 1];
    let h = 0;
    const col: [number, number, number] = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      h += farH[idx[k]] * w[k];
      const c = colourOfCell(farCls[idx[k]]);
      col[0] += c[0] * w[k]; col[1] += c[1] * w[k]; col[2] += c[2] * w[k];
    }
    return { h, col };
  };
  /** Height and colour of the ring at x, z: the far grid, blended into the main grid near its edge. */
  const at = (x: number, z: number): { h: number; col: [number, number, number] } => {
    const f = farAt(x, z);
    const ex = Math.max(0, -x, x - WM), ez = Math.max(0, -z, z - HM), e = Math.hypot(ex, ez);
    if (e >= FAR_EDGE_BLEND_M) return f;
    const t = 1 - e / FAR_EDGE_BLEND_M, wgt = t * t * (3 - 2 * t);
    const cx = Math.min(Math.max(x, mpp), WM - mpp), cz = Math.min(Math.max(z, mpp), HM - mpp);
    const s = satAt(cx, cz), hm = data.rawAt(cx, cz);
    return {
      h: f.h + (hm - f.h) * wgt,
      col: [f.col[0] + (s[0] - f.col[0]) * wgt, f.col[1] + (s[1] - f.col[1]) * wgt, f.col[2] + (s[2] - f.col[2]) * wgt],
    };
  };

  // Material: vertex colour, dropped by the earth's curve past the data edge, nothing drawn over the main grid.
  // Diffuse only: a standard material's grazing-angle highlight made a bright sun glint on the far ridges.
  const material = new THREE.MeshLambertNodeMaterial();
  material.name = "far-terrain";
  const p: N = positionLocal;
  const d: N = vec2(p.x, p.z).sub(vec2(cameraPosition.x, cameraPosition.z));
  const onEdge: N = clamp(vec2(p.x, p.z), vec2(0, 0), vec2(WM, HM)).sub(vec2(cameraPosition.x, cameraPosition.z));
  const drop: N = max(d.dot(d).sub(onEdge.dot(onEdge)), 0).div(2 * EARTH_RADIUS_EFF_M);
  // Inside the main grid the ring runs on under the main terrain for FAR_OVERLAP_M, a little below it (more with
  // distance, past the depth buffer's precision there), so no pinholes of sky open along the join.
  const inRect: N = p.x.greaterThan(0).and(p.x.lessThan(WM)).and(p.z.greaterThan(0)).and(p.z.lessThan(HM));
  const tuck: N = select(inRect, max(d.length().mul(0.002), 0.5), float(0));
  material.positionNode = vec3(p.x, p.y.sub(drop).sub(tuck), p.z);
  const vCol: N = varying(attribute("colour", "vec3"), "vFarColour");
  const inset = FAR_OVERLAP_M; // the ring stops this far inside the main grid's edge
  material.colorNode = Fn(() => {
    const w: N = positionWorld;
    Discard(w.x.greaterThan(inset).and(w.x.lessThan(WM - inset)).and(w.z.greaterThan(inset)).and(w.z.lessThan(HM - inset)));
    return vCol;
  })();

  // Polar mesh round the main grid's centre, in sectors. Triangles wholly inside the main grid are left out.
  const group = new THREE.Group();
  group.name = "far-terrain";
  const cx = WM / 2, cz = HM / 2;
  const radii = Array.from({ length: FAR_RINGS }, (_, i) => FAR_INNER_M * (FAR_RING_M / FAR_INNER_M) ** (i / (FAR_RINGS - 1)));
  const per = FAR_SEGMENTS / FAR_SECTORS;
  const inside = (x: number, z: number) => x > inset && x < WM - inset && z > inset && z < HM - inset;
  let triangles = 0;
  for (let s = 0; s < FAR_SECTORS; s++) {
    const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [], inn: boolean[] = [];
    for (let i = 0; i < FAR_RINGS; i++) {
      const r = radii[i];
      // Normals from differences about one ring step apart (never finer than the 200 m data far out).
      const e = Math.max(60, r * 0.012);
      for (let a = 0; a <= per; a++) {
        const ang = ((s * per + a) / FAR_SEGMENTS) * Math.PI * 2;
        const x = cx + Math.cos(ang) * r, z = cz + Math.sin(ang) * r;
        const v = at(x, z);
        pos.push(x, v.h, z);
        col.push(...v.col);
        const n = new THREE.Vector3(at(x - e, z).h - at(x + e, z).h, 2 * e, at(x, z - e).h - at(x, z + e).h).normalize();
        nrm.push(n.x, n.y, n.z);
        inn.push(inside(x, z));
      }
    }
    const row = per + 1;
    for (let i = 0; i < FAR_RINGS - 1; i++) {
      for (let a = 0; a < per; a++) {
        const v0 = i * row + a, v1 = v0 + 1, v2 = v0 + row, v3 = v2 + 1;
        // Counter-clockwise seen from above (angle runs from +x towards +z), so the faces point up.
        if (!(inn[v0] && inn[v1] && inn[v2])) idx.push(v0, v1, v2);
        if (!(inn[v1] && inn[v2] && inn[v3])) idx.push(v1, v3, v2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute("colour", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 500; // the earth's curve lowers far vertices by up to about 450 m
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `far-terrain-${s}`;
    group.add(mesh);
    triangles += idx.length / 3;
  }
  return { group, triangles };
}

function readRGBA(img: CanvasImageSource & { width: number; height: number }): ImageData {
  const canvas = new OffscreenCanvas(img.width, img.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2D canvas to read an image");
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, img.width, img.height);
}

function readGray(img: HTMLImageElement): Uint8Array {
  const d = readRGBA(img);
  const out = new Uint8Array(d.width * d.height);
  for (let i = 0; i < out.length; i++) out[i] = d.data[i * 4];
  return out;
}
