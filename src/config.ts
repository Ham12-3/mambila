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

/**
 * Close-up ground materials (phase 3). Closer than DETAIL_NEAR_M the ground shows full texture detail;
 * by DETAIL_FAR_M it is the plain satellite colour again. Distances are 3D from the camera.
 */
export const DETAIL_NEAR_M = 50;
export const DETAIL_FAR_M = 250;
/** Detail also fades where the view skims along the ground: cos(angle to the surface normal), 0 = edge-on. */
export const GRAZING_FADE_FROM = 0.02;
export const GRAZING_FADE_TO = 0.08;
/** How strongly the ground textures' normal maps bend the light (0 = flat). */
export const GROUND_NORMAL_STRENGTH = 1;
/** Land-cover edges are 10 m pixels; noise moves them by up to this much so they are not straight. */
export const LANDCOVER_EDGE_WARP_M = 6;
/**
 * Burnt grass from data/satellite/nbr.png (Normalised Burn Ratio). Unburnt dry grass is about 0.15;
 * grass starts to look burnt below BURN_NBR_START and is fully burnt at BURN_NBR_FULL.
 */
export const BURN_NBR_START = 0.02;
export const BURN_NBR_FULL = -0.1;

/**
 * Dry-season grass (phase 3b). Tussocks are drawn on a grid that follows the camera: full blades out to
 * GRASS_NEAR_M, simpler tussocks out to GRASS_MID_M, then the ground textures from phase 3.
 * Heights and density are guesses until there are reference photos (captures/latest/NOTES.md).
 */
export const GRASS_NEAR_M = 14;
export const GRASS_NEAR_SPACING_M = 0.45;
export const GRASS_MID_M = 60;
export const GRASS_MID_SPACING_M = 0.9;
/** Tussock height range (metres) on unburnt grass. Burnt grass regrows at a quarter of this. */
export const GRASS_HEIGHT_MIN_M = 0.3;
export const GRASS_HEIGHT_MAX_M = 0.7;

/** Wind for grass now and trees in phase 7. 0 = still, 1 = strong breeze. */
export const WIND_STRENGTH = 0.35;
/** Direction the wind comes from (compass degrees). Dry-season harmattan comes from the north-east. */
export const WIND_FROM_DEG = 45;

/**
 * Forest (phase 4). Trees are placed from the forest land cover inside the near band only
 * (FOREST_NEAR_M + FOREST_BLEND_M); beyond it the raw surface model is the forest. They shrink into the
 * rising canopy surface across the blend band, so there is no ring.
 */
/** Spacing of candidate tree spots (metres): about one canopy tree per 75 m2, crowns overlapping. */
export const TREE_SPACING_M = 8;
/** Level of detail by 3D distance: full trees, then simple trees, then camera-facing impostors. */
export const TREE_LOD_NEAR_M = 60;
export const TREE_LOD_MID_M = 500;
/** Placement is worked out lazily in square chunks of this size and kept. */
export const FOREST_CHUNK_M = 128;
/**
 * Stand-in for shadows until phase 6: things under the canopy (forest floor, trunks, understory) are
 * darkened by this factor, because nothing casts shadows yet and full sun under trees looks wrong.
 */
export const UNDER_CANOPY_SHADE = 0.35;
/** Understory (shrubs, ferns, fallen logs) inside the forest, only this close to the camera. */
export const UNDERSTORY_M = 70;
export const UNDERSTORY_SPACING_M = 3;
/** Pouteria altissima (the emergent): full model, LOD1, LOD2 out to these distances, then the impostor. */
export const POUTERIA_LODS_M: [number, number, number] = [60, 180, 500];
/** How much Pouteria leaves keep their own brighter green (0 = satellite colour exactly, 1 = their own). */
export const POUTERIA_LEAF_OWN_COLOUR = 0.15;
/** Polyscias fulva (pioneer at edges and gaps): full model, LOD1, LOD2 out to these distances, then the impostor. */
export const POLYSCIAS_LODS_M: [number, number, number] = [60, 180, 400];
/** How much Polyscias leaves keep their own colour; from above its crowns look paler and greyer (photo). */
export const POLYSCIAS_LEAF_OWN_COLOUR = 0.2;
/** Carapa grandiflora (dominant canopy tree): full model, LOD1, LOD2 out to these distances, then the impostor. */
export const CARAPA_LODS_M: [number, number, number] = [35, 90, 160];
/** How much Carapa leaves keep their own colour: little, so the canopy keeps the satellite colour. */
export const CARAPA_LEAF_OWN_COLOUR = 0.1;
/** Entandrophragma angolense (big canopy tree): full model, LOD1, LOD2 out to these distances, then the impostor. */
export const ENTANDROPHRAGMA_LODS_M: [number, number, number] = [40, 100, 200];
/** How much Entandrophragma leaves keep their own colour: little, so the canopy keeps the satellite colour. */
export const ENTANDROPHRAGMA_LEAF_OWN_COLOUR = 0.1;
/** Dombeya ledermannii (small tree of the forest edge): full model, LOD1, LOD2 out to these distances, then the impostor. */
export const DOMBEYA_LODS_M: [number, number, number] = [30, 70, 140];
/** How much Dombeya leaves keep their own (lighter, yellower) green rather than the satellite colour. */
export const DOMBEYA_LEAF_OWN_COLOUR = 0.2;
/** Celtis gomphophylla (canopy tree): full model, LOD1, LOD2 out to these distances, then the impostor. */
export const CELTIS_LODS_M: [number, number, number] = [25, 60, 140];
/** How much Celtis leaves keep their own (lighter) green rather than the satellite colour. */
export const CELTIS_LEAF_OWN_COLOUR = 0.15;
/** Croton macrostachyus (tree of the forest edge): full model, LOD1, LOD2 out to these distances, then the impostor. */
export const CROTON_LODS_M: [number, number, number] = [30, 70, 150];
/** How much Croton leaves keep their own (pale grey-green) colour rather than the satellite colour. */
export const CROTON_LEAF_OWN_COLOUR = 0.2;
