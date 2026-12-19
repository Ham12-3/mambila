// Free-fly and walk camera.
//   Click to look around (pointer lock), Esc to release. While looking, hold the left mouse button to move forward
//   and the right one to move back.
//   WASD or the arrow keys move · Q/E down/up (fly) · Shift faster · mouse wheel changes fly speed · F walk/fly
// Walk mode keeps the eye EYE_HEIGHT_M above the ground the app actually draws.
import * as THREE from "three/webgpu";
import { EYE_HEIGHT_M } from "./config";
import type { TerrainData } from "./terrainData";

const WALK_SPEED = 1.4; // m/s
const RUN_FACTOR = 5;
const MIN_FLY_CLEARANCE = 2; // m above the drawn ground

export class FlyWalkControls {
  mode: "fly" | "walk" = "fly";
  flySpeed = 120; // m/s
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  /** Mouse buttons held while looking: 1 forward (left), -1 back (right), 0 none. */
  private mouseMove = 0;
  private onModeChange: (mode: "fly" | "walk") => void;

  constructor(
    private camera: THREE.PerspectiveCamera,
    dom: HTMLElement,
    private terrain: TerrainData,
    onModeChange: (mode: "fly" | "walk") => void = () => {},
  ) {
    this.onModeChange = onModeChange;
    const e = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
    this.yaw = e.y;
    this.pitch = e.x;

    dom.addEventListener("click", () => { if (document.pointerLockElement !== dom) dom.requestPointerLock(); });
    // Mouse buttons move only once looking (the first click just starts looking).
    dom.addEventListener("mousedown", (ev) => {
      if (document.pointerLockElement !== dom) return;
      if (ev.button === 0) this.mouseMove = 1;
      else if (ev.button === 2) this.mouseMove = -1;
    });
    window.addEventListener("mouseup", () => { this.mouseMove = 0; });
    dom.addEventListener("contextmenu", (ev) => ev.preventDefault());
    document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement !== dom) this.mouseMove = 0; });
    document.addEventListener("mousemove", (ev) => {
      if (document.pointerLockElement !== dom) return;
      this.yaw -= ev.movementX * 0.0022;
      this.pitch = THREE.MathUtils.clamp(this.pitch - ev.movementY * 0.0022, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
    });
    window.addEventListener("keydown", (ev) => {
      if (ev.code.startsWith("Arrow")) ev.preventDefault(); // no page scrolling
      this.keys.add(ev.code);
      if (ev.code === "KeyF") this.toggleMode();
    });
    window.addEventListener("keyup", (ev) => this.keys.delete(ev.code));
    window.addEventListener("blur", () => { this.keys.clear(); this.mouseMove = 0; });
    dom.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      this.flySpeed = THREE.MathUtils.clamp(this.flySpeed * (ev.deltaY > 0 ? 0.85 : 1.18), 2, 3000);
    }, { passive: false });
  }

  toggleMode(): void {
    this.mode = this.mode === "fly" ? "walk" : "fly";
    this.onModeChange(this.mode);
  }

  update(dt: number): void {
    const k = this.keys;
    const fast = k.has("ShiftLeft") || k.has("ShiftRight");
    const forward = Math.max(-1, Math.min(1,
      (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) + this.mouseMove));
    const right = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const up = (k.has("KeyE") ? 1 : 0) - (k.has("KeyQ") ? 1 : 0);
    const cam = this.camera, info = this.terrain.info;

    if (this.mode === "walk") {
      // Move on the level, in the direction we face.
      const speed = WALK_SPEED * (fast ? RUN_FACTOR : 1) * dt;
      cam.position.x += (-Math.sin(this.yaw) * forward + Math.cos(this.yaw) * right) * speed;
      cam.position.z += (-Math.cos(this.yaw) * forward - Math.sin(this.yaw) * right) * speed;
    } else {
      const speed = this.flySpeed * (fast ? RUN_FACTOR : 1) * dt;
      const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, "YXZ"));
      const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      cam.position.addScaledVector(dir, forward * speed).addScaledVector(side, right * speed);
      cam.position.y += up * speed;
    }

    cam.position.x = THREE.MathUtils.clamp(cam.position.x, 0, info.width_m);
    cam.position.z = THREE.MathUtils.clamp(cam.position.z, 0, info.height_m);
    // At the camera the drawn ground is the lowered ground (near band), so this matches the screen.
    const groundY = this.terrain.groundAt(cam.position.x, cam.position.z);
    if (this.mode === "walk") cam.position.y = groundY + EYE_HEIGHT_M;
    else cam.position.y = Math.max(cam.position.y, groundY + MIN_FLY_CLEARANCE);

    cam.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }
}
