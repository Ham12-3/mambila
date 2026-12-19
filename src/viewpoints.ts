// Camera spots from viewpoints.json. Conventions are in that file's "convention" field.
import * as THREE from "three/webgpu";
import data from "../viewpoints.json";
import type { TerrainData } from "./terrainData";

export interface Viewpoint {
  name: string;
  note: string;
  x_m: number;
  z_m: number;
  ground_altitude_m: number;
  height_above_ground_m: number;
  yaw_deg: number;
  pitch_deg: number;
  fov_deg: number;
  reference_photo: string;
  /** "orthographic": a map-like view with no perspective, `ortho_height_m` tall. Default perspective. */
  projection?: "perspective" | "orthographic";
  ortho_height_m?: number;
  /** How the capture script fits the reference photo: "cover" (crop, default) or "contain" (whole). */
  reference_fit?: "cover" | "contain";
  /** false: no haze in this view (the satellite reference has its atmosphere removed). */
  haze?: boolean;
}

export const viewpoints: Viewpoint[] = data.views as Viewpoint[];

export function findView(name: string): Viewpoint {
  const v = viewpoints.find((p) => p.name === name);
  if (!v) {
    throw new Error(`Unknown view "${name}". Known views: ${viewpoints.map((p) => p.name).join(", ")}`);
  }
  return v;
}

/** Walking views stand on the ground the app builds, not on ground_altitude_m. */
export function isWalkingView(v: Viewpoint): boolean {
  return v.height_above_ground_m < 10;
}

/** World y of the ground under a viewpoint: the drawn (lowered) ground for walking views, raw otherwise. */
export function viewGroundY(v: Viewpoint, terrain: TerrainData): number {
  return isWalkingView(v) ? terrain.groundAt(v.x_m, v.z_m) : v.ground_altitude_m - terrain.info.min_height_m;
}

/**
 * Make the camera for a viewpoint. yaw 0 = north (-z), 90 = east (+x); pitch negative = down.
 * fov_deg is the vertical field of view.
 */
export function cameraForView(v: Viewpoint, terrain: TerrainData, aspect: number): THREE.PerspectiveCamera | THREE.OrthographicCamera {
  let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  if (v.projection === "orthographic") {
    const h = (v.ortho_height_m ?? terrain.info.height_m) / 2;
    camera = new THREE.OrthographicCamera(-h * aspect, h * aspect, h, -h, 1, 30000);
  } else {
    camera = new THREE.PerspectiveCamera(v.fov_deg, aspect, 0.5, 100000); // the horizon ring reaches about 80 km
  }
  placeCamera(camera, v, viewGroundY(v, terrain));
  return camera;
}

export function placeCamera(camera: THREE.Camera, v: Viewpoint, groundY: number): void {
  camera.position.set(v.x_m, groundY + v.height_above_ground_m, v.z_m);
  camera.rotation.set(
    THREE.MathUtils.degToRad(v.pitch_deg),
    -THREE.MathUtils.degToRad(v.yaw_deg),
    0,
    "YXZ",
  );
  camera.updateMatrixWorld();
}
