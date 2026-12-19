// Close-up ground materials (phase 3).
//
// Far away the satellite image is the ground colour. Near the camera the terrain blends in real
// ground textures (CC0, Poly Haven, fetched by scripts/fetch_ground_textures.mjs), chosen per spot by
// the land cover in data/landcover/classes.png.
//
// Colour matching: every texture except the forest floor is divided by its own mean colour and
// multiplied by the satellite colour at the same spot. So close up the texture adds only its detail
// (grass blades, stones, shadows) and the average colour is exactly the satellite's: no visible jump
// where the detail fades out. The forest floor keeps its own leaf-litter colour, because the satellite
// sees the canopy there, not the ground.
//
// Burnt grass: data/satellite/nbr.png (burn ratio from the same Sentinel-2 scene, made by
// scripts/fetch_geo.py) turns grass into burnt ground where the December 2026 image shows fresh burn scars.
import * as THREE from "three/webgpu";
import {
  cameraPosition, dFdx, dFdy, float, floor, Fn, fract, If, luminance, max, mix, mx_noise_float, normalize, select, sin, smoothstep, texture, vec2, vec3,
} from "three/tsl";
import {
  BURN_NBR_FULL, BURN_NBR_START, DETAIL_FAR_M, GRASS_WET_CHROMA, GRASS_WET_DEEP_CHROMA, GRASS_WET_GAIN, FOREST_SOIL, FOREST_MOSS, FOREST_BARE_SHARE, FOREST_MOSS_SHARE, FOREST_FLOOR_GAIN, GRASS_BLADE_CHROMA, GRASS_BLADE_GAIN, GRASS_GREEN_CHROMA, GRASS_GREEN_SHARE, DETAIL_NEAR_M, GRAZING_FADE_FROM, GRAZING_FADE_TO, GROUND_NORMAL_STRENGTH, LANDCOVER_EDGE_WARP_M,
  FARM_ROW_M, FARM_ROWS_NEAR_M, FARM_ROWS_FAR_M, FARM_SOIL_TINT, FARM_STUBBLE_CHROMA, FARM_CROP_CHROMA, FARM_RIDGED_SHARE, FARM_STUBBLE_SHARE,
} from "./config";
import { bilinear } from "./bilinear";
import type { TerrainData } from "./terrainData";
import type { TerrainFeatures } from "./terrainFeatures";
import { WET } from "./season";
import { plotAt } from "./farmPlots";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

type MaterialName = "grass" | "forest" | "bare" | "farm" | "burnt";
/** Channel of the weights texture for each land-cover material (R, G, B, A). */
const ORDER: MaterialName[] = ["grass", "forest", "bare", "farm"];

/** Land-cover class (landcover.json) -> material. Classes not listed fall back to grass. */
const CLASS_MATERIAL: Record<number, Exclude<MaterialName, "burnt">> = {
  10: "forest",
  20: "grass", // shrub
  30: "grass",
  40: "farm",
  50: "bare", // built-up: compacted red soil around houses
  60: "bare",
  80: "farm", // water: muddy banks (the streams are narrower than a pixel)
  90: "grass", // wetland
};

interface Manifest {
  materials: Record<MaterialName, {
    id: string; tile_m: number; diffuse: string; normal: string; mean_linear: [number, number, number];
  }>;
}

export interface GroundMaterials {
  /**
   * Final colour and world normal for a terrain fragment.
   * @param world  fragment position (world, metres)
   * @param satellite  satellite colour at that spot (linear)
   * @param normal  geometric world normal from the heights
   */
  shade(world: N, satellite: N, normal: N): { color: N; normal: N; rock: N; gully: N; scar: N };
  /** 0..1: grass land cover (grass, shrub, wetland) at world xz (no edge noise). */
  grassAt(xz: N): N;
  /** 0..1: forest land cover at world xz (no edge noise). */
  forestAt(xz: N): N;
  /** 0..1: how burnt the grass is at world xz (from data/satellite/nbr.png). Safe in any control flow. */
  burnt(xz: N): N;
}

/**
 * Hue of dry grass seen from the side at world xz (luminance 1): gold, with greener patches about
 * 40-150 m across. Terrain and tussocks share it, so the tussocks match the ground beyond them.
 */
export function grassChroma(xz: N): N {
  const n: N = mx_noise_float(xz.mul(0.022)).add(mx_noise_float(xz.mul(0.07).add(vec2(31.7, 12.9))).mul(0.5));
  const green: N = smoothstep(-0.3, 0.3, n).mul(GRASS_GREEN_SHARE);
  // Wet season: fresh green everywhere, deeper in the lush patches.
  if (WET) return mix(vec3(...GRASS_WET_CHROMA), vec3(...GRASS_WET_DEEP_CHROMA), green).mul(GRASS_WET_GAIN);
  return mix(vec3(...GRASS_BLADE_CHROMA), vec3(...GRASS_GREEN_CHROMA), green).mul(GRASS_BLADE_GAIN);
}

/** Dry grass as the blades look from the side: colour c's brightness with the hue at xz (config.ts). */
export function bladeColour(c: N, xz: N): N {
  return grassChroma(xz).mul(luminance(c));
}

export async function loadGroundMaterials(data: TerrainData, features?: TerrainFeatures): Promise<GroundMaterials> {
  const base = `${import.meta.env.BASE_URL}assets/ground`;
  const manifest: Manifest = await (await fetch(`${base}/ground.json`)).json();
  const loader = new THREE.TextureLoader();
  const load = async (file: string, srgb: boolean) => {
    const t = await loader.loadAsync(`${base}/${file}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  const mats = await Promise.all([...ORDER, "burnt" as const].map(async (name) => {
    const m = manifest.materials[name];
    const [diffuse, normal] = await Promise.all([load(m.diffuse, true), load(m.normal, false)]);
    return { name, tile: m.tile_m, mean: new THREE.Vector3(...m.mean_linear), diffuse, normal };
  }));

  const weights = buildWeights(data);
  // Wet stream banks (data.wet from streams.ts) in R; rock, gullies and red-soil scars (terrainFeatures.ts) in G, B, A.
  // One texture for all four, read without a sampler: the ground shader has no room for another.
  const wetPx = new Uint8Array(data.wet.length * 4);
  for (let i = 0; i < data.wet.length; i++) {
    wetPx[i * 4] = Math.round(data.wet[i] * 255);
    if (features) for (let c = 0; c < 3; c++) wetPx[i * 4 + 1 + c] = features.bytes[i * 3 + c];
  }
  const wetTex = new THREE.DataTexture(wetPx, data.info.width_px, data.info.height_px, THREE.RGBAFormat, THREE.UnsignedByteType);
  wetTex.colorSpace = THREE.NoColorSpace;
  wetTex.minFilter = wetTex.magFilter = THREE.NearestFilter;
  wetTex.generateMipmaps = false;
  wetTex.needsUpdate = true;
  const nbr = await loader.loadAsync(`${import.meta.env.BASE_URL}data/satellite/nbr.png`);
  nbr.colorSpace = THREE.NoColorSpace;
  nbr.flipY = false; // row 0 is north, which is z = 0
  nbr.generateMipmaps = false;
  nbr.minFilter = nbr.magFilter = THREE.NearestFilter; // read with textureLoad (bilinear.ts): no sampler
  const { width_m, height_m, width_px, height_px } = data.info;
  // Data grids are read without samplers (bilinear.ts): the ground shader is at the sampler limit.
  const grid = (tex: THREE.Texture, uv: N): N => bilinear(tex, width_px, height_px, uv);

  // Burn scars are a dry-season thing (the burn ratio is from the 16 Dec image): none in the wet season.
  const burntAt = (uv: N): N =>
    WET ? float(0) : smoothstep(BURN_NBR_START, BURN_NBR_FULL, grid(nbr, uv).r.mul(2).sub(1));

  return {
    burnt: (xz) => burntAt(xz.div(vec2(width_m, height_m))),
    forestAt: (xz) => grid(weights, xz.div(vec2(width_m, height_m))).g,
    grassAt: (xz) => grid(weights, xz.div(vec2(width_m, height_m))).r,
    shade(world, satellite, geoNormal) {
      const xz: N = vec2(world.x, world.z);
      const dist: N = world.sub(cameraPosition).length();
      // Detail fades with distance, and where the view skims along the ground: past the 16x anisotropic
      // filtering limit (about 3.5 degrees) the textures shimmer into moire bands.
      const toCamera: N = cameraPosition.sub(world).div(max(dist, 1e-3));
      const skim: N = smoothstep(GRAZING_FADE_FROM, GRAZING_FADE_TO, geoNormal.dot(toCamera));
      const detail: N = float(1).sub(smoothstep(DETAIL_NEAR_M, DETAIL_FAR_M, dist)).mul(skim);
      // Texture derivatives come from the plain position, outside any branch (WGSL only allows
      // derivatives in uniform control flow); every sample below uses them explicitly.
      const dX: N = dFdx(xz), dY: N = dFdy(xz);
      const c = Math.cos(0.7), s = Math.sin(0.7);
      // Wet stream banks (streams.ts): 1 at the water, 0 about 10 m out. G, B, A: rock, gully, scar.
      const site: N = grid(wetTex, xz.div(vec2(width_m, height_m)));
      const wet: N = site.r;
      const turn = (v: N): N => vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)));

      // Everything below only matters where there is detail, and only for materials that are present,
      // so it sits in branches: far away the terrain costs one satellite read, as before.
      const blend = (wantNormal: boolean) => Fn(() => {
        const out: N = (wantNormal ? vec2(0, 0) : satellite).toVar();
        If(detail.greaterThan(0.002), () => {
          // Land-cover weights, with the 10 m pixel edges moved about by noise so they are not straight.
          const warp: N = vec2(
            mx_noise_float(xz.mul(0.08)), mx_noise_float(xz.mul(0.08).add(vec2(17.3, 5.1))),
          ).mul(LANDCOVER_EDGE_WARP_M);
          const uvMap: N = xz.add(warp).div(vec2(width_m, height_m));
          const wRaw: N = grid(weights, uvMap);
          const w: N = wRaw.div(max(wRaw.x.add(wRaw.y).add(wRaw.z).add(wRaw.w), 1e-3));
          // Burnt grass, from the burn ratio (stored as (NBR + 1) / 2).
          const burnt: N = burntAt(uvMap);
          const wAt = [w.x.mul(float(1).sub(burnt)), w.y, w.z, w.w, w.x.mul(burnt)];

          // Hiding the tiling: each texture is read twice at shifted positions, with the shift changing
          // in patches across the ground (Inigo Quilez, "texture repetition", technique 3), plus once at a
          // larger scale, turned, for slow variation.
          const xzBent: N = xz.add(warp.mul(0.15));
          const patch: N = mx_noise_float(xz.mul(0.06)).mul(0.5).add(0.5).mul(8);
          const patchI: N = floor(patch);
          const patchBlend: N = smoothstep(0.2, 0.8, fract(patch));
          const shiftA: N = sin(vec2(3, 7).mul(patchI)), shiftB: N = sin(vec2(3, 7).mul(patchI.add(1)));
          const varied = (tex: THREE.Texture, uv: N, scale: number): N => {
            const gx: N = dX.div(scale), gy: N = dY.div(scale);
            return mix(texture(tex, uv.add(shiftA)).grad(gx, gy), texture(tex, uv.add(shiftB)).grad(gx, gy), patchBlend);
          };
          const satLuma: N = luminance(satellite);

          const acc: N = (wantNormal ? vec2(0, 0) : vec3(0, 0, 0)).toVar();
          mats.forEach((m, i) => {
            If(wAt[i].greaterThan(0.002), () => {
              const uvSmall: N = xzBent.div(m.tile);
              if (wantNormal) {
                acc.addAssign(varied(m.normal, uvSmall, m.tile).xy.mul(2).sub(1).mul(wAt[i]));
                return;
              }
              const large = m.tile * 3.7;
              const diff: N = varied(m.diffuse, uvSmall, m.tile).rgb.mul(0.7)
                .add(texture(m.diffuse, turn(xzBent).div(large)).grad(turn(dX).div(large), turn(dY).div(large)).rgb.mul(0.3));
              const ownMean: N = vec3(m.mean.x, m.mean.y, m.mean.z);
              // Forest floor: its own colour (the satellite sees canopy). Burnt ground: its own ash colours
              // at the satellite's brightness. Everything else: the satellite colour with the texture's detail.
              let col: N = m.name === "forest" ? diff
                : m.name === "burnt" ? diff.mul(satLuma.div(luminance(ownMean)))
                : satellite.mul(diff.div(ownMean));
              if (m.name === "forest") {
                // Realism plan I3, floor detail: the litter lies thicker and thinner in patches a few metres
                // across; where it is thinnest the soil shows (dark red-brown, its grain from the litter's own
                // light and dark); towards streams and in damp hollows the floor is darker, with moss.
                // No new textures: the ground shader is at the sampler limit. Colours and shares are GUESSES
                // (no photos of the floor inside Ngel Nyaki).
                const litterN: N = mx_noise_float(xz.mul(0.09)).mul(0.65).add(mx_noise_float(xz.mul(0.31).add(vec2(3.1, 7.7))).mul(0.35));
                const thick: N = smoothstep(-0.5, 0.5, litterN);
                const grain: N = luminance(diff).div(luminance(ownMean));
                const soil: N = vec3(...FOREST_SOIL).mul(mix(0.6, 1.4, smoothstep(0.3, 1.8, grain)));
                const bare: N = smoothstep(FOREST_BARE_SHARE + 0.12, FOREST_BARE_SHARE - 0.12, thick).mul(0.85); // a few leaves stay
                const mossN: N = mx_noise_float(xz.mul(0.05).add(vec2(11.3, 2.9)));
                const moss: N = max(smoothstep(0.05, 0.6, wet), smoothstep(1 - FOREST_MOSS_SHARE, 1.2 - FOREST_MOSS_SHARE, mossN.mul(0.5).add(0.5)))
                  .mul(0.55);
                const litter: N = diff.mul(mix(0.82, 1.12, thick));
                const floorCol: N = mix(litter, soil, bare);
                col = mix(floorCol, vec3(...FOREST_MOSS).mul(grain), moss.mul(float(1).sub(bare.mul(0.5)))).mul(FOREST_FLOOR_GAIN);
              }
              if (m.name === "farm") {
                // Realism plan K3, farm plots (farmPlots.ts): each plot is ridged soil, stubble or fallow (dry season),
                // or young or taller crop in rows (wet season), with a grassy strip along its edge. Rows fade out
                // with distance before they could shimmer. Colours and shares are GUESSES from the farm photos.
                const plot: N = plotAt(xz);
                const lum: N = luminance(col);
                const ridge: N = sin(plot.w.mul(Math.PI * 2 / FARM_ROW_M)).mul(0.5).add(0.5);
                const rows: N = float(1).sub(smoothstep(FARM_ROWS_NEAR_M, FARM_ROWS_FAR_M, dist));
                const ridged: N = WET
                  ? mix(col.mul(vec3(0.85, 0.75, 0.66)), lum.mul(vec3(...FARM_CROP_CHROMA)), mix(0.45, smoothstep(0.35, 0.75, ridge), rows))
                  : col.mul(vec3(...FARM_SOIL_TINT)).mul(mix(1, mix(0.68, 1.22, ridge), rows));
                const stubble: N = WET
                  ? lum.mul(vec3(...FARM_CROP_CHROMA)).mul(mix(1, mix(0.8, 1.1, ridge), rows)).mul(0.95)
                  : lum.mul(vec3(...FARM_STUBBLE_CHROMA)).mul(mix(1, mix(0.88, 1.08, ridge), rows));
                const typed: N = select(plot.x.lessThan(FARM_RIDGED_SHARE), ridged,
                  select(plot.x.lessThan(FARM_RIDGED_SHARE + FARM_STUBBLE_SHARE), stubble, col));
                const inPlot: N = smoothstep(0.4, 1.3, plot.z).mul(float(1).sub(smoothstep(0.1, 0.5, wet)));
                col = mix(col, typed, inPlot);
              }
              acc.addAssign(col.mul(wAt[i]));
            });
          });
          out.assign(wantNormal ? acc.mul(detail) : mix(satellite, acc, detail));
        });
        return out;
      })();

      // Normal map: image right = +x (east), image up = +z (south), as the textures are laid flat.
      const bump: N = blend(true).mul(GROUND_NORMAL_STRENGTH);
      // Wet banks: darker, cooler mud (GUESS: no stream photos yet).
      const base: N = blend(false).toVar();
      const lit: N = mix(base, base.mul(vec3(0.42, 0.4, 0.36)), wet.mul(0.85));
      return { color: lit, normal: normalize(geoNormal.add(vec3(bump.x, 0, bump.y))), rock: site.g, gully: site.b, scar: site.a };
    },
  };
}

/** RGBA8 texture on the data grid: how much of each material, from the land-cover classes. */
function buildWeights(data: TerrainData): THREE.DataTexture {
  const { width_px: W, height_px: H } = data.info;
  const px = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const name = CLASS_MATERIAL[data.classes[i]] ?? "grass";
    px[i * 4 + ORDER.indexOf(name)] = 255;
  }
  const tex = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = tex.magFilter = THREE.NearestFilter; // read with textureLoad (bilinear.ts): no sampler
  tex.generateMipmaps = false;
  tex.flipY = false; // row 0 is north, which is z = 0
  tex.needsUpdate = true;
  return tex;
}
