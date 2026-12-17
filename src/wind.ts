// Wind shared by everything that sways (grass now, trees in phase 7). One setting: WIND_STRENGTH.
import { uniform, vec2 } from "three/tsl";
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
};
