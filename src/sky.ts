// Sun, sky, haze and shadows (phase 6).
// The sun's position is computed for the place and date; its colour, the sky, the haze and the ambient light
// come from one model (atmosphere.ts). Shadows: cascaded shadow maps from the real trees near the camera,
// and the sun-horizon map (sunHorizon.ts) for hills everywhere and for the canopy further out.
import * as THREE from "three/webgpu";
import { positionWorld, uniform, varying } from "three/tsl";
import { CSMShadowNode } from "three/addons/csm/CSMShadowNode.js";
import { createAtmosphere } from "./atmosphere";
import { createClouds } from "./clouds";
import { SHADOW_CASCADES, SHADOW_FAR_M, SHADOW_MAP_PX, WET_DUST_SCALE } from "./config";
import type { Season } from "./params";
import type { SunHorizon } from "./sunHorizon";

/** Centre of the area (realism brief). */
const LAT = 7.085, LON = 11.06, UTC_OFFSET_H = 1; // West Africa Time
/** Dates the seasons are set on: the satellite image is from 16 Dec (dry); mid-August is the wettest. */
const SEASON_DATE: Record<Season, { month: number; day: number }> = {
  dry: { month: 12, day: 16 },
  wet: { month: 8, day: 15 },
};
/** How far the shadow cameras reach toward the sun beyond the view, so tall trees outside it still cast. */
const LIGHT_MARGIN_M = 250;

export interface SunPosition {
  /** Degrees above the horizon. */
  elevation: number;
  /** Degrees clockwise from north. */
  azimuth: number;
  /** Unit vector toward the sun in world space (x east, y up, z south). */
  direction: THREE.Vector3;
}

/** Sun position from NOAA's approximate formulas (good to about a degree). */
export function sunPosition(hour: number, season: Season, year = 2026): SunPosition {
  const { month, day } = SEASON_DATE[season];
  const dayOfYear = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86400000);
  const g = (2 * Math.PI / 365) * (dayOfYear - 1 + (hour - 12) / 24);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const trueSolarMin = hour * 60 + eqTime + 4 * LON - 60 * UTC_OFFSET_H;
  const ha = THREE.MathUtils.degToRad(trueSolarMin / 4 - 180);
  const lat = THREE.MathUtils.degToRad(LAT);

  const cosZen = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const elev = Math.asin(THREE.MathUtils.clamp(cosZen, -1, 1));
  // Azimuth from south, westward positive; +180 makes it clockwise from north.
  const azSouth = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat));
  const az = azSouth + Math.PI;

  const direction = new THREE.Vector3(
    Math.sin(az) * Math.cos(elev),
    Math.sin(elev),
    -Math.cos(az) * Math.cos(elev),
  );
  return {
    elevation: THREE.MathUtils.radToDeg(elev),
    azimuth: (THREE.MathUtils.radToDeg(az) + 360) % 360,
    direction,
  };
}

export interface Sky {
  sun: SunPosition;
  /** Call once the camera exists: the shadow cascades follow it. */
  attach(camera: THREE.Camera, renderer: THREE.WebGPURenderer): void;
  /** Each frame, before the forest picks its shadow casters. */
  update(camera: THREE.Camera): void;
  /** Fixed views: slide the clouds so these ground points are in sun (clouds.ts); the shift in metres, or 0. */
  clearCloudShadows(points: THREE.Vector3[]): number;
  /** Call after the camera's projection changes. */
  resize(): void;
  /** Each cascade's shadow-camera frustum this frame (cascade 0 nearest); empty before attach. */
  shadowFrusta(): THREE.Frustum[];
  /** Sky colour in a world direction (TSL), for water reflections. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  skyColour(dir: any): any;
  /** How much sun reaches a world point past hills and clouds (TSL, 0..1), or null when nothing can block it. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sunVisibility(world: any): any;
}

export function setupSky(
  scene: THREE.Scene, hour: number, season: Season, minAltitude: number, horizon: SunHorizon | null, haze = true,
  cloudCover = 0,
): Sky {
  const sun = sunPosition(hour, season);
  // No clouds without haze: the map view matches the satellite image, which has neither.
  const clouds = haze && cloudCover > 0 ? createClouds(cloudCover) : null;
  const air = createAtmosphere(minAltitude, sun.direction, season === "wet" ? WET_DUST_SCALE : 1, clouds);

  const sunLight = new THREE.DirectionalLight(air.sun, 1);
  // Land and far-canopy shadows multiply the sun wherever it lights something.
  const sunColour = uniform(air.sun);
  // three.js reads light.colorNode (WebGPU lights), not in its types.
  // Hills between the sun and a point (sunHorizon.ts), per vertex: the map is 10 m cells, and per pixel it cost ~1 ms.
  // Cloud shadows (clouds.ts) the same way: they are hundreds of metres across.
  const landVis = horizon ? horizon.visibility(positionWorld) : null;
  const cloudVis = clouds ? clouds.shadow(positionWorld, sun.direction) : null;
  const vis = landVis && cloudVis ? landVis.mul(cloudVis) : landVis ?? cloudVis;
  (sunLight as unknown as { colorNode: unknown }).colorNode = vis ? sunColour.mul(varying(vis, "vSunHorizon")) : sunColour;
  sunLight.castShadow = true;
  const s = sunLight.shadow;
  s.mapSize.set(SHADOW_MAP_PX, SHADOW_MAP_PX);
  s.camera.near = 1;
  s.camera.far = LIGHT_MARGIN_M + SHADOW_FAR_M * 2;
  s.bias = -0.0004;
  s.normalBias = 0.06;
  const csm = new CSMShadowNode(sunLight, { cascades: SHADOW_CASCADES, maxFar: SHADOW_FAR_M, mode: "practical", lightMargin: LIGHT_MARGIN_M });
  csm.fade = true; // soft hand-over between cascades, and the shadows fade out toward SHADOW_FAR_M
  s.shadowNode = csm;
  scene.add(sunLight, sunLight.target);

  scene.add(new THREE.HemisphereLight(air.skyAmbient, air.groundAmbient, 1));
  scene.backgroundNode = air.background;
  if (haze) scene.fogNode = air.fog;

  // CSMShadowNode makes its cascade lights when first drawn; make them now so the forest can pick shadow
  // casters per cascade (each cascade's camera sees only its own layer: 1, 2, 3).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const node = csm as any;
  let attached = false;
  const frusta: THREE.Frustum[] = [];

  return {
    sun,
    skyColour: air.skyColour,
    sunVisibility: (world) => {
      const l = horizon ? horizon.visibility(world) : null, c = clouds ? clouds.shadow(world, sun.direction) : null;
      return l && c ? l.mul(c) : l ?? c;
    },
    clearCloudShadows: (points) => (clouds ? clouds.clearShadowsOn(points, sun.direction) : 0),
    attach(camera, renderer) {
      node._init({ camera, renderer });
      node.lights.forEach((lw: THREE.DirectionalLight, i: number) => lw.shadow.camera.layers.set(1 + i));
      attached = true;
    },
    update(camera) {
      sunLight.target.position.copy(camera.position);
      sunLight.position.copy(camera.position).addScaledVector(sun.direction, 1000);
      sunLight.updateMatrixWorld();
      sunLight.target.updateMatrixWorld();
      if (!attached) return;
      node.updateBefore();
      frusta.length = 0;
      for (const lw of node.lights as THREE.DirectionalLight[]) {
        lw.shadow.updateMatrices(lw);
        frusta.push(lw.shadow.getFrustum());
      }
    },
    resize() {
      if (attached) csm.updateFrustums();
    },
    shadowFrusta: () => frusta,
  };
}
