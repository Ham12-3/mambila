import type { RendererKind } from "./renderer";

declare global {
  interface Window {
    /** Set once the scene has loaded and drawn a frame. The capture script waits for it. */
    __SCENE_READY__?: boolean;
    /** Set if the scene failed to start, so the capture script can stop waiting. */
    __SCENE_ERROR__?: string;
    /** Which renderer is really in use. */
    __RENDERER__?: RendererKind;
    /** GPU adapter or WebGL renderer string behind __RENDERER__. */
    __RENDERER_DETAIL__?: string;
    /** Last frame's draw calls, triangles and terrain nodes (CLAUDE.md rule 6). */
    /** Last frame: draw calls (all passes), visible triangles, triangles drawn into shadow maps, terrain nodes, trees. */
    __PERF__?: { drawCalls: number; triangles: number; shadowTriangles: number; treePickMs: number; renderScale: number; terrainNodes: number; trees: number[] };
    /** With ?view: facts about the camera spot, printed by the capture script. */
    /** Dev server only: the camera, so test scripts can move it (e.g. to check the near-band seam). */
    __CAMERA__?: unknown;
    /** Dev server only: the scene, so test scripts can find objects (e.g. where the Pouteria trees are). */
    __SCENE__?: unknown;
    /** Dev server only: height of the lowered (near-band) ground at x, z, for placing a test camera. */
    __GROUND__?: (x: number, z: number) => number;
    __VIEW_INFO__?: { walking: boolean; heightAboveDrawnGround: number; canopyOffsetHere: number; cloudShiftM?: number };
  }
}

export {};
