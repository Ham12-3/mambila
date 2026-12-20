// Mambilla 3D: real terrain of Ngel Nyaki with satellite colour, close-up ground materials, dry-season grass, forest,
// sun, sky, haze and shadows.
// Phases and rules: CLAUDE.md and prompts/.
import * as THREE from "three/webgpu";
import Stats from "stats-gl";
import { clamp, dot, float, mix, pass, renderOutput, vec3, vec4 } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { FlyWalkControls } from "./controls";
import { createForest } from "./forest";
import { createGrass } from "./grass";
import { loadGroundMaterials } from "./groundMaterials";
import { createHeightField } from "./heightField";
import { readParams } from "./params";
import { createRenderer } from "./renderer";
import { setupSky, sunPosition } from "./sky";
import { createSkyBirds } from "./skyBirds";
import { createSoundscape } from "./sound";
import { createStreamMeshes, traceStreams } from "./streams";
import { createWaterfall } from "./waterfall";
import { createSunHorizon } from "./sunHorizon";
import { loadTerrainData } from "./terrainData";
import { loadTerrainInfo } from "./terrainInfo";
import { createLoading } from "./loading";
import { createMinimap } from "./minimap";
import { createRenderScale } from "./renderScale";
import { createTerrainMesh } from "./terrainMesh";
import { createFarTerrain } from "./farTerrain";
import { computeTerrainFeatures } from "./terrainFeatures";
import { createBoulders } from "./rocks";
import { createPathMeshes, tracePaths } from "./paths";
import { createMist, mistAmount } from "./mist";
import { createRoadMeshes, gradeRoads, loadRoads } from "./roads";
import { createVillages, placeVillages } from "./villages";
import { createCattle, placeHerds } from "./cattle";
import { createNearLife } from "./nearLife";
import {
  ADAPT_MAX, AO_DEPTH_M, ROOTS_LODS_M, ROOTS_MAX_M, ROOTS_SHADOW_M, LIANA_LODS_M, LIANA_MAX_M, LIANA_SHADOW_M, LIANA_LEAF_OWN_COLOUR, CLIMBER_LEAF_OWN_COLOUR, BLOOM_STRENGTH, UNDERGROWTH, UNDERGROWTH_LODS_M, SHRUB_LODS_M, BRACKEN_LODS_M, GRASSLAND_LEAF_OWN_COLOUR, BRACKEN_MAX_M, BRACKEN_SHADOW_M, UNDERGROWTH_OWN_COLOUR, UNDERSTORY_M, GRADE_BLACK, GRADE_CONTRAST, GRADE_PIVOT, GRADE_SATURATION, CLOUD_COVER_DRY, CLOUD_COVER_WET, BLOOM_THRESHOLD, EXPOSURE, CARAPA_LEAF_OWN_COLOUR, CARAPA_LODS_M, CELTIS_LEAF_OWN_COLOUR, CELTIS_LODS_M, CROTON_LEAF_OWN_COLOUR, CROTON_LODS_M, EUCALYPTUS_LODS_M, DOMBEYA_LEAF_OWN_COLOUR, DOMBEYA_LODS_M, ENTANDROPHRAGMA_LEAF_OWN_COLOUR, ENTANDROPHRAGMA_LODS_M, POLYSCIAS_LEAF_OWN_COLOUR, POLYSCIAS_LODS_M, POUTERIA_LEAF_OWN_COLOUR, POUTERIA_LODS_M,
} from "./config";
import { loadSpecies } from "./treeAssets";
import { placeholderKinds, understoryKinds } from "./treeKinds";
import { cameraForView, findView, isWalkingView } from "./viewpoints";
import { wind } from "./wind";

/** Where the free camera starts when there is no ?view. */
const FREE_START_VIEW = "drone-over-forest-edge";

async function main(): Promise<void> {
  const params = readParams();
  const loading = createLoading({
    "height data": 30, "satellite image": 5, "ground textures": 30, ...(params.trees ? { trees: 25 } : {}), shaders: 10,
  });
  // Every download starts at once (phase 9): the tree species alongside the heights and ground textures.
  const species = params.trees ? loadAllSpecies().then((k) => { loading.done("trees"); return k; }) : null;
  // Undergrowth plants (realism plan I1); the phase 4 placeholders stand in only if they fail to load.
  const undergrowth = params.trees ? loadUndergrowth() : null;
  const info = await loadTerrainInfo();
  const [terrain, renderer, satellite] = await Promise.all([
    loadTerrainData(info).then((t) => { loading.done("height data"); return t; }),
    createRenderer(params.forceWebGL),
    // The wet season has its own image (cloud-free median of June-October scenes), the dry season the 16 Dec one.
    new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}data/${params.season === "wet" ? "satellite_wet" : "satellite"}/satellite_rgb.jpg`)
      .then((t) => { loading.done("satellite image"); return t; }),
  ]);

  const renderScale = createRenderScale(renderer, params.view === null && params.dynres);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);

  satellite.colorSpace = THREE.SRGBColorSpace;
  satellite.flipY = false; // image row 0 is north, which is z = 0
  satellite.anisotropy = 16;

  const scene = new THREE.Scene();
  // Streams first: they lower the ground along each stream, and everything below reads the ground.
  const streams = traceStreams(terrain);
  // Roads next (realism plan K1): they grade the ground too, so they also come before anything reads it.
  const roadFile = await loadRoads();
  const roads = roadFile ? gradeRoads(terrain, roadFile) : null;
  if (roads) console.info(`[roads] ${roads.dirt.lines.length + roads.paved.lines.length} runs, ${roads.lengthKm.toFixed(1)} km in the area`);
  console.info(`[streams] ${streams.runs.length} runs, ${streams.lengthKm.toFixed(0)} km of water, traced in ${streams.ms.toFixed(0)} ms; water under the ground at ${(streams.hidden * 100).toFixed(1)}% of points`);
  // Rock, gullies and red soil from the heights (after the streams have carved the ground).
  const features = computeTerrainFeatures(terrain, streams.acc);
  {
    const share = (c: number) => { let t = 0; for (let i = c; i < features.bytes.length; i += 3) t += features.bytes[i]; return (100 * t) / 255 / (features.bytes.length / 3); };
    console.info(`[features] rock ${share(0).toFixed(2)}%, gullies ${share(1).toFixed(2)}%, red soil ${share(2).toFixed(2)}% of the area`);
  }
  // Footpaths (before the grass, which thins along them).
  const paths = tracePaths(terrain);
  console.info(`[paths] ${paths.lines.length} paths, ${paths.lengthKm.toFixed(0)} km, traced in ${paths.ms.toFixed(0)} ms`);
  // Houses (realism plan K2): placed now, as their yards are bare ground the grass keeps off.
  const buildings = placeVillages(terrain);
  const ground = await loadGroundMaterials(terrain, features);
  loading.done("ground textures");
  const heights = createHeightField(terrain);
  const terrainMesh = createTerrainMesh(terrain, heights, satellite, ground, params.trees);
  // WebGL2 allows 16 textures per shader and the ground needs 17 with tree shadows: the fallback drops tree
  // shadows on the ground (hill shadows and canopy shade stay).
  if (window.__RENDERER__ !== "webgpu") terrainMesh.mesh.receiveShadow = false;
  scene.add(terrainMesh.mesh);
  // The horizon past the data edge (realism plan C1); not in the map view, which must match the satellite image.
  const farTerrain = await createFarTerrain(terrain, satellite).catch((e) => { console.warn("[far terrain]", e); return null; });
  const boulders = createBoulders(terrain, features);
  scene.add(boulders.mesh);
  const pathMeshes = createPathMeshes(paths, terrain);
  scene.add(pathMeshes.group);
  const roadMeshes = roads ? createRoadMeshes(roads, terrain) : null;
  if (roadMeshes) scene.add(roadMeshes.group);
  const villages = await createVillages(buildings).catch((e) => { console.warn("[villages]", e); return null; });
  if (villages) scene.add(villages.group);
  // White Fulani herds on the open grass (realism plan L1); not in the map view.
  const cattle = params.view && findView(params.view).projection === "orthographic" ? null
    : await createCattle(terrain, placeHerds(terrain)).catch((e) => { console.warn("[cattle]", e); return null; });
  if (cattle) scene.add(cattle.group);
  // Birds in the trees and butterflies near the camera (realism plan L2-L3); not in the map view.
  const nearLife = params.view && findView(params.view).projection === "orthographic" ? null : createNearLife(terrain, params.time);
  if (nearLife) scene.add(nearLife.group);
  // Morning mist in the valleys (realism plan O2); not in the map view.
  const mist = params.view && findView(params.view).projection === "orthographic" ? null
    : createMist(terrain, heights, mistAmount(params.time, params.season === "wet"));
  if (mist) scene.add(mist);
  if (farTerrain) scene.add(farTerrain.group);
  const forest = species ? createForest(terrain, heights, satellite, await species, await undergrowth!) : null;
  if (forest) scene.add(forest.group);

  const grass = createGrass(terrain, heights, ground, satellite);
  scene.add(...grass.meshes);
  const haze = params.haze && (params.view ? findView(params.view).haze !== false : true);
  const horizon = createSunHorizon(terrain, sunPosition(params.time, params.season).direction);
  const cloudCover = params.clouds ?? (params.season === "wet" ? CLOUD_COVER_WET : CLOUD_COVER_DRY);
  const sky = setupSky(scene, params.time, params.season, info.min_height_m, horizon, haze, cloudCover);
  const streamMeshes = createStreamMeshes(streams, terrain, heights, sky);
  scene.add(streamMeshes.group);
  // The Ngel Nyaki waterfall, at the steepest real stream drop by the reserve (waterfall.ts).
  const waterfall = createWaterfall(streams, terrain, heights);
  if (waterfall) scene.add(waterfall.group);
  else console.warn("[waterfall] the stream drop was not found");
  console.info(`[sun] ${sky.sun.elevation.toFixed(1)}° up, azimuth ${sky.sun.azimuth.toFixed(0)}° (${params.season} season, ${params.time} h); land shadows ${horizon.ms.toFixed(0)} ms`);

  const aspect = window.innerWidth / window.innerHeight;
  let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  let controls: FlyWalkControls | null = null;
  let minimap: ReturnType<typeof createMinimap> | null = null;

  if (params.view) {
    const v = findView(params.view);
    camera = cameraForView(v, terrain, aspect);
    if (farTerrain && camera instanceof THREE.OrthographicCamera) farTerrain.group.visible = false;
    if (camera instanceof THREE.OrthographicCamera) { boulders.mesh.visible = false; pathMeshes.group.visible = false; if (roadMeshes) roadMeshes.group.visible = false; } // the map view matches the satellite
    // The check from prompts/02: how high is the camera above the ground the GPU draws?
    const drawn = terrain.surfaceAt(v.x_m, v.z_m, camera.position);
    window.__VIEW_INFO__ = {
      walking: isWalkingView(v),
      heightAboveDrawnGround: +(camera.position.y - drawn).toFixed(2),
      canopyOffsetHere: +(terrain.rawAt(v.x_m, v.z_m) - terrain.groundAt(v.x_m, v.z_m)).toFixed(2),
    };
    // Fixed views: slide the clouds so the ground in view is in sun, so a capture's subject is never left in a
    // cloud shadow by chance (the cloud field itself is unchanged; the free camera drifts as before).
    const seen: THREE.Vector3[] = [];
    const ray = new THREE.Raycaster();
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 6; j++) {
        ray.setFromCamera(new THREE.Vector2(-0.9 + i * 0.225, -0.95 + j * 0.25), camera);
        const o = ray.ray.origin, d = ray.ray.direction;
        for (let t = 5; t < 4000; t *= 1.04) {
          const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
          if (y <= terrain.rawAt(x, z)) { seen.push(new THREE.Vector3(x, y, z)); break; }
        }
      }
    }
    window.__VIEW_INFO__.cloudShiftM = sky.clearCloudShadows(seen);
    console.info("[view]", v.name, window.__VIEW_INFO__);
  } else {
    const persp = cameraForView(findView(FREE_START_VIEW), terrain, aspect) as THREE.PerspectiveCamera;
    persp.fov = 60;
    persp.updateProjectionMatrix();
    camera = persp;
    const hud = addHelp();
    addCreditsButton();
    minimap = createMinimap(info, satellite.image as CanvasImageSource);
    controls = new FlyWalkControls(persp, renderer.domElement, terrain, (mode) => {
      hud.dataset.mode = mode;
      hud.textContent = helpText(mode);
    });
  }

  sky.attach(camera, renderer);
  // Far tree shadows (realism plan P3), not in the map view (it must match the satellite image).
  if (forest && haze && !(camera instanceof THREE.OrthographicCamera)) forest.setSun(sky.sun.direction, sky.sunVisibility);

  // Tone mapping (renderer.toneMapping) is applied at the end; a slight bloom on the sun and the sky round it.
  let pipeline: THREE.RenderPipeline | null = null;
  if (BLOOM_STRENGTH > 0) {
    pipeline = new THREE.RenderPipeline(renderer);
    const scenePass = pass(scene, camera);
    const colour = scenePass.getTextureNode("output");
    // No bloom in the map view (no haze): the satellite image has none, and the bright sky round the map
    // would glow onto its edges.
    const lit = haze ? colour.add(bloom(colour, BLOOM_STRENGTH, 0.4, BLOOM_THRESHOLD)) : colour;
    if (haze) {
      // Grade after tone mapping (config.ts): deeper blacks, a little contrast and colour, as in the photos.
      pipeline.outputColorTransform = false;
      const shown = renderOutput(lit);
      const c0 = shown.rgb.sub(GRADE_BLACK).div(1 - GRADE_BLACK);
      const luma = dot(c0, vec3(0.2126, 0.7152, 0.0722));
      const c1 = mix(vec3(luma), c0, GRADE_SATURATION);
      const c2 = c1.sub(GRADE_PIVOT).mul(GRADE_CONTRAST).add(GRADE_PIVOT);
      pipeline.outputNode = vec4(clamp(c2, float(0), float(1)), shown.a);
    } else {
      pipeline.outputNode = lit;
    }
  }

  // Compile the shaders behind the loading screen, so the first frames do not stall.
  await renderer.compileAsync(scene, camera);
  loading.done("shaders");

  let stats: Stats | null = null;
  if (params.stats) {
    stats = new Stats({ trackGPU: false });
    await stats.init(renderer);
    document.body.appendChild(stats.dom);
  }

  window.addEventListener("resize", () => {
    const a = window.innerWidth / window.innerHeight;
    if (camera instanceof THREE.PerspectiveCamera) camera.aspect = a;
    else { const h = camera.top; camera.left = -h * a; camera.right = h * a; }
    camera.updateProjectionMatrix();
    renderScale.resize();
    renderer.setSize(window.innerWidth, window.innerHeight);
    sky.resize();
  });

  // Eye adaptation: brighter exposure deep under the canopy (how far below the raw canopy surface the camera is).
  const adaptTarget = (): number => {
    const below = terrain.rawAt(camera.position.x, camera.position.z) - camera.position.y;
    return EXPOSURE * THREE.MathUtils.lerp(1, ADAPT_MAX, THREE.MathUtils.smoothstep(below, 0, AO_DEPTH_M));
  };
  renderer.toneMappingExposure = adaptTarget();

  const sound = params.sound ? createSoundscape(terrain, streams, params.time, waterfall?.foot ?? null) : null;
  const skyBirds = createSkyBirds(terrain);
  scene.add(skyBirds.mesh);
  const timer = new THREE.Timer();
  let frames = 0;
  renderer.setAnimationLoop((time) => {
    timer.update(time);
    renderScale.update(timer.getDelta());
    // Dev only: test scripts set window.__FREEZE__ to aim the camera themselves (the controls would turn it back).
    if (!(import.meta.env.DEV && (window as unknown as { __FREEZE__?: boolean }).__FREEZE__)) controls?.update(Math.min(timer.getDelta(), 0.1));
    if (import.meta.env.DEV) { window.__CAMERA__ = camera; window.__SCENE__ = scene; window.__GROUND__ = terrain.groundAt; (window as unknown as { __FEATURES__: unknown; __PATHS__: unknown }).__FEATURES__ = features; (window as unknown as { __PATHS__: unknown }).__PATHS__ = paths; (window as unknown as { __RENDERER_OBJ__: unknown; __STREAMS__: unknown }).__RENDERER_OBJ__ = renderer; (window as unknown as { __STREAMS__: unknown }).__STREAMS__ = streams; }
    terrainMesh.update(camera);
    boulders.update(camera);
    if (pathMeshes.group.visible) pathMeshes.update(camera);
    if (roadMeshes?.group.visible) roadMeshes.update(camera);
    villages?.update(camera);
    // Clock stopped in ?view captures; on the dev server test scripts may set window.__CATTLE_T__ to see any moment.
    const cattleT = import.meta.env.DEV ? (window as unknown as { __CATTLE_T__?: number }).__CATTLE_T__ : undefined;
    cattle?.update(camera, cattleT ?? (controls ? timer.getElapsed() : 0));
    nearLife?.update(camera, cattleT ?? (controls ? timer.getElapsed() : 0)); // the same test clock as the cattle
    // Under the canopy the horizon ring cannot be seen: not drawn (it cost about 70 000 triangles in forest-interior).
    if (!(camera instanceof THREE.OrthographicCamera)) {
      const c = camera.position, g = terrain.groundAt(c.x, c.z), canopy = terrain.rawAt(c.x, c.z) - g;
      const under = canopy > 10 && c.y < g + 0.7 * canopy;
      if (farTerrain) farTerrain.group.visible = !under;
      pathMeshes.group.visible = !under; // paths keep out of the forest: none to see from under the crowns
      if (mist) mist.visible = !under; // the valley mist is seen from above the crowns, not from under them
    }
    grass.update(camera);
    streamMeshes.update(camera);
    sound?.update(camera);
    skyBirds.update(camera, controls ? Math.min(timer.getDelta(), 0.1) : 0, controls ? timer.getElapsed() : 0);
    waterfall?.update(camera);
    sky.update(camera);
    if (minimap) minimap.update(camera as THREE.PerspectiveCamera);
    forest?.update(camera, sky.shadowFrusta());
    if (controls) wind.time.value = timer.getElapsed(); // frozen in ?view captures
    const k = controls ? Math.min(1, timer.getDelta() * 1.5) : 1; // adapts over a second or so when moving
    renderer.toneMappingExposure += (adaptTarget() - renderer.toneMappingExposure) * k;
    if (pipeline) pipeline.render();
    else renderer.render(scene, camera);
    stats?.update();
    // For budget checks (CLAUDE.md rule 6): read by scripts and the console.
    window.__PERF__ = {
      drawCalls: renderer.info.render.drawCalls,
      triangles: renderer.info.render.triangles - (forest?.shadowTriangles ?? 0),
      shadowTriangles: forest?.shadowTriangles ?? 0,
      treePickMs: forest?.pickMs ?? 0,
      renderScale: renderScale.scale,
      terrainNodes: terrainMesh.nodeCount,
      trees: forest ? [...forest.counts] : [0, 0, 0, 0, 0],
    };
    // Frame 1 is submitted by the time frame 2 starts.
    if (++frames === 1) loading.lift(params.view === null);
    if (frames === 2) window.__SCENE_READY__ = true;
  });
}

/** The undergrowth plants from Blender (config.ts: UNDERGROWTH), in the table's order. */
async function loadUndergrowth() {
  try {
    return await Promise.all(UNDERGROWTH.map((u) =>
      loadSpecies(u.file, u.role, [UNDERGROWTH_LODS_M[0], UNDERGROWTH_LODS_M[1], UNDERSTORY_M], UNDERGROWTH_OWN_COLOUR)));
  } catch (e) {
    console.warn("[undergrowth] falling back to the placeholders:", e);
    return understoryKinds();
  }
}

/** The tree kinds: placeholders, with real species from Blender swapped in as they were made (phase 5). */
async function loadAllSpecies() {
  const kinds = placeholderKinds();
  const [pouteria, ...more] = await Promise.all([
    // Pouteria altissima is the emergent.
    loadSpecies("pouteria-altissima", "emergent", POUTERIA_LODS_M, POUTERIA_LEAF_OWN_COLOUR),
    // Polyscias fulva: a fourth kind, taking some canopy places at edges and in gaps.
    loadSpecies("polyscias-fulva", "pioneer", POLYSCIAS_LODS_M, POLYSCIAS_LEAF_OWN_COLOUR),
    // Carapa grandiflora: a fifth kind, taking a share of the canopy places (a dominant canopy tree).
    loadSpecies("carapa-grandiflora", "carapa", CARAPA_LODS_M, CARAPA_LEAF_OWN_COLOUR),
    // Entandrophragma angolense: a sixth kind, a few big trees standing above the canopy inside the forest.
    loadSpecies("entandrophragma-angolense", "entandrophragma", ENTANDROPHRAGMA_LODS_M, ENTANDROPHRAGMA_LEAF_OWN_COLOUR),
    // Dombeya ledermannii: a seventh kind, a share of the small trees, mostly at forest edges.
    loadSpecies("dombeya-ledermannii", "dombeya", DOMBEYA_LODS_M, DOMBEYA_LEAF_OWN_COLOUR),
    // Celtis gomphophylla: an eighth kind, a share of the canopy places.
    loadSpecies("celtis-gomphophylla", "celtis", CELTIS_LODS_M, CELTIS_LEAF_OWN_COLOUR),
    // Croton macrostachyus: a ninth kind, a share of the canopy places at the forest edge.
    loadSpecies("croton-macrostachyus", "croton", CROTON_LODS_M, CROTON_LEAF_OWN_COLOUR),
    // Grassland plants (approved 2026-12-18): shrubs on the grass and at the forest margin, bracken patches.
    loadSpecies("protea-madiensis", "protea", SHRUB_LODS_M, GRASSLAND_LEAF_OWN_COLOUR),
    loadSpecies("maesa-lanceolata", "maesa", SHRUB_LODS_M, GRASSLAND_LEAF_OWN_COLOUR),
    loadSpecies("nuxia-congesta", "nuxia", SHRUB_LODS_M, GRASSLAND_LEAF_OWN_COLOUR),
    loadSpecies("harungana-madagascariensis", "harungana", SHRUB_LODS_M, GRASSLAND_LEAF_OWN_COLOUR),
    loadSpecies("pteridium-aquilinum", "bracken", BRACKEN_LODS_M, GRASSLAND_LEAF_OWN_COLOUR)
      .then((k) => ({ ...k, maxDistanceM: BRACKEN_MAX_M, shadowM: BRACKEN_SHADOW_M })),
    // Climbers (approved 2026-12-19): lianas hanging from big trees inside the forest, drapes over the forest edge.
    ...(["gouania-longispicata:gouania", "landolphia-buchananii:landolphia"].map((s) => {
      const [file, role] = s.split(":");
      return loadSpecies(file, role, LIANA_LODS_M, LIANA_LEAF_OWN_COLOUR)
        .then((k) => ({ ...k, maxDistanceM: LIANA_MAX_M, shadowM: LIANA_SHADOW_M }));
    })),
    loadSpecies("clematis-hirsuta", "clematis", SHRUB_LODS_M, CLIMBER_LEAF_OWN_COLOUR),
    loadSpecies("jasminum-dichotomum", "jasminum", SHRUB_LODS_M, CLIMBER_LEAF_OWN_COLOUR),
    // Eucalyptus windbreaks along farm plot edges (realism plan K4, approved 2026-12-19).
    loadSpecies("eucalyptus", "eucalyptus", EUCALYPTUS_LODS_M, GRASSLAND_LEAF_OWN_COLOUR),
    // Surface roots at the foot of big trees (realism plan I3); their fallen-leaf cards keep their own colour.
    loadSpecies("surface-roots", "roots", ROOTS_LODS_M, 1)
      .then((k) => ({ ...k, maxDistanceM: ROOTS_MAX_M, shadowM: ROOTS_SHADOW_M, conform: true })),
  ]);
  kinds[kinds.findIndex((k) => k.name === "emergent")] = pouteria;
  kinds.push(...more);
  return kinds;
}

const helpText = (mode: string) =>
  `${mode === "walk" ? "WALK" : "FLY"} · click to look · hold mouse: left forward, right back · WASD / arrows move · ${mode === "walk" ? "" : "Q/E down/up · wheel speed · "}Shift fast · F ${mode === "walk" ? "fly" : "walk"} · M sound · N map · C credits`;

/** The Credits button and the C key; the screen itself is loaded when first opened. */
function addCreditsButton(): void {
  const open = (show?: boolean) => void import("./credits").then((m) => m.toggleCredits(show));
  const btn = document.createElement("button");
  btn.id = "credits-button";
  btn.textContent = "Credits";
  btn.addEventListener("click", () => open());
  document.body.appendChild(btn);
  window.addEventListener("keydown", (ev) => {
    if (ev.code === "KeyC" && !ev.repeat) open();
    else if (ev.code === "Escape") open(false);
  });
}

function addHelp(): HTMLElement {
  const el = document.createElement("div");
  el.id = "help";
  el.textContent = helpText("fly");
  document.body.appendChild(el);
  return el;
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(err);
  window.__SCENE_ERROR__ = message;
  document.getElementById("loading")?.remove();
  const box = document.getElementById("error");
  if (box) {
    box.textContent = `The scene could not start:\n${message}`;
    box.style.display = "grid";
  }
});
