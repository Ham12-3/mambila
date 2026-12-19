// Sound (phase 7): what you hear changes with where you are.
//
// - Wind in the grass in the open, leaves rustling under the trees: generated noise, filtered, its loudness
//   following the same rolling gusts as the grass and trees (wind.ts gustAt).
// - Stream water near streams: a recorded stream (public/assets/audio/ambience/, CC0) and small generated bubble
//   chirps, placed at the nearest stream point.
// - Insects: a generated day buzz inside the forest; at night three recorded African crickets (CC0 / CC BY,
//   ASSET_LICENSES.md), each looping out of step with the others, the forest one under the trees, the field
//   crickets in the open. Frogs are left out: mostly silent in the December dry season.
// - Under the canopy (realism plan N2): a short echo and duller highs, as sound is in a forest.
// - Footsteps in walk mode (N3): generated, dry grass crunch, leaf-litter crackle, or a wet squelch by streams.
// - Leaves (N4): rustle near trees rising with each gust as it reaches them, with a quick flutter in it.
// - Birds: real calls (public/assets/audio/birds/birds.json, open licences, ASSET_LICENSES.md) of species
//   recorded at Ngel Nyaki, chosen by habitat: forest birds under the trees, grassland birds in the open,
//   edge birds where the two meet. More at dawn and dusk, almost none at night. Played from random spots
//   15-70 m away.
//
// Browsers only start audio after a click or key press, so it starts with the first one. M mutes.
// Off in ?view captures and with ?sound=0. All levels, rates and times of day are GUESSES (no field recordings).
import * as THREE from "three/webgpu";
import { WIND_STRENGTH } from "./config";
import type { StreamNet } from "./streams";
import type { TerrainData } from "./terrainData";
import { gustAt, wind } from "./wind";

const FOREST_CLASS = 10;

interface BirdClip { species: string; common: string; habitat: "forest" | "edge" | "open"; file: string }

export interface Soundscape {
  update(camera: THREE.Camera): void;
}

export function createSoundscape(data: TerrainData, streams: StreamNet, hour: number, fall: THREE.Vector3 | null = null): Soundscape {
  let ctx: AudioContext | null = null;
  let parts: Parts | null = null;
  let muted = false;
  const start = () => {
    if (ctx) { void ctx.resume(); return; }
    ctx = new AudioContext();
    parts = buildParts(ctx);
    void loadBirds(ctx, parts);
    void loadAmbience(ctx, parts);
    // Dev only: test scripts can record what the app plays (the compressor's output).
    if (import.meta.env.DEV) (window as unknown as { __SOUND_OUT__: unknown }).__SOUND_OUT__ = { ctx, out: parts.out };
  };
  window.addEventListener("pointerdown", start);
  window.addEventListener("keydown", (ev) => {
    if (ev.code === "KeyM" && ctx && parts) {
      muted = !muted;
      parts.master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.1);
    } else start();
  });

  // Stream points in 50 m buckets, for the nearest-stream lookup.
  const BUCKET = 50;
  const buckets = new Map<number, number[]>();
  for (const r of streams.runs) {
    for (let k = 0; k < r.x.length; k += 2) {
      const key = Math.floor(r.x[k] / BUCKET) * 100000 + Math.floor(r.z[k] / BUCKET);
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = []));
      b.push(r.x[k], r.z[k]);
    }
  }
  const nearestStream = (x: number, z: number): { d: number; x: number; z: number } => {
    let best = { d: Infinity, x: 0, z: 0 };
    const bx = Math.floor(x / BUCKET), bz = Math.floor(z / BUCKET);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const b = buckets.get((bx + i) * 100000 + bz + j);
      if (!b) continue;
      for (let k = 0; k < b.length; k += 2) {
        const d = Math.hypot(b[k] - x, b[k + 1] - z);
        if (d < best.d) best = { d, x: b[k], z: b[k + 1] };
      }
    }
    return best;
  };

  // Share of forest cells within about 40 m.
  const { width_px: W, height_px: H, metres_per_pixel: mpp } = data.info;
  const forestShare = (x: number, z: number): number => {
    let f = 0, n = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const cx = Math.floor((x + i * 18) / mpp), cz = Math.floor((z + j * 18) / mpp);
      n++;
      if (cx >= 0 && cz >= 0 && cx < W && cz < H && data.classes[cz * W + cx] === FOREST_CLASS) f++;
    }
    return f / n;
  };

  // Activity by hour: a dawn chorus, a quieter middle of the day, an evening burst, near silence at night.
  const birdActivity = smoothHours([[0, 0.02], [5, 0.05], [6, 1], [8, 0.9], [11, 0.45], [15, 0.4], [17.5, 0.8], [18.7, 0.5], [19.5, 0.03], [24, 0.02]]);
  const nightness = smoothHours([[0, 1], [5.2, 1], [6.4, 0], [18.4, 0], [19.4, 1], [24, 1]]);

  let lastSample = 0, forest = 0, open = 1, waterNear = 0, high = 0, nextBird = 0, lastSpecies = "", trees = 0;
  // Footsteps: distance walked since the last step, and where the camera was.
  let stepDist = 0, lastX = NaN, lastZ = NaN, lastT = 0, stepSide = 1;
  const stream = { x: 0, z: 0 };
  const fwd = new THREE.Vector3(), up = new THREE.Vector3();

  return {
    update(camera) {
      if (!ctx || !parts || ctx.state !== "running") return;
      const now = ctx.currentTime, p = camera.position;
      // Listener follows the camera.
      camera.getWorldDirection(fwd);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      const L = ctx.listener;
      if (L.positionX) {
        L.positionX.setTargetAtTime(p.x, now, 0.05); L.positionY.setTargetAtTime(p.y, now, 0.05); L.positionZ.setTargetAtTime(p.z, now, 0.05);
        L.forwardX.setTargetAtTime(fwd.x, now, 0.05); L.forwardY.setTargetAtTime(fwd.y, now, 0.05); L.forwardZ.setTargetAtTime(fwd.z, now, 0.05);
        L.upX.setTargetAtTime(up.x, now, 0.05); L.upY.setTargetAtTime(up.y, now, 0.05); L.upZ.setTargetAtTime(up.z, now, 0.05);
      }

      // Where are we? Sampled four times a second, eased.
      if (now - lastSample > 0.25) {
        lastSample = now;
        const above = p.y - data.groundAt(p.x, p.z);
        high = smooth01(15, 150, above); // ground sounds fade as you climb
        forest = forestShare(p.x, p.z);
        open = 1 - forest;
        // Trees within about 60 m, for the leaves: a forest edge rustles even from the grass beside it.
        trees = Math.max(forest, 0.7 * forestShare(p.x + 30, p.z), 0.7 * forestShare(p.x - 30, p.z), 0.7 * forestShare(p.x, p.z + 30), 0.7 * forestShare(p.x, p.z - 30));
        const s = nearestStream(p.x, p.z);
        waterNear = s.d < Infinity ? 1 - smooth01(5, 45, Math.hypot(s.d, Math.max(0, above - 2))) : 0;
        stream.x = s.x; stream.z = s.z;
      }
      const ground = 1 - high;
      const w = wind.strength.value / WIND_STRENGTH; // 1 at the default breeze
      const g = gustAt(p.x, p.z, wind.time.value);
      const T = 0.4;
      parts.grassWind.gain.setTargetAtTime(0.11 * w * (0.35 + g) * (0.25 + 0.75 * open) * (0.5 + 0.5 * ground), now, T);
      // Leaves: little in a lull, rising steeply as a gust reaches the trees; the flutter quickens with it.
      const gust = smooth01(0.15, 0.95, g);
      parts.leafWind.gain.setTargetAtTime(0.13 * w * gust * Math.sqrt(gust) * trees * ground, now, 0.25);
      parts.leafFlutter.frequency.setTargetAtTime(6 + 10 * gust, now, 0.3);
      // Under the canopy: an echo, and the highs dulled (more so deeper in).
      parts.echo.gain.setTargetAtTime(0.45 * forest * ground, now, 0.6);
      parts.tone.frequency.setTargetAtTime(18000 - 9500 * forest * ground, now, 0.6);
      parts.lowWind.gain.setTargetAtTime(0.12 * w * (0.3 + g) * (0.4 + 0.6 * high), now, T);
      // Generated water fades to a trickle under the recording once that has loaded.
      parts.water.gain.setTargetAtTime((parts.recWater ? 0.05 : 0.16) * waterNear * ground, now, T);
      if (parts.recWater) parts.recWater.gain.setTargetAtTime(0.5 * waterNear * ground, now, T);
      // The waterfall: a deep roar heard through the forest, loud at the pool (GUESSES: no recording of it).
      if (fall) {
        const d = Math.hypot(p.x - fall.x, (p.y - fall.y) * 0.5, p.z - fall.z);
        parts.fall.gain.setTargetAtTime(0.5 * (1 - smooth01(10, 350, d)) ** 2, now, T);
        parts.fallPan.positionX.value = fall.x; parts.fallPan.positionY.value = fall.y + 4; parts.fallPan.positionZ.value = fall.z;
      }
      parts.waterPan.positionX.setTargetAtTime(stream.x, now, 0.2);
      parts.waterPan.positionY.setTargetAtTime(data.groundAt(stream.x, stream.z), now, 0.2);
      parts.waterPan.positionZ.setTargetAtTime(stream.z, now, 0.2);
      const night = nightness(hour);
      parts.cicadas.gain.setTargetAtTime(0.035 * (1 - night) * forest * ground, now, T);
      parts.crickets.gain.setTargetAtTime((parts.recCrickets.length ? 0 : 0.03) * night * ground, now, T);
      for (const c of parts.recCrickets) {
        c.gain.gain.setTargetAtTime(0.32 * night * ground * (c.forest ? 0.3 + 0.7 * forest : 0.3 + 0.7 * open), now, 1.5);
      }

      // Footsteps when walking: a step every 0.7 m or so (shorter, quicker steps when running).
      const dt = now - lastT;
      lastT = now;
      if (Number.isFinite(lastX) && dt > 0 && dt < 0.5) {
        const moved = Math.hypot(p.x - lastX, p.z - lastZ), speed = moved / dt;
        const onFoot = p.y - data.groundAt(p.x, p.z) < 2.5;
        if (onFoot && speed > 0.3 && speed < 12) {
          stepDist += moved;
          const stride = speed > 3 ? 1.1 : 0.72;
          if (stepDist > stride) {
            stepDist = 0;
            stepSide = -stepSide;
            const surface = waterNear > 0.75 ? "wet" : forest > 0.5 ? "litter" : "grass";
            footstep(ctx, parts.steps, surface, stepSide, Math.min(1.3, 0.75 + speed * 0.08));
          }
        } else stepDist = 0.5;
      }
      lastX = p.x; lastZ = p.z;

      // Water bubbles: little rising chirps near streams.
      if (waterNear > 0.05 && Math.random() < waterNear * 0.25) bubble(ctx, parts.water, now);

      // Birds.
      if (parts.birds.length && now > nextBird) {
        const act = birdActivity(hour) * ground;
        const perMinute = 2 + 14 * act;
        nextBird = now + (60 / perMinute) * (0.4 + Math.random() * 1.2);
        if (act > 0.03 && parts.playing < 3) {
          const edge = 4 * forest * open;
          const weight = (c: BirdClip) => (c.habitat === "forest" ? forest : c.habitat === "open" ? open : 0.3 + edge) * (c.species === lastSpecies ? 0.2 : 1);
          const clip = pick(parts.birds, (b) => weight(b.clip));
          if (clip) {
            lastSpecies = clip.clip.species;
            playBird(ctx, parts, clip, p, data.groundAt(p.x, p.z), clip.clip.habitat === "forest");
          }
        }
      }
    },
  };
}

interface LoadedBird { clip: BirdClip; buffer: AudioBuffer }
interface Parts {
  master: GainNode; grassWind: GainNode; leafWind: GainNode; leafFlutter: OscillatorNode; lowWind: GainNode; water: GainNode; waterPan: PannerNode;
  fall: GainNode; fallPan: PannerNode; cicadas: GainNode; crickets: GainNode; birdBus: GainNode; birds: LoadedBird[]; playing: number;
  /** Forest space: the echo's level and the lowpass that dulls the highs. */
  echo: GainNode; tone: BiquadFilterNode; steps: GainNode; out: AudioNode;
  /** Recordings, once loaded (null / empty before). */
  recWater: GainNode | null; recCrickets: { gain: GainNode; forest: boolean }[];
}

function buildParts(ctx: AudioContext): Parts {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 3;
  comp.connect(ctx.destination);
  // Everything goes through master, then a lowpass (duller under the canopy), then straight out and through a short
  // forest echo: a synthetic impulse of decaying, darkening noise (GUESS: about 1 s, no recording of the forest).
  const master = ctx.createGain();
  const tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 18000; tone.Q.value = 0.5;
  master.connect(tone);
  tone.connect(comp);
  const conv = ctx.createConvolver();
  conv.buffer = forestImpulse(ctx, 1.1);
  const echo = ctx.createGain(); echo.gain.value = 0;
  tone.connect(conv); conv.connect(echo); echo.connect(comp);

  const noise = noiseBuffer(ctx, 6);
  const loop = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.loopStart = Math.random() * 3; s.start(0, Math.random() * 5); return s; };
  const chain = (src: AudioNode, ...nodes: AudioNode[]): GainNode => {
    let n: AudioNode = src;
    for (const x of nodes) { n.connect(x); n = x; }
    const g = ctx.createGain(); g.gain.value = 0; n.connect(g); g.connect(master); return g;
  };
  const bp = (f: number, q: number) => { const b = ctx.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; return b; };
  const lp = (f: number) => { const b = ctx.createBiquadFilter(); b.type = "lowpass"; b.frequency.value = f; return b; };
  const hp = (f: number) => { const b = ctx.createBiquadFilter(); b.type = "highpass"; b.frequency.value = f; return b; };

  // Wind: a soft hiss through dry grass, a brighter rustle of leaves, a low rumble that is louder up high.
  const grassBand = bp(1400, 0.5);
  const grassWind = chain(loop(), grassBand, lp(5000));
  // Leaves: a bright rustle with a quick flutter in its loudness (6-16 Hz), quicker in a strong gust.
  const flutterGate = ctx.createGain(); flutterGate.gain.value = 0.6;
  const leafFlutter = ctx.createOscillator(); leafFlutter.type = "triangle"; leafFlutter.frequency.value = 8;
  const flutterAmt = ctx.createGain(); flutterAmt.gain.value = 0.4;
  leafFlutter.connect(flutterAmt); flutterAmt.connect(flutterGate.gain); leafFlutter.start();
  const leafWind = chain(loop(), hp(2500), bp(4200, 0.7), flutterGate);
  const lowWind = chain(loop(), lp(260));
  // Slow random wobble in the grass hiss's colour, so it does not sound like a fan.
  wobble(ctx, grassBand.frequency, 350);

  // Water: two noise bands, gently modulated, from the nearest stream point.
  const waterPan = ctx.createPanner();
  waterPan.panningModel = "equalpower"; waterPan.distanceModel = "inverse"; waterPan.refDistance = 6; waterPan.rolloffFactor = 0.6;
  const water = ctx.createGain(); water.gain.value = 0;
  const wA = bp(900, 0.6), wB = bp(2600, 1.4);
  loop().connect(wA); loop().connect(wB);
  const wMix = ctx.createGain(); wA.connect(wMix); wB.connect(wMix);
  wobble(ctx, wB.frequency, 500);
  wMix.connect(water); water.connect(waterPan); waterPan.connect(master);

  // The waterfall: broadband rushing noise, heavy below 1 kHz, from the foot of the fall.
  const fallPan = ctx.createPanner();
  fallPan.panningModel = "equalpower"; fallPan.distanceModel = "inverse"; fallPan.refDistance = 15; fallPan.rolloffFactor = 0.4;
  const fall = ctx.createGain(); fall.gain.value = 0;
  const fA = lp(900), fB = bp(2200, 0.8);
  loop().connect(fA); loop().connect(fB);
  const fMix = ctx.createGain(); fA.connect(fMix); fB.connect(fMix);
  wobble(ctx, fB.frequency, 400);
  fMix.connect(fall); fall.connect(fallPan); fallPan.connect(master);

  // Day insects in the forest: a high buzz, pulsed.
  const cicadaGate = ctx.createGain(); cicadaGate.gain.value = 0.5;
  const cicadaLfo = ctx.createOscillator(); cicadaLfo.frequency.value = 47; const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.5;
  cicadaLfo.connect(lfoAmt); lfoAmt.connect(cicadaGate.gain); cicadaLfo.start();
  const cicadaSrc = loop(); const cb = bp(6800, 9); cicadaSrc.connect(cb); cb.connect(cicadaGate);
  const cicadas = ctx.createGain(); cicadas.gain.value = 0; cicadaGate.connect(cicadas); cicadas.connect(master);

  // Night crickets: a 4.6 kHz tone in short trills, a few out of step with each other.
  const crickets = ctx.createGain(); crickets.gain.value = 0; crickets.connect(master);
  for (const [f, rate, trill] of [[4600, 2.1, 31], [4350, 1.7, 27], [4800, 2.6, 35]]) {
    const tone = ctx.createOscillator(); tone.frequency.value = f;
    const g1 = ctx.createGain(); g1.gain.value = 0;
    const trillOsc = ctx.createOscillator(); trillOsc.type = "square"; trillOsc.frequency.value = trill;
    const g2 = ctx.createGain(); g2.gain.value = 0;
    const chirpOsc = ctx.createOscillator(); chirpOsc.type = "square"; chirpOsc.frequency.value = rate;
    const half = ctx.createGain(); half.gain.value = 0.5; chirpOsc.connect(half); half.connect(g2.gain);
    trillOsc.connect(g1.gain); tone.connect(g1); g1.connect(g2); g2.connect(crickets);
    tone.start(); trillOsc.start(); chirpOsc.start();
  }

  const birdBus = ctx.createGain(); birdBus.gain.value = 1.8; birdBus.connect(master);
  const steps = ctx.createGain(); steps.gain.value = 1; steps.connect(master);
  return {
    master, grassWind, leafWind, leafFlutter, lowWind, water, waterPan, fall, fallPan, cicadas, crickets, birdBus, birds: [], playing: 0,
    echo, tone, steps, out: comp, recWater: null, recCrickets: [],
  };
}

async function loadBirds(ctx: AudioContext, parts: Parts): Promise<void> {
  const base = import.meta.env.BASE_URL;
  const list: BirdClip[] = await (await fetch(`${base}assets/audio/birds/birds.json`)).json();
  await Promise.all(list.map(async (clip) => {
    try {
      const buffer = await ctx.decodeAudioData(await (await fetch(`${base}${clip.file}`)).arrayBuffer());
      parts.birds.push({ clip, buffer });
    } catch (e) { console.warn(`[sound] could not load ${clip.file}`, e); }
  }));
  console.info(`[sound] ${parts.birds.length} bird calls loaded`);
}

/** The recorded loops (public/assets/audio/ambience/, ASSET_LICENSES.md): stream water at the stream panner, and three
 *  crickets, each looping at its own rate from its own start, panned apart and drifting, so the chorus never repeats. */
async function loadAmbience(ctx: AudioContext, parts: Parts): Promise<void> {
  const base = `${import.meta.env.BASE_URL}assets/audio/ambience/`;
  const load = async (f: string) => ctx.decodeAudioData(await (await fetch(base + f)).arrayBuffer());
  const play = (buf: AudioBuffer, rate: number) => {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    s.start(0, Math.random() * buf.duration);
    return s;
  };
  try {
    const water = await load("stream-water.mp3");
    const g = ctx.createGain(); g.gain.value = 0;
    play(water, 1).connect(g); g.connect(parts.waterPan);
    parts.recWater = g;
  } catch (e) { console.warn("[sound] stream recording not loaded", e); }
  for (const [file, forest, pan] of [["crickets-ankasa.mp3", true, -0.4], ["crickets-brachytrupes.mp3", false, 0.5], ["crickets-gryllus.mp3", false, -0.1]] as const) {
    try {
      const buf = await load(file);
      const g = ctx.createGain(); g.gain.value = 0;
      const sp = ctx.createStereoPanner(); sp.pan.value = pan;
      wobble(ctx, sp.pan, 0.5);
      play(buf, 0.97 + Math.random() * 0.06).connect(g); g.connect(sp); sp.connect(parts.master);
      parts.recCrickets.push({ gain: g, forest });
    } catch (e) { console.warn(`[sound] ${file} not loaded`, e); }
  }
  console.info(`[sound] recordings: stream ${parts.recWater ? "yes" : "no"}, ${parts.recCrickets.length} crickets`);
}

/** One step: generated noise shaped for the ground underfoot. GUESSES by ear (no recordings). */
function footstep(ctx: AudioContext, out: AudioNode, surface: "grass" | "litter" | "wet", side: number, level: number): void {
  const now = ctx.currentTime;
  const pan = ctx.createStereoPanner(); pan.pan.value = 0.12 * side; pan.connect(out);
  const burst = (t: number, dur: number, f: number, q: number, gain: number, type: BiquadFilterType = "bandpass") => {
    const n = Math.ceil(ctx.sampleRate * (dur + 0.02));
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f1 = ctx.createBiquadFilter(); f1.type = type; f1.frequency.value = f; f1.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now + t);
    g.gain.linearRampToValueAtTime(gain * level, now + t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0005, now + t + dur);
    s.connect(f1); f1.connect(g); g.connect(pan);
    s.start(now + t); s.stop(now + t + dur + 0.02);
    s.onended = () => { s.disconnect(); g.disconnect(); };
    return f1;
  };
  if (surface === "grass") {
    // Dry stems crushing: a soft thud and a run of small crunches.
    burst(0, 0.06, 180, 0.7, 0.08, "lowpass");
    for (let k = 0; k < 6; k++) burst(0.005 + Math.random() * 0.09, 0.02 + Math.random() * 0.03, 2500 + Math.random() * 3000, 1.2, 0.05 + Math.random() * 0.05);
  } else if (surface === "litter") {
    // Dead leaves: sharper, drier crackles and a deeper thud on soft ground.
    burst(0, 0.08, 150, 0.7, 0.1, "lowpass");
    for (let k = 0; k < 10; k++) burst(0.01 + Math.random() * 0.13, 0.008 + Math.random() * 0.02, 2000 + Math.random() * 5000, 2, 0.04 + Math.random() * 0.07);
  } else {
    // Wet bank: a dull squelch, its pitch falling.
    const f = burst(0, 0.17, 700, 3, 0.12);
    f.frequency.setValueAtTime(700, now);
    f.frequency.exponentialRampToValueAtTime(260, now + 0.15);
    burst(0, 0.05, 220, 0.7, 0.07, "lowpass");
  }
}

/** A forest's short echo: stereo noise decaying over `seconds`, losing its highs as it fades. */
function forestImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const a = 0.08 + 0.85 * t; // the filter closes as the echo fades
      lp += (Math.random() * 2 - 1 - lp) * (1 - a);
      d[i] = lp * Math.exp(-5 * t) * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1);
    }
  }
  return buf;
}

/** One call: a 3-8 s piece of a clip, from a random spot around the listener, high up for forest birds. */
function playBird(ctx: AudioContext, parts: Parts, b: LoadedBird, at: THREE.Vector3, groundY: number, inTrees: boolean): void {
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = b.buffer;
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const len = Math.min(b.buffer.duration, 3 + Math.random() * 5);
  const offset = Math.random() * Math.max(0, b.buffer.duration - len);
  const g = ctx.createGain();
  const level = 0.6 + Math.random() * 0.5;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(level, now + 0.08);
  g.gain.setValueAtTime(level, now + len - 0.4);
  g.gain.linearRampToValueAtTime(0, now + len);
  const pan = ctx.createPanner();
  pan.panningModel = "HRTF"; pan.distanceModel = "inverse"; pan.refDistance = 20; pan.rolloffFactor = 1;
  const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * 50;
  pan.positionX.value = at.x + Math.cos(a) * d;
  pan.positionZ.value = at.z + Math.sin(a) * d;
  // On the ground or in the trees below you: from high up, birds are far away and quiet.
  pan.positionY.value = groundY + (inTrees ? 4 + Math.random() * 14 : 0.5 + Math.random() * 2.5);
  // Far calls lose their highs a little.
  const air = ctx.createBiquadFilter(); air.type = "lowpass"; air.frequency.value = 16000 - d * 120;
  src.connect(air); air.connect(g); g.connect(pan); pan.connect(parts.birdBus);
  parts.playing++;
  src.onended = () => { parts.playing--; src.disconnect(); pan.disconnect(); };
  src.start(now, offset, len);
}

function bubble(ctx: AudioContext, out: AudioNode, now: number): void {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const f = 500 + Math.random() * 900, t = now + Math.random() * 0.05, dur = 0.02 + Math.random() * 0.05;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * (1.6 + Math.random()), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.06 + Math.random() * 0.08, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + dur + 0.02);
  o.onended = () => { o.disconnect(); g.disconnect(); };
}

/** Pink-ish noise (filtered white), a few seconds, for looping. */
function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
  }
  // Cross-fade the ends so the loop has no click.
  const f = Math.floor(ctx.sampleRate * 0.05);
  for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * t + d[n - f + i] * (1 - t); }
  return buf;
}

/** Slowly wanders an AudioParam by +-amount with two slow oscillators. */
function wobble(ctx: AudioContext, param: AudioParam | null, amount: number): void {
  if (!param || amount === 0) return;
  for (const f of [0.07, 0.19]) {
    const o = ctx.createOscillator(); o.frequency.value = f * (0.8 + Math.random() * 0.4);
    const g = ctx.createGain(); g.gain.value = amount * 0.5;
    o.connect(g); g.connect(param); o.start();
  }
}

function pick<T>(items: T[], weight: (t: T) => number): T | null {
  let total = 0;
  for (const it of items) total += Math.max(0, weight(it));
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (const it of items) { r -= Math.max(0, weight(it)); if (r <= 0) return it; }
  return items[items.length - 1];
}

function smooth01(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/** Piecewise-smooth curve over the 24 hours from [hour, value] points. */
function smoothHours(pts: [number, number][]): (h: number) => number {
  return (h: number) => {
    const x = ((h % 24) + 24) % 24;
    for (let i = 1; i < pts.length; i++) {
      const [h0, v0] = pts[i - 1], [h1, v1] = pts[i];
      if (x <= h1) return v0 + (v1 - v0) * smooth01(h0, h1, x);
    }
    return pts[pts.length - 1][1];
  };
}
