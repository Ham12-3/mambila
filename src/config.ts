// Settings shared between systems. Change them here, not in the code that uses them.

/** How far the height data is lowered on forest pixels near the camera (metres). See data/README.md. */
export const CANOPY_OFFSET_M = 20;
/** Box-blur radius (pixels, 10 m each) applied twice to the forest mask, so the offset has soft edges. */
export const CANOPY_EDGE_BLUR_PX = 2;

/**
 * Near band: closer than FOREST_NEAR_M the ground is lowered under the forest (so real trees can
 * stand on it); further than FOREST_NEAR_M + FOREST_BLEND_M the raw surface model is the forest.
 * Distances are 3D from the camera. Phase 4 fades trees in over the same band.
 */
export const FOREST_NEAR_M = 1500;
export const FOREST_BLEND_M = 500;

/** Terrain LOD: a node splits while the camera is closer than LOD_SPLIT_FACTOR x its size. */
export const LOD_SPLIT_FACTOR = 3;
/** Quads along each side of every terrain node. Leaf nodes are 640 m, so 10 m per quad. */
export const NODE_GRID = 64;

/** Eye height in walk mode and for walking viewpoints. */
export const EYE_HEIGHT_M = 1.7;

/** Basic haze (phase 6 replaces it). Thinner with height, like dust in the dry-season air. */
export const HAZE_DENSITY = 1.2e-4; // per metre, at y = 0 (the lowest point of the area)
export const HAZE_SCALE_HEIGHT_M = 1200;
