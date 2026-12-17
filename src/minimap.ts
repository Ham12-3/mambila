// Corner map (phase 9): the whole mapped area from the real Sentinel-2 image (data/satellite/satellite_rgb.jpg),
// north up, with where you are, which way you look (a wedge as wide as the view), a 1 km scale bar and an N.
// Free camera only; N hides or shows it. Redrawn about 15 times a second, on a 2D canvas (no GPU cost).
import * as THREE from "three/webgpu";
import type { TerrainInfo } from "./terrainInfo";

const WIDTH_CSS = 220, REDRAW_MS = 66;

export interface Minimap {
  update(camera: THREE.PerspectiveCamera): void;
}

export function createMinimap(info: TerrainInfo, image: CanvasImageSource): Minimap {
  const dpr = Math.min(window.devicePixelRatio, 2);
  const w = WIDTH_CSS, h = Math.round((WIDTH_CSS * info.height_m) / info.width_m);
  const canvas = document.createElement("canvas");
  canvas.id = "minimap";
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.title = "Map (N hides it)";
  document.body.appendChild(canvas);
  window.addEventListener("keydown", (ev) => {
    if (ev.code === "KeyN" && !ev.repeat) canvas.hidden = !canvas.hidden;
  });

  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const sx = w / info.width_m, sz = h / info.height_m;
  const kmPx = 1000 * sx;
  const dir = new THREE.Vector3();
  let last = -Infinity;

  return {
    update(camera) {
      const now = performance.now();
      if (canvas.hidden || now - last < REDRAW_MS) return;
      last = now;
      ctx.drawImage(image, 0, 0, w, h);
      ctx.fillStyle = "rgba(0, 0, 0, 0.08)";
      ctx.fillRect(0, 0, w, h);

      // Where you are and which way you look. Map x = east, map y = south (z), as in the scene.
      const x = THREE.MathUtils.clamp(camera.position.x * sx, 0, w);
      const y = THREE.MathUtils.clamp(camera.position.z * sz, 0, h);
      camera.getWorldDirection(dir);
      const heading = Math.atan2(dir.z, dir.x);
      const halfFov = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
      const reach = 34;
      const cone = ctx.createRadialGradient(x, y, 0, x, y, reach);
      cone.addColorStop(0, "rgba(255, 246, 200, 0.75)");
      cone.addColorStop(1, "rgba(255, 246, 200, 0)");
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, reach, heading - halfFov, heading + halfFov);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fillStyle = "#ffef9a";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#202018";
      ctx.stroke();

      // 1 km scale bar and north.
      ctx.font = "600 11px system-ui, sans-serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.moveTo(8, h - 9); ctx.lineTo(8 + kmPx, h - 9);
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
      ctx.strokeText("1 km", 12 + kmPx, h - 5);
      ctx.fillText("1 km", 12 + kmPx, h - 5);
      ctx.strokeText("N", w - 15, 15);
      ctx.fillText("N", w - 15, 15);
    },
  };
}
