// Wind shared by everything that sways (grass and trees). One setting: WIND_STRENGTH.
import { sin, uniform, vec2 } from "three/tsl";
import { WIND_FROM_DEG, WIND_STRENGTH } from "./config";

// Wind blows FROM WIND_FROM_DEG (compass, clockwise from north). World: x = east, z = south.
const toward = ((WIND_FROM_DEG + 180) * Math.PI) / 180;
const dirX = Math.sin(toward), dirZ = -Math.cos(toward);
/** The direction the wind blows toward (x, z), on the CPU. */
export const WIND_TOWARD: [number, number] = [dirX, dirZ];

/** The same gust as wind.gust(), on the CPU (for sound). Change both together. */
export function gustAt(x: number, z: number, t: number): number {
  const along = x * dirX + z * dirZ, across = x * dirZ - z * dirX;
  const a = Math.sin(t * 0.11 * 6.28 - along * (6.28 / 55) + Math.sin(across * 0.013) * 2);
  const b = Math.sin(t * 0.27 * 6.28 - along * (6.28 / 23) + across * 0.031);
  return a * 0.3 + b * 0.15 + 0.62;
}

export const wind = {
  /** 0 = still, 1 = strong breeze. */
  strength: uniform(WIND_STRENGTH),
  /** Unit vector (x, z) the wind blows toward. */
  direction: vec2(dirX, dirZ),
  /** Seconds; frozen at 0 in ?view captures. */
  time: uniform(0),
  /**
   * Gust strength at xz, about 0.25..1: slow waves rolling downwind at about 6 m/s, so a gust crosses the
   * grass and then the trees beyond it. Wavelengths and speed are GUESSES. gustAt() is the CPU copy.
   */
  gust(xz: any): any {
    const along = xz.dot(this.direction);
    const across = xz.dot(vec2(this.direction.y, this.direction.x.negate()));
    const a = sin(this.time.mul(0.11 * 6.28).sub(along.mul(6.28 / 55)).add(sin(across.mul(0.013)).mul(2)));
    const b = sin(this.time.mul(0.27 * 6.28).sub(along.mul(6.28 / 23)).add(across.mul(0.031)));
    return a.mul(0.3).add(b.mul(0.15)).add(0.62);
  },
};
