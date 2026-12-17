// Wind shared by everything that sways (grass and trees). One setting: WIND_STRENGTH.
import { sin, uniform, vec2 } from "three/tsl";
import { WIND_FROM_DEG, WIND_STRENGTH } from "./config";

// Wind blows FROM WIND_FROM_DEG (compass, clockwise from north). World: x = east, z = south.
const toward = ((WIND_FROM_DEG + 180) * Math.PI) / 180;

export const wind = {
  /** 0 = still, 1 = strong breeze. */
  strength: uniform(WIND_STRENGTH),
  /** Unit vector (x, z) the wind blows toward. */
  direction: vec2(Math.sin(toward), -Math.cos(toward)),
  /** Seconds; frozen at 0 in ?view captures. */
  time: uniform(0),
  /**
   * Gust strength at xz, about 0.25..1: slow waves rolling downwind at about 6 m/s, so a gust crosses the
   * grass and then the trees beyond it. Wavelengths and speed are GUESSES.
   */
  gust(xz: any): any {
    const along = xz.dot(this.direction);
    const across = xz.dot(vec2(this.direction.y, this.direction.x.negate()));
    const a = sin(this.time.mul(0.11 * 6.28).sub(along.mul(6.28 / 55)).add(sin(across.mul(0.013)).mul(2)));
    const b = sin(this.time.mul(0.27 * 6.28).sub(along.mul(6.28 / 23)).add(across.mul(0.031)));
    return a.mul(0.3).add(b.mul(0.15)).add(0.62);
  },
};
