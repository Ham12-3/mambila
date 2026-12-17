// Basic light, sky and haze so colours can be judged. Phase 6 replaces this with a
// physically based sky, shadows and tone mapping.
import * as THREE from "three/webgpu";
import {
  cameraPosition, float, fog, max, mix, normalWorldGeometry, positionWorld, pow, select, uniform,
} from "three/tsl";
import { HAZE_DENSITY, HAZE_SCALE_HEIGHT_M } from "./config";
import type { Season } from "./params";

/** Centre of the area (realism brief). */
const LAT = 7.085, LON = 11.06, UTC_OFFSET_H = 1; // West Africa Time
/** Dates the seasons are set on: the satellite image is from 16 Dec (dry); mid-August is the wettest. */
const SEASON_DATE: Record<Season, { month: number; day: number }> = {
  dry: { month: 12, day: 16 },
  wet: { month: 8, day: 15 },
};

/**
 * Look per season. Dry: pale, warm harmattan haze. Wet: grey, cooler.
 * Dry light is set so the map from above (haze off) is as bright as the satellite image
 * (checked Dec 2026: linear mean within a few % per channel). Wet is scaled the same way, not checked.
 */
const LOOK: Record<Season, { zenith: number; horizon: number; sun: number; sunI: number; sky: number; ground: number; ambI: number; haze: number }> = {
  dry: { zenith: 0x9db1c4, horizon: 0xd8d4c8, sun: 0xfff1dc, sunI: 3.4, sky: 0xd5dce2, ground: 0x7a5f46, ambI: 1.3, haze: 1 },
  wet: { zenith: 0x8e9aa6, horizon: 0xb9bfc2, sun: 0xf4f4f0, sunI: 2.1, sky: 0xc4ccd2, ground: 0x4f5a3c, ambI: 1.8, haze: 1.4 },
};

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
  /** Place the sun light around a target so its direction stays right (shadows come in phase 6). */
  update(target: THREE.Vector3): void;
}

export function setupSky(scene: THREE.Scene, hour: number, season: Season, haze = true): Sky {
  const look = LOOK[season];
  const sun = sunPosition(hour, season);
  // Fade the sun out as it sets; keep a little light at night so the scene is not black.
  const day = THREE.MathUtils.smoothstep(sun.elevation, -4, 6);

  const sunLight = new THREE.DirectionalLight(look.sun, look.sunI * day);
  scene.add(sunLight, sunLight.target);
  scene.add(new THREE.HemisphereLight(look.sky, look.ground, look.ambI * (0.15 + 0.85 * day)));

  // Sky: horizon colour (same as the haze) up to a pale zenith. Below the horizon stays horizon colour.
  const zenith = uniform(new THREE.Color(look.zenith).multiplyScalar(0.2 + 0.8 * day));
  const horizon = uniform(new THREE.Color(look.horizon).multiplyScalar(0.2 + 0.8 * day));
  scene.backgroundNode = mix(horizon, zenith, pow(max(normalWorldGeometry.y, 0), 0.45));

  // Haze: exponential fog that thins with height (dust settles low). Integrated along each view ray,
  // so looking down from high up sees little of it and long views across the plateau fade to pale.
  const density = float(HAZE_DENSITY * look.haze), scale = float(HAZE_SCALE_HEIGHT_M);
  const ray = positionWorld.sub(cameraPosition);
  const h0 = cameraPosition.y, h1 = positionWorld.y;
  const e0 = h0.negate().div(scale).exp(), e1 = h1.negate().div(scale).exp();
  const dh = h1.sub(h0);
  const avgDensity = select(dh.abs().greaterThan(1), scale.mul(e0.sub(e1)).div(dh), e0);
  const factor = float(1).sub(ray.length().mul(avgDensity).mul(density).negate().exp());
  if (haze) scene.fogNode = fog(horizon, factor);

  return {
    sun,
    update(target) {
      sunLight.target.position.copy(target);
      sunLight.position.copy(target).addScaledVector(sun.direction, 1000);
    },
  };
}
