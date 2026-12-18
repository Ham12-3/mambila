// One model for the sky, the haze, the sun's colour and the ambient light (phase 6).
//
// Two kinds of particle, both thinning with height: air (scatters blue far more than red, 8 km scale height)
// and harmattan dust (nearly grey, scatters forward; config.ts). Along any ray the model gives how much of the
// far colour gets through (transmittance) and how much light the air and dust add on the way (in-scattering).
// The sky is a ray that never ends; the haze on the ground is the same sum for a ray that ends at the ground.
// So far ridges fade into the sky with no seam, and the sun's colour and the ambient light match the haze.
// Single scattering, with one constant for the rest (HAZE_BRIGHTNESS); no Earth curvature.
import * as THREE from "three/webgpu";
import {
  abs, cameraPosition, clamp, dot, exp, float, max, mix, normalize, normalWorldGeometry, output, positionWorld, pow,
  select, smoothstep, uniform, varying, vec3, vec4,
} from "three/tsl";
import { cloudRadiance, type Clouds } from "./clouds";
import {
  AIR_HAZE_GAIN, CLOUD_FADE_M, CLOUD_GAIN, DUST_ANISOTROPY, DUST_DENSITY, DUST_SCALE_HEIGHT_M, HAZE_BRIGHTNESS, HAZE_TINT, SKY_VEIL, SKY_VEIL_GAIN,
  SKY_GAP_TINT, SKY_VEIL_GAPS, SUN_ABOVE_DUST,
} from "./config";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
type RGB = [number, number, number];

/** Air at sea level: extinction per metre for red, green, blue (680, 550, 440 nm). */
const AIR_SEA: RGB = [5.8e-6, 13.5e-6, 33.1e-6];
const AIR_SCALE_M = 8000;
/** Dust is nearly grey: Angstrom exponent 0.3, typical of desert dust. */
const DUST_RGB: RGB = [Math.pow(680 / 550, -0.3), 1, Math.pow(440 / 550, -0.3)];
/** Share of the dust's forward peak that survives; multiple scattering spreads the rest (MULTI). */
const DUST_PEAK = 0.35;
/** Multiple-scattering floor on both phase functions, so haze facing away from the sun is not black. */
const MULTI = 0.5;
/** Sun's angular radius, and how bright its disc is drawn (enough to bloom, not physical). */
const SUN_RADIUS_DEG = 0.27;
const SUN_DISC = 60;
/** A sky ray: long enough that a level ray is all haze. */
const SKY_RAY_M = 400000;
/** Height (above the lowest point of the area) used for the sun's colour: the plateau, about 1,470 m. */
const PLATEAU_Y = 600;

export interface Atmosphere {
  /** Sun irradiance on the plateau, colour times intensity (for the DirectionalLight). */
  sun: THREE.Color;
  /** Ambient light from the sky above and the ground below (for the HemisphereLight). */
  skyAmbient: THREE.Color;
  groundAmbient: THREE.Color;
  /** Sky and sun disc, for scene.backgroundNode. */
  background: N;
  /** Haze for scene.fogNode. */
  fog: N;
  /** Sky colour (no sun disc) seen from the camera in a world direction, for reflections. */
  skyColour(dir: N): N;
}

/**
 * @param minAltitude  altitude of y = 0 (terrain.json min_height_m), for the air's density
 * @param sunDir       unit vector toward the sun
 * @param dustScale    more or less dust (or, in the wet season, water haze) than config.ts says
 * @param clouds       the cloud layer (clouds.ts), or null for a cloudless sky
 */
export function createAtmosphere(
  minAltitude: number, sunDir: THREE.Vector3, dustScale = 1, clouds: Clouds | null = null,
): Atmosphere {
  const airY0: RGB = AIR_SEA.map((b) => b * Math.exp(-minAltitude / AIR_SCALE_M)) as RGB;
  const dustY0: RGB = DUST_RGB.map((s) => s * DUST_DENSITY * dustScale) as RGB;
  const elev = Math.asin(THREE.MathUtils.clamp(sunDir.y, -1, 1));

  // --- CPU: the sun's colour on the plateau, and the ambient light ---
  const tSun = sunTransmittance(elev, airY0, dustY0);
  const day = THREE.MathUtils.smoothstep(THREE.MathUtils.radToDeg(elev), -4, 2);
  const sun = new THREE.Color(tSun[0], tSun[1], tSun[2]).multiplyScalar(SUN_ABOVE_DUST * day);

  // Sky irradiance on a level surface: cosine-weighted sky radiance over the dome, times pi.
  const sky = [0, 0, 0];
  let wSum = 0;
  for (const e of [10, 30, 50, 70, 88]) {
    for (let a = 0; a < 360; a += 30) {
      const er = THREE.MathUtils.degToRad(e), ar = THREE.MathUtils.degToRad(a);
      const d = new THREE.Vector3(Math.cos(er) * Math.sin(ar), Math.sin(er), Math.cos(er) * Math.cos(ar));
      const w = Math.sin(er) * Math.cos(er); // cosine weight times the solid angle of a band
      const L = skyRadianceCPU(d, sunDir, tSun, airY0, dustY0);
      for (let i = 0; i < 3; i++) sky[i] += L[i] * w * day;
      wSum += w;
    }
  }
  const skyAmbient = new THREE.Color(sky[0], sky[1], sky[2]).multiplyScalar(Math.PI / wSum);
  // Light coming up off dry grass and red soil: albedo times what reaches the ground.
  const onGround = sun.clone().multiplyScalar(Math.max(sunDir.y, 0)).add(skyAmbient);
  const groundAmbient = onGround.multiply(new THREE.Color(0.2, 0.14, 0.09));

  // --- GPU ---
  const uSunDir = uniform(sunDir.clone().normalize());
  const uTSun = uniform(new THREE.Vector3(tSun[0], tSun[1], tSun[2]));
  const uAir = vec3(...airY0), uDust = vec3(...dustY0);
  const uDay = uniform(day);
  // Thin cloud veil: lit from above by the sun and the sky, seen from below as diffuse light (config.ts).
  const veilC = sun.clone().multiplyScalar(Math.max(sunDir.y, 0)).add(skyAmbient).multiplyScalar(SKY_VEIL_GAIN / Math.PI);
  const uVeil = uniform(new THREE.Vector3(veilC.r * HAZE_TINT[0], veilC.g * HAZE_TINT[1], veilC.b * HAZE_TINT[2]));
  /** Clear sky radiance under the veil; the horizon is already bright with haze, so the veil grows with height. */
  const veilShare = clouds ? SKY_VEIL_GAPS : SKY_VEIL;
  // Between clouds the veil is thinner haze, bluer than the cloud veil it replaces.
  const veilColour: N = clouds ? uVeil.mul(vec3(...SKY_GAP_TINT)) : uVeil;
  const veiled = (clear: N, dirY: N): N => mix(clear, veilColour, smoothstep(0.0, 0.35, dirY).mul(veilShare));

  /** Integral of exp(-y / H) along a ray: start height y0, rise per metre dirY, length len. */
  const column = (H: number, y0: N, dirY: N, len: N): N => {
    const dh: N = dirY.mul(len);
    const e0: N = exp(y0.negate().div(H)), e1: N = exp(y0.add(dh).negate().div(H));
    return select(abs(dh).greaterThan(1), len.mul(H).mul(e0.sub(e1)).div(dh), len.mul(e0));
  };

  /** Transmittance and in-scattered light along a ray. */
  const along = (y0: N, dir: N, len: N): { T: N; L: N } => {
    const tauAir: N = uAir.mul(column(AIR_SCALE_M, y0, dir.y, len));
    const tauDust: N = uDust.mul(column(DUST_SCALE_HEIGHT_M, y0, dir.y, len));
    const tau: N = tauAir.add(tauDust);
    const T: N = exp(tau.negate());
    const c: N = dot(dir, uSunDir);
    const pAir: N = c.mul(c).add(1).mul(0.75);
    const g = DUST_ANISOTROPY;
    const hg: N = float(1 - g * g).div(pow(float(1 + g * g).sub(c.mul(2 * g)), 1.5));
    const pDust: N = mix(float(1), hg, DUST_PEAK);
    // Sunlight reaching the scattering dust: as dimmed as on the plateau for level rays, less for high ones.
    const sunAt: N = pow(uTSun, mix(1, 0.5, clamp(dir.y, 0, 1))).mul(SUN_ABOVE_DUST).mul(uDay);
    // Air is lit by the whole blue sky as well as the sun (multiple scattering), so its share is raised by
    // AIR_HAZE_GAIN: far ridges turn blue as in the photos. The CPU sky light below leaves it out (satellite match).
    const phase: N = tauAir.mul(pAir.add(MULTI)).mul(AIR_HAZE_GAIN).add(tauDust.mul(pDust.add(MULTI))).div(max(tau, 1e-6));
    const L: N = float(1).sub(T).mul(phase).mul(sunAt).mul(vec3(...HAZE_TINT).mul(HAZE_BRIGHTNESS));
    return { T, L };
  };

  // Sky: a level-or-higher ray that never ends (below the horizon shows the horizon), plus the sun's disc.
  const viewDir: N = normalize(normalWorldGeometry);
  const skyDir: N = normalize(vec3(viewDir.x, max(viewDir.y, 0), viewDir.z));
  const skyRay = along(cameraPosition.y, skyDir, float(SKY_RAY_M));
  const cosSun: N = dot(viewDir, uSunDir);
  const r = THREE.MathUtils.degToRad(SUN_RADIUS_DEG);
  const disc: N = smoothstep(Math.cos(r * 1.25), Math.cos(r * 0.8), cosSun);
  // Sunlight on a level surface and light from the sky, for lighting the clouds.
  const uWhite = uniform(new THREE.Vector3(veilC.r, veilC.g, veilC.b).multiplyScalar(CLOUD_GAIN / SKY_VEIL_GAIN));
  /** Sky seen along dir (with clouds, before the sun disc): returns colour and the cloud alpha. */
  const skyWithClouds = (dir: N, clear: N): { colour: N; alpha: N } => {
    if (!clouds) return { colour: clear, alpha: float(0) };
    const up: N = max(dir.y, 1e-3);
    const tHit: N = clouds.distance(cameraPosition.y, vec3(dir.x, up, dir.z));
    const xz: N = clouds.hitXZ(vec3(cameraPosition).xz, cameraPosition.y, vec3(dir.x, up, dir.z));
    const c = clouds.sample(xz);
    // How much cloud lies between this spot and the sun, a few hundred metres sunward.
    const sunStep = vec3(uSunDir.x, 0, uSunDir.z).normalize().mul(220);
    const toward = clouds.sampleCoarse(xz.add(vec3(sunStep).xz));
    const sunSide: N = toward.alpha.mul(toward.thick).mul(0.5).add(c.thick.mul(0.5));
    const L0: N = cloudRadiance(c.thick, sunSide, dot(dir, uSunDir), uWhite);
    const seen = along(cameraPosition.y, vec3(dir.x, up, dir.z), tHit);
    const colour: N = L0.mul(seen.T).add(seen.L);
    const fade: N = float(1).sub(smoothstep(CLOUD_FADE_M[0], CLOUD_FADE_M[1], tHit));
    const alpha: N = c.alpha.mul(fade).mul(smoothstep(0.0, 0.03, dir.y));
    return { colour: mix(clear, colour, alpha), alpha };
  };
  const skyCl = skyWithClouds(skyDir, veiled(skyRay.L, skyDir.y));
  const background: N = skyCl.colour.add(
    skyRay.T.mul(disc).mul(SUN_DISC * (1 - 0.6 * veilShare)).mul(uDay).mul(float(1).sub(skyCl.alpha)),
  );

  // Haze on the scene, per colour channel: far colour times the transmittance (air lets red through best),
  // plus the light scattered in on the way (blue from the air).
  const ray: N = positionWorld.sub(cameraPosition);
  const len: N = max(ray.length(), 1e-3);
  const hazeRay = along(cameraPosition.y, ray.div(len), len);
  // Worked out per vertex (it changes slowly over a surface): per pixel it cost about 4 ms in the forest,
  // where many leaf layers overlap.
  const hazeT: N = varying(hazeRay.T, "vHazeT");
  const hazeL: N = varying(hazeRay.L, "vHazeL");
  const fogNode: N = vec4(output.rgb.mul(hazeT).add(hazeL), output.a);

  const skyColour = (dir: N): N => {
    const d: N = normalize(vec3(dir.x, max(dir.y, 0.02), dir.z));
    return skyWithClouds(d, veiled(along(cameraPosition.y, d, float(SKY_RAY_M)).L, d.y)).colour;
  };
  return { sun, skyAmbient, groundAmbient, background, fog: fogNode, skyColour };
}

/** Sun transmittance from space to the plateau (Kasten-Young air mass, the same for air and dust). */
function sunTransmittance(elev: number, airY0: RGB, dustY0: RGB): RGB {
  const e = Math.max(THREE.MathUtils.radToDeg(elev), 0);
  const m = 1 / (Math.sin(THREE.MathUtils.degToRad(e)) + 0.50572 * Math.pow(e + 6.07995, -1.6364));
  const airCol = AIR_SCALE_M * Math.exp(-PLATEAU_Y / AIR_SCALE_M);
  const dustCol = DUST_SCALE_HEIGHT_M * Math.exp(-PLATEAU_Y / DUST_SCALE_HEIGHT_M);
  return [0, 1, 2].map((i) => Math.exp(-(airY0[i] * airCol + dustY0[i] * dustCol) * m)) as RGB;
}

/** The sky's radiance in one direction on the CPU: the same sums as `along` in the shader. */
function skyRadianceCPU(dir: THREE.Vector3, sunDir: THREE.Vector3, tSun: RGB, airY0: RGB, dustY0: RGB): RGB {
  const y0 = PLATEAU_Y, len = SKY_RAY_M;
  const column = (H: number) => {
    const dh = dir.y * len, e0 = Math.exp(-y0 / H), e1 = Math.exp(-(y0 + dh) / H);
    return Math.abs(dh) > 1 ? (len * H * (e0 - e1)) / dh : len * e0;
  };
  const ca = column(AIR_SCALE_M), cd = column(DUST_SCALE_HEIGHT_M);
  const c = dir.dot(sunDir), g = DUST_ANISOTROPY;
  const pAir = 0.75 * (1 + c * c);
  const pDust = 1 + DUST_PEAK * ((1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5) - 1);
  const k = THREE.MathUtils.lerp(1, 0.5, THREE.MathUtils.clamp(dir.y, 0, 1));
  return [0, 1, 2].map((i) => {
    const ta = airY0[i] * ca, td = dustY0[i] * cd, tau = ta + td;
    const phase = (ta * (pAir + MULTI) + td * (pDust + MULTI)) / Math.max(tau, 1e-6);
    // No HAZE_TINT here: the ambient light stays as matched to the satellite.
    return (1 - Math.exp(-tau)) * phase * Math.pow(tSun[i], k) * SUN_ABOVE_DUST * HAZE_BRIGHTNESS;
  }) as RGB;
}
