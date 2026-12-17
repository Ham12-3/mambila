// Render resolution (phase 9). The budget in CLAUDE.md rule 6 is set at 1440p, so:
// - the pixel ratio is capped so the canvas never draws more than about 2560 x 1440 pixels' worth
//   (a "looks like 1440p" Retina display would otherwise draw four times as many);
// - in the free camera, dynamic resolution: when frames stay slower than DYNRES_SLOW_FPS for a second,
//   the resolution drops a step (to at most DYNRES_MIN); when frames stay at the display's rate for a
//   few seconds, it tries a step back up. Off in ?view captures, so captures never change.
import type * as THREE from "three/webgpu";

const MAX_PIXELS = 2560 * 1440;
const DYNRES_SLOW_FPS = 52, DYNRES_MIN = 0.7, DOWN_STEP = 0.1, UP_STEP = 0.05, UP_AFTER_S = 4;

export interface RenderScale {
  /** Call on window resize. */
  resize(): void;
  /** Call once per frame with the frame time in seconds. */
  update(dt: number): void;
  /** Current share of the full resolution (1 = full). */
  readonly scale: number;
}

export function createRenderScale(renderer: THREE.WebGPURenderer, dynamic: boolean): RenderScale {
  let scale = 1, sum = 0, n = 0, goodFor = 0;
  const base = () => {
    const dpr = Math.min(window.devicePixelRatio, 2);
    return Math.min(dpr, Math.sqrt(MAX_PIXELS / Math.max(1, window.innerWidth * window.innerHeight)));
  };
  const apply = () => renderer.setPixelRatio(base() * scale);
  apply();
  return {
    get scale() { return scale; },
    resize: apply,
    update(dt) {
      if (!dynamic || dt <= 0 || dt > 0.5) return; // a long pause (tab hidden) says nothing about speed
      sum += dt; n++;
      if (sum < 1) return;
      const fps = n / sum;
      sum = 0; n = 0;
      if (fps < DYNRES_SLOW_FPS && scale > DYNRES_MIN) {
        scale = Math.max(DYNRES_MIN, scale - DOWN_STEP); goodFor = 0; apply();
      } else if (fps >= 58) {
        goodFor++;
        if (goodFor >= UP_AFTER_S && scale < 1) { scale = Math.min(1, scale + UP_STEP); goodFor = 0; apply(); }
      } else goodFor = 0;
    },
  };
}
