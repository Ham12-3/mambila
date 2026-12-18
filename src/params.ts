// URL options (see CLAUDE.md, "App conventions"):
//   ?view=<name>       put the camera at a viewpoint from viewpoints.json; no controls, no animation
//   ?time=<0-24>       hour of day
//   ?season=dry|wet    season
//   ?stats=1|0         show or hide the FPS counter (default: shown, hidden in ?view captures)
//   ?renderer=webgl2   force the WebGL2 fallback, for testing
//   ?haze=0            turn the haze off, for checking colours against the satellite image
//   ?trees=0           hide trees and understory, for checking the forest edge against the satellite image
//   ?sound=0           no sound (sound is always off in ?view captures)
//   ?dynres=0          keep full resolution (dynamic resolution is on in the free camera, off in ?view)
//   ?clouds=<0-1>      share of the sky covered by cloud (default by season, config.ts); 0 = none

export type Season = "dry" | "wet";

export interface SceneParams {
  view: string | null;
  time: number;
  season: Season;
  stats: boolean;
  forceWebGL: boolean;
  haze: boolean;
  trees: boolean;
  sound: boolean;
  dynres: boolean;
  /** Cloud cover 0..1, or null for the season's default. */
  clouds: number | null;
}

/** Version 1 is dry season, mid-morning (realism brief). */
const DEFAULT_TIME = 9.5;

export function readParams(search: string = location.search): SceneParams {
  const q = new URLSearchParams(search);
  const view = q.get("view");

  let time = DEFAULT_TIME;
  if (q.has("time")) {
    const t = Number(q.get("time"));
    if (Number.isFinite(t) && t >= 0 && t <= 24) time = t;
    else console.warn(`?time=${q.get("time")} is not an hour from 0 to 24; using ${DEFAULT_TIME}`);
  }

  let season: Season = "dry";
  const s = q.get("season");
  if (s === "wet" || s === "dry") season = s;
  else if (s !== null) console.warn(`?season=${s} is not dry or wet; using dry`);

  const stats = q.has("stats") ? q.get("stats") !== "0" : view === null;
  const forceWebGL = q.get("renderer") === "webgl2";

  const haze = q.get("haze") !== "0";
  const trees = q.get("trees") !== "0";
  const sound = q.get("sound") !== "0" && view === null;

  const dynres = q.get("dynres") !== "0";

  let clouds: number | null = null;
  if (q.has("clouds")) {
    const c = Number(q.get("clouds"));
    if (Number.isFinite(c) && c >= 0 && c <= 1) clouds = c;
    else console.warn(`?clouds=${q.get("clouds")} is not a share from 0 to 1; using the season's default`);
  }

  return { view, time, season, stats, forceWebGL, haze, trees, sound, dynres, clouds };
}
