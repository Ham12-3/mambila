// Mambilla 3D: real terrain of Ngel Nyaki with satellite colour, close-up ground materials, dry-season grass, forest, basic sun, sky and haze.
// Phases and rules: CLAUDE.md and prompts/.
import * as THREE from "three/webgpu";
import Stats from "stats-gl";
import { FlyWalkControls } from "./controls";
import { createForest } from "./forest";
import { createGrass } from "./grass";
import { loadGroundMaterials } from "./groundMaterials";
import { createHeightField } from "./heightField";
import { readParams } from "./params";
import { createRenderer } from "./renderer";
import { setupSky } from "./sky";
import { loadTerrainData } from "./terrainData";
import { loadTerrainInfo } from "./terrainInfo";
import { createTerrainMesh } from "./terrainMesh";
import { placeholderKinds, understoryKinds } from "./treeKinds";
import { cameraForView, findView, isWalkingView } from "./viewpoints";
import { wind } from "./wind";

/** Where the free camera starts when there is no ?view. */
const FREE_START_VIEW = "drone-over-forest-edge";

async function main(): Promise<void> {
  const params = readParams();
  const info = await loadTerrainInfo();
  const [terrain, renderer, satellite] = await Promise.all([
    loadTerrainData(info),
    createRenderer(params.forceWebGL),
    new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}data/satellite/satellite_rgb.jpg`),
  ]);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.body.appendChild(renderer.domElement);

  satellite.colorSpace = THREE.SRGBColorSpace;
  satellite.flipY = false; // image row 0 is north, which is z = 0
  satellite.anisotropy = 16;

  const scene = new THREE.Scene();
  const ground = await loadGroundMaterials(terrain);
  const heights = createHeightField(terrain);
  const terrainMesh = createTerrainMesh(terrain, heights, satellite, ground, params.trees);
  scene.add(terrainMesh.mesh);
  const forest = params.trees ? createForest(terrain, heights, satellite, placeholderKinds(), understoryKinds()) : null;
  if (forest) scene.add(forest.group);
  const grass = createGrass(terrain, heights, ground, satellite);
  scene.add(...grass.meshes);
  const haze = params.haze && (params.view ? findView(params.view).haze !== false : true);
  const sky = setupSky(scene, params.time, params.season, haze);
  console.info(`[sun] ${sky.sun.elevation.toFixed(1)}° up, azimuth ${sky.sun.azimuth.toFixed(0)}° (${params.season} season, ${params.time} h)`);

  const aspect = window.innerWidth / window.innerHeight;
  let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  let controls: FlyWalkControls | null = null;

  if (params.view) {
    const v = findView(params.view);
    camera = cameraForView(v, terrain, aspect);
    // The check from prompts/02: how high is the camera above the ground the GPU draws?
    const drawn = terrain.surfaceAt(v.x_m, v.z_m, camera.position);
    window.__VIEW_INFO__ = {
      walking: isWalkingView(v),
      heightAboveDrawnGround: +(camera.position.y - drawn).toFixed(2),
      canopyOffsetHere: +(terrain.rawAt(v.x_m, v.z_m) - terrain.groundAt(v.x_m, v.z_m)).toFixed(2),
    };
    console.info("[view]", v.name, window.__VIEW_INFO__);
  } else {
    const persp = cameraForView(findView(FREE_START_VIEW), terrain, aspect) as THREE.PerspectiveCamera;
    persp.fov = 60;
    persp.updateProjectionMatrix();
    camera = persp;
    const hud = addHelp();
    controls = new FlyWalkControls(persp, renderer.domElement, terrain, (mode) => {
      hud.dataset.mode = mode;
      hud.textContent = helpText(mode);
    });
  }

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
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const timer = new THREE.Timer();
  let frames = 0;
  renderer.setAnimationLoop((time) => {
    timer.update(time);
    controls?.update(Math.min(timer.getDelta(), 0.1));
    if (import.meta.env.DEV) window.__CAMERA__ = camera;
    terrainMesh.update(camera);
    grass.update(camera);
    forest?.update(camera);
    if (controls) wind.time.value = timer.getElapsed(); // frozen in ?view captures
    sky.update(camera.position);
    renderer.render(scene, camera);
    stats?.update();
    // For budget checks (CLAUDE.md rule 6): read by scripts and the console.
    window.__PERF__ = {
      drawCalls: renderer.info.render.drawCalls,
      triangles: renderer.info.render.triangles,
      terrainNodes: terrainMesh.nodeCount,
      trees: forest ? [...forest.counts] : [0, 0, 0],
    };
    // Frame 1 is submitted by the time frame 2 starts.
    if (++frames === 2) window.__SCENE_READY__ = true;
  });
}

const helpText = (mode: string) =>
  `${mode === "walk" ? "WALK" : "FLY"} · click to look · WASD move · ${mode === "walk" ? "" : "Q/E down/up · wheel speed · "}Shift fast · F ${mode === "walk" ? "fly" : "walk"}`;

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
  const box = document.getElementById("error");
  if (box) {
    box.textContent = `The scene could not start:\n${message}`;
    box.style.display = "grid";
  }
});
