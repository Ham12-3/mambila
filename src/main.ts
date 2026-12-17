// Phase 1: a grey plane the size of the real area, a sky colour and an FPS counter.
// Terrain, materials and light come in later phases (see prompts/).
import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import Stats from "stats-gl";
import { readParams, type Season } from "./params";
import { createRenderer } from "./renderer";
import { loadTerrainInfo } from "./terrainInfo";
import { findView, placeCamera } from "./viewpoints";

/** Placeholder sky colours until phase 2 adds a real sky. */
const SKY: Record<Season, number> = { dry: 0xc7d0d6, wet: 0xa9b3b9 };

/** Free-camera start when there is no ?view: this spot, with orbit controls. */
const FREE_START_VIEW = "drone-over-forest-edge";

async function main(): Promise<void> {
  const params = readParams();
  const [terrain, renderer] = await Promise.all([loadTerrainInfo(), createRenderer(params.forceWebGL)]);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY[params.season]);

  // Grey plane covering the real area: x = metres east, z = metres south, y = 0 at the lowest point.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(terrain.width_m, terrain.height_m),
    new THREE.MeshStandardNodeMaterial({ color: 0x8c8c8c, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(terrain.width_m / 2, 0, terrain.height_m / 2);
  scene.add(ground);

  scene.add(new THREE.HemisphereLight(0xdde6ee, 0x6b5a48, 1.2));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2);
  sun.position.set(1, 2, 0.5);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 60000);

  let controls: OrbitControls | null = null;
  if (params.view) {
    placeCamera(camera, findView(params.view), terrain.min_height_m);
  } else {
    placeCamera(camera, findView(FREE_START_VIEW), terrain.min_height_m);
    controls = new OrbitControls(camera, renderer.domElement);
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    controls.target.copy(camera.position).addScaledVector(ahead, 1000);
    controls.update();
  }

  let stats: Stats | null = null;
  if (params.stats) {
    stats = new Stats({ trackGPU: false });
    await stats.init(renderer);
    document.body.appendChild(stats.dom);
  }

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let frames = 0;
  renderer.setAnimationLoop(() => {
    controls?.update();
    renderer.render(scene, camera);
    stats?.update();
    // Frame 1 is submitted by the time frame 2 starts.
    if (++frames === 2) window.__SCENE_READY__ = true;
  });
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
