// Create the renderer and find out which one is really in use.
// WebGPURenderer falls back to WebGL2 by itself, and headless browsers can quietly
// end up on a software GPU. Captures from either would not look like the real app,
// so we report it in window.__RENDERER__ and the capture script checks it.
import * as THREE from "three/webgpu";

export type RendererKind = "webgpu" | "webgl2" | "software";

const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;

/** The ground shader samples about 20 textures (ground materials, satellite, shadow cascades); WebGPU's default
 *  limit is 16. Ask for more when the GPU has it (Apple GPUs: 48). */
const WANT_SAMPLED_TEXTURES = 32;

export async function createRenderer(forceWebGL: boolean): Promise<THREE.WebGPURenderer> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(o?: object): Promise<any> } }).gpu;
  const adapter = forceWebGL ? null : await gpu?.requestAdapter({ powerPreference: "high-performance" });
  const most = adapter?.limits?.maxSampledTexturesPerShaderStage ?? 16;
  const renderer = new THREE.WebGPURenderer({
    requiredLimits: { maxSampledTexturesPerShaderStage: Math.min(most, WANT_SAMPLED_TEXTURES) },
    antialias: true,
    // The area is 13 km wide and the aerial view is 6 km up: plain depth would flicker.
    logarithmicDepthBuffer: true,
    powerPreference: "high-performance",
    forceWebGL,
  });
  await renderer.init();

  const { kind, detail } = await describe(renderer);
  window.__RENDERER__ = kind;
  window.__RENDERER_DETAIL__ = detail;
  const log = kind === "webgpu" ? console.info : console.warn;
  log(`[renderer] ${kind}: ${detail}`);
  return renderer;
}

async function describe(renderer: THREE.WebGPURenderer): Promise<{ kind: RendererKind; detail: string }> {
  // Backend internals are not in the public types.
  const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean; gl?: WebGL2RenderingContext };

  if (backend.isWebGPUBackend) {
    // three.js does not keep its adapter, so ask for an equal one to read its info.
    const gpu = (navigator as unknown as { gpu?: { requestAdapter(o?: object): Promise<any> } }).gpu;
    const adapter = await gpu?.requestAdapter({ powerPreference: "high-performance", featureLevel: "compatibility" });
    const info = adapter?.info ?? {};
    const detail = [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(" ") || "unknown adapter";
    const software = info.isFallbackAdapter === true || adapter?.isFallbackAdapter === true || SOFTWARE.test(detail);
    return { kind: software ? "software" : "webgpu", detail };
  }

  const gl = backend.gl;
  if (!gl) return { kind: "software", detail: "no WebGPU and no WebGL2 context" };
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const detail = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return { kind: SOFTWARE.test(detail) ? "software" : "webgl2", detail };
}
