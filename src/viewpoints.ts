// Camera spots from viewpoints.json. Conventions are in that file's "convention" field.
import * as THREE from "three/webgpu";
import data from "../viewpoints.json";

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
}

export const viewpoints: Viewpoint[] = data.views;

export function findView(name: string): Viewpoint {
  const v = viewpoints.find((p) => p.name === name);
  if (!v) {
    throw new Error(`Unknown view "${name}". Known views: ${viewpoints.map((p) => p.name).join(", ")}`);
  }
  return v;
}

/** Walking views stand on the ground the app builds, not on ground_altitude_m (phase 2). */
export function isWalkingView(v: Viewpoint): boolean {
  return v.height_above_ground_m < 10;
}

/**
 * Put the camera at a viewpoint. yaw 0 = north (-z), 90 = east (+x); pitch negative = down.
 * fov_deg is the vertical field of view.
 * groundY: world height of the built ground under the camera; defaults to the raw ground_altitude_m.
 */
export function placeCamera(
  camera: THREE.PerspectiveCamera,
  v: Viewpoint,
  minHeight: number,
  groundY: number = v.ground_altitude_m - minHeight,
): void {
  camera.position.set(v.x_m, groundY + v.height_above_ground_m, v.z_m);
  camera.rotation.set(
    THREE.MathUtils.degToRad(v.pitch_deg),
    -THREE.MathUtils.degToRad(v.yaw_deg),
    0,
    "YXZ",
  );
  camera.fov = v.fov_deg;
  camera.updateProjectionMatrix();
}
