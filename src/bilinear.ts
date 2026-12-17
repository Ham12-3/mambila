// Bilinear reads of data-grid textures with textureLoad: no sampler. WebGPU allows only 16 samplers per shader
// stage on Apple GPUs, and the ground shader needs more textures than that (ground materials, satellite,
// shadow cascades), so the data grids (land cover, burn ratio, sun horizon) are read this way.
import { clamp, floor, ivec2, min, mix, textureLoad, vec2 } from "three/tsl";
import type * as THREE from "three/webgpu";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** Bilinear value at uv (0..1 over the texture, texel centres at (i + 0.5) / size), clamped at the edges. */
export function bilinear(tex: THREE.Texture, width: number, height: number, uv: N): N {
  const maxTexel = vec2(width - 1, height - 1);
  const p: N = uv.mul(vec2(width, height)).sub(0.5);
  const p0: N = clamp(floor(p), vec2(0, 0), maxTexel);
  const p1: N = min(p0.add(1), maxTexel);
  const f: N = clamp(p.sub(floor(p)), 0, 1);
  const at = (x: N, y: N): N => textureLoad(tex, ivec2(x, y));
  return mix(mix(at(p0.x, p0.y), at(p1.x, p0.y), f.x), mix(at(p0.x, p1.y), at(p1.x, p1.y), f.x), f.y);
}
