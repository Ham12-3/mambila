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

/**
 * Light and air (phase 6, atmosphere.ts). Sky, haze, the sun's colour and the ambient light all come from
 * one model with two kinds of particle: air (scatters blue, thin, 8 km scale height) and harmattan dust
 * (nearly grey, scatters forward, low). No sky or haze photos yet: the dust numbers are GUESSES, set so the
 * far side of the area (13 km) keeps about 40% of its own colour and the sun turns orange low down.
 */
// Phase 8: lowered from 9.85e-5 after comparing with Mambilla photos (reference/photos/, incl. 5 Dec 2025):
// far hills there stay darker than the sky and turn blue-grey; with more dust they went warm grey and pale.
export const DUST_DENSITY = 6e-5; // extinction per metre at y = 0 (the lowest point of the area), green light
export const DUST_SCALE_HEIGHT_M = 2000; // thinner above the plateau, so the sky overhead stays blue
export const DUST_ANISOTROPY = 0.7; // Henyey-Greenstein g: dust scatters strongly forward (glow round the sun)
/** How much light the haze sends back (multiple scattering, ground bounce), relative to single scattering. */
export const HAZE_BRIGHTNESS = 0.16;
/** Sun irradiance above the dust (three.js light units). Set so the map from above matches the satellite. */
export const SUN_ABOVE_DUST = 5.15; // 5.4 before phase 8's thinner dust; re-matched to the satellite from above
/**
 * Thin cloud and haze veil over the sky (phase 8). Every Mambilla photo, the dry-season one included, has a
 * bright sky (about 220 of 255 overhead) from cloud and haze; clear air alone gives about 135. 0 = clear sky.
 * Drawn on the sky only: the lighting stays as matched to the satellite. Cover and gain are GUESSES.
 */
export const SKY_VEIL = 0.85;
export const SKY_VEIL_GAIN = 1.7;
/**
 * Clouds (realism plan, part A; clouds.ts). One layer of fair-weather cumulus. Cover by season, or ?clouds=0..1:
 * on 5 Dec 2025 one dry-season photo shows broken cumulus with blue gaps (settlements-14), another a clear hazy
 * sky (settlements-01); the wet-season photos are cloudier. Height, size, drift and shadow depth are GUESSES.
 */
export const CLOUD_COVER_DRY = 0.4;
export const CLOUD_COVER_WET = 0.65;
/** Middle of the cloud layer, world y (y = 0 is 874 m): about 3,200 m above sea level, 1.7 km over the plateau. */
export const CLOUD_Y_M = 2300;
/** The cloud field repeats every this many metres (16 km: wider than the area). */
export const CLOUD_PERIOD_M = 16000;
/** Width of a cloud's soft edge, in the rank-normalised density (0..1). */
export const CLOUD_SOFT = 0.12;
/** Clouds drift downwind at this speed (the free camera only; frozen in ?view captures). */
export const CLOUD_DRIFT_M_S = 6;
/** Share of direct sunlight a thick cloud stops. */
export const CLOUD_SHADOW = 0.8;
/** Cloud brightness: a white Lambertian layer times this (the veil uses SKY_VEIL_GAIN). */
export const CLOUD_GAIN = 2.4;
/** Clouds fade into the haze between these distances along the view ray (the layer is flat; real ones pile up). */
export const CLOUD_FADE_M: [number, number] = [20000, 60000];
/** Veil left in the clear gaps between clouds, so they show the pale blue of the photos (SKY_VEIL with no clouds). */
export const SKY_VEIL_GAPS = 0.6;
/** Colour of that thinner veil in the gaps: the pale blue of settlements-14 (198,215,229 sRGB). GUESS beyond it. */
export const SKY_GAP_TINT: [number, number, number] = [0.8, 1.02, 1.3];
/**
 * Colour of the light the haze and veil scatter, relative to single scattering of sunlight (phase 8). Much of
 * it is skylight scattered again, which is bluer than the sun: in the dry-season photo (5 Dec 2025) far
 * mountains are 188,197,197 against a 197,203,203 sky, not warm grey. Matched to that photo; GUESS beyond it.
 */
export const HAZE_TINT: [number, number, number] = [0.9, 1.0, 1.1];
/**
 * Extra light the air (not the dust) scatters into a view ray (realism plan B1): air is lit by the whole blue sky
 * as well as the sun, which single scattering leaves out. In every photo far ridges turn blue-green then blue and
 * stay darker than the sky at the horizon (mambilla-13: 59,81,98 mid ridges, 155,163,179 far; gembu: 147,180,176).
 * Matched to those photos; GUESS beyond them. The sky light on the ground leaves it out (satellite match).
 */
export const AIR_HAZE_GAIN = 3;
/** Tone mapping (AgX) exposure; set so the map from above matches the satellite (checked Dec 2026, 4 spots). */
export const EXPOSURE = 0.72;
/**
 * Eye adaptation: under the canopy the exposure rises up to this many times, by how deep below the top of
 * the real canopy (raw surface model) the camera is, as a camera or an eye would adjust. GUESS.
 */
export const ADAPT_MAX = 2.6;
/** Slight bloom on the sun and the bright sky round it. Strength 0 turns it off. */
export const BLOOM_STRENGTH = 0.12;
export const BLOOM_THRESHOLD = 1.5;
/**
 * Colour grading after tone mapping (realism plan B3), on display values (0-1). Measured on the lower half of
 * the frame (Dec 2026): our darkest 5% sat at 30-65 of 255 against 12-52 in the photos (mambilla-13, gembu,
 * settlements-14, Ngel Nyaki 2012), and our colour was weaker (mean chroma 16-35 against 20-33). Off in the map
 * view (no haze), which must match the satellite image. GUESSES tuned on those four photos.
 */
export const GRADE_BLACK = 0.04;
export const GRADE_CONTRAST = 1.06;
export const GRADE_PIVOT = 0.45;
export const GRADE_SATURATION = 1.1;
/**
 * Shadows: cascaded shadow maps from real trees out to SHADOW_FAR_M; beyond that, and for hills at any
 * distance, a sun-horizon map from the height data (sunHorizon.ts). Measured Dec 2026 at 1440p in
 * forest-interior: 3 cascades / 250 m / 2048 px ran at 31 fps; these settings at 47 fps. Realism plan Q (Dec 2026):
 * 1536 -> 1280 px, about 1.3 ms faster there, no visible change in forest-interior or stream-gully.
 */
export const SHADOW_FAR_M = 150;
export const SHADOW_CASCADES = 2;
export const SHADOW_MAP_PX = 1280;
/** Tree shadows fall on trees only at this LOD and nearer (0 = full detail, the nearest ~30-60 m). Further crowns
 *  get their shade from the canopy AO; shadows on them cost ~6 ms in dense forest. Ground and grass always take them. */
export const TREE_SHADOW_RECEIVE_LOD = 0;
/**
 * Sky light under the canopy: ambient light falls to AO_FLOOR this far below the top of the real canopy
 * surface (the raw height data). GUESS for how dark the forest floor is.
 */
export const AO_FLOOR = 0.3;
/** Trees and undergrowth go only part of the way to AO_FLOOR: leaves let light through and catch it from the
 *  side, so crowns seen from below are not as dark as the ground. 0 = no AO on trees, 1 = same as the ground. GUESS. */
export const TREE_AO_SHARE = 0.55;
/**
 * Bark brightness (realism plan H1; forest.ts). The bark textures are photos exposed for the bark itself:
 * linear albedo 0.21-0.39, about twice what smooth grey bark reflects, so trunks glowed white under the
 * canopy (forest-interior, stream-gully). Scaled to 0.12-0.21, keeping each species' order (Pouteria and
 * Polyscias palest). GUESS: no measured bark reflectance for these species.
 */
export const BARK_ALBEDO_SCALE = 0.55;
/** Branches inside the leafy crown are in the leaves' shade: their bark is this much as bright. GUESS. */
export const BRANCH_CROWN_SHADE = 0.4;
/**
 * How much leaf cards are lit as the crown's outer surface rather than as flat cards (forest.ts). 0.6 kept
 * cards from flashing; 0.85 (realism plan G1) makes each crown a lit dome with a shaded side. GUESS by eye
 * against the 2012 Ngel Nyaki photo.
 */
export const CROWN_SHAPE_LIGHT = 0.85;
export const AO_DEPTH_M = 16;

/**
 * Close-up ground materials (phase 3). Closer than DETAIL_NEAR_M the ground shows full texture detail;
 * by DETAIL_FAR_M it is the plain satellite colour again. Distances are 3D from the camera.
 */
export const DETAIL_NEAR_M = 50;
export const DETAIL_FAR_M = 250;
/**
 * Mid-distance ground detail on grass, 50 m to about 8 km (realism plan D1; terrainMesh.ts): procedural brightness
 * patches and speckle. Open slopes in the photos vary by about 0.12-0.20 (std / mean of brightness: Ngel Nyaki
 * 2012, gembu-landscape); ours were about 0.09. Strength is a GUESS tuned to those.
 */
export const MID_DETAIL_STRENGTH = 1;
/** Detail also fades where the view skims along the ground: cos(angle to the surface normal), 0 = edge-on. */
export const GRAZING_FADE_FROM = 0.02;
export const GRAZING_FADE_TO = 0.08;
/** How strongly the ground textures' normal maps bend the light (0 = flat). */
export const GROUND_NORMAL_STRENGTH = 1;
/**
 * Forest floor (realism plan I3, groundMaterials.ts): linear colours of bare soil where the litter is thinnest and of
 * moss on damp ground; roughly the share of the floor that is bare (the litter-thickness value below which soil shows)
 * and that is mossy away from streams. GUESSES: no photos of the floor inside Ngel Nyaki.
 */
export const FOREST_SOIL: [number, number, number] = [0.045, 0.031, 0.021];
export const FOREST_MOSS: [number, number, number] = [0.035, 0.055, 0.015];
export const FOREST_BARE_SHARE = 0.18;
export const FOREST_MOSS_SHARE = 0.15;
/** The leaf-litter photo texture is darker than dead leaves are (luminance 0.046; dry leaf litter is about 0.08-0.15),
 *  which left the floor under the canopy almost black: scaled up, soil and moss with it. */
export const FOREST_FLOOR_GAIN = 1.8;

/**
 * Rock, gullies and red soil (realism plan C2-C3, terrainFeatures.ts). Rock: slopes past ROCK_SLOPE_DEG that stand
 * ROCK_CONVEX_M above the ground 20 m round them (crests and scarp edges, as in the photo the-mambilla-plateau-
 * nigeria-04), and any slope past CLIFF_SLOPE_DEG. Gullies: flow lines draining GULLY_AREA_M2 or more (and too small for
 * streams). Scars: red soil on about SCAR_SHARE of grass steeper than SCAR_SLOPE_DEG (photo -03). Linear colours.
 * All GUESSES from those two photos.
 */
export const ROCK_SLOPE_DEG = 26;
export const ROCK_CONVEX_M = 1.0;
export const CLIFF_SLOPE_DEG = 45;
export const GULLY_AREA_M2 = 4000;
export const SCAR_SLOPE_DEG = 16;
export const SCAR_SHARE = 0.15;
export const ROCK_COLOUR: [number, number, number] = [0.15, 0.14, 0.12];
export const SCAR_COLOUR: [number, number, number] = [0.21, 0.085, 0.045];
export const GULLY_TINT: [number, number, number] = [0.72, 0.86, 0.62];
/** Boulders on the rock (rocks.ts): up to BOULDERS_PER_CELL per 10 m cell of full rock, drawn within BOULDER_M. */
export const BOULDERS_PER_CELL = 7;
export const BOULDER_M = 600;
/** Footpaths (realism plan D2, paths.ts): width of a minor path and of a trunk several routes share; linear colour of
 *  the worn red earth (photos: orange-red laterite); drawn within PATH_VISIBLE_M. GUESSES. */
export const PATH_WIDTH_M: [number, number] = [0.9, 1.8];
export const PATH_COLOUR: [number, number, number] = [0.32, 0.13, 0.055];
export const PATH_VISIBLE_M = 4000;
/** Half-width a path keeps at least, per metre of distance (about 0.75 px at 1440p, 60 degrees): it fades instead. */
export const PATH_MIN_PX_M = 0.0006;
/** Cattle tracks (terrainMesh.ts): vertical spacing of the contour steps on steep grass, the width of each worn step,
 *  how dark and red they are (multiplier), and how strongly they show. GUESSES from the 2012 Ngel Nyaki photo. */
export const TRACK_SPACING_M = 0.8;
export const TRACK_WIDTH_M = 0.35;
export const TRACK_TINT: [number, number, number] = [0.8, 0.64, 0.54];
export const TRACK_STRENGTH = 0.8;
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
/** Far grass (realism plan E3): a few wide blades per tussock out to here. */
export const GRASS_FAR_M = 220;
export const GRASS_FAR_SPACING_M = 2.4;
/**
 * Tussock height range (metres) on unburnt grass. Burnt grass regrows at a quarter of this. Raised in the
 * realism plan (E1): the December 2025 close-ups (grass-in-mambilla-plateau-15, -16) show grass to about 1 m.
 */
export const GRASS_HEIGHT_MIN_M = 0.35;
export const GRASS_HEIGHT_MAX_M = 0.9;
/**
 * The two grasses of the brief (approved 2026-12-18). Sporobolus pyramidalis, the main grass of the grazed
 * grassland, is the ordinary tussock, a little shorter (SPOROBOLUS_HEIGHT_SCALE) with pale, narrow seed spikes.
 * Hyparrhenia rufa, the tall grass of less-grazed ground near the forest, grows in patches (TALL_GRASS_PATCH_M
 * across), more of them near the forest (TALL_GRASS_NEAR_BOOST): 1.0-1.8 m tall with rusty-red heads
 * (reference/species/hyparrhenia-rufa). Patch size, share and heights are GUESSES (no map of the two grasses).
 */
export const SPOROBOLUS_HEIGHT_SCALE = 0.85;
export const TALL_GRASS_PATCH_M = 90;
export const TALL_GRASS_SHARE = 0.18;
export const TALL_GRASS_NEAR_BOOST = 0.35;
export const TALL_GRASS_HEIGHT_M: [number, number] = [1.0, 1.8];
/** Linear chroma of the Hyparrhenia heads: rusty red-brown (flower-heads-betafo-MG, tall-stand-hawaii-US). */
export const TALL_GRASS_HEAD_CHROMA: [number, number, number] = [1.8, 0.68, 0.42];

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
/**
 * Edge wall (realism plan F1, F2; forest.ts): small edge trees (Dombeya, Croton, young Polyscias, 4-10 m) on a
 * grid this fine along the forest edge, each spot taken with up to this chance, so the edge is leaves to the
 * ground (2012 Ngel Nyaki photo, mambilla-plateau-07), not trunks under a line of crowns. GUESSES.
 */
export const EDGE_SPACING_M = 3.5;
export const EDGE_FILL_P = 0.75;
/** Trees shorter than this switch detail level sooner, in proportion to their height (forest.ts). */
export const LOD_REF_HEIGHT_M = 18;
/**
 * The Ngel Nyaki waterfall (waterfall.ts): the lip and the foot of the steepest real stream drop by the reserve,
 * found in the traced streams (a 41 m drop over about 95 m). World x, z in metres. Its exact place is not in any
 * source we can read; this is where the height data has it.
 */
export const WATERFALL_TOP_XZ: [number, number] = [6226, 5365];
export const WATERFALL_FOOT_XZ: [number, number] = [6129, 5377];
/** No trees or undergrowth this close to the cascade and its pool: spray, floods and bare rock keep a waterfall's
 *  foot open (Leme photo). GUESS. */
export const WATERFALL_CLEAR_M = 12;
/** Placement is worked out lazily in square chunks of this size and kept. */
export const FOREST_CHUNK_M = 128;
/** Understory (shrubs, ferns, fallen logs) inside the forest, only this close to the camera. */
export const UNDERSTORY_M = 55;
export const UNDERSTORY_SPACING_M = 3;
/** Undergrowth detail by 3D distance (realism plan I1): full plants nearer than the first, simpler out to the second. */
export const UNDERGROWTH_LODS_M: [number, number] = [12, 30];
/**
 * Forest undergrowth (realism plan I1; approved in reference/realism-brief.md, 2026-12-18), made in Blender by
 * blender/scripts/make_<plant>.py. For each 3 m spot inside the forest one plant may be chosen: `share` is its chance,
 * times 3 where its habitat holds (wet: stream banks; edge: the outer part of the forest or a gap in the canopy) and
 * times 0.3 elsewhere for plants that keep to that habitat. Heights in metres. Shares and heights are GUESSES
 * (Dracaena and Psychotria are among the commonest seedlings in the ForestGEO plot; Cyathea is rare).
 */
export interface Undergrowth {
  file: string; role: string; share: number; height: [number, number]; habitat: "any" | "wet" | "edge";
}
export const UNDERGROWTH: Undergrowth[] = [
  { file: "psychotria-peduncularis", role: "psychotria", share: 0.17, height: [1.0, 2.2], habitat: "any" },
  { file: "dracaena-fragrans", role: "dracaena", share: 0.1, height: [1.6, 3.4], habitat: "any" },
  { file: "marattia-fraxinea", role: "marattia", share: 0.12, height: [0.9, 1.5], habitat: "wet" },
  { file: "piper-capense", role: "piper", share: 0.05, height: [0.9, 1.8], habitat: "edge" },
  { file: "aframomum-angustifolium", role: "aframomum", share: 0.05, height: [1.6, 2.8], habitat: "edge" },
  { file: "cyathea-dregei", role: "cyathea", share: 0.008, height: [3.5, 5.5], habitat: "wet" },
  { file: "dracaena-arborea", role: "dracaena-arborea", share: 0.012, height: [4, 7], habitat: "edge" },
  { file: "fallen-log", role: "log", share: 0.03, height: [0.7, 1.2], habitat: "any" },
];
/** Undergrowth leaves keep this much of their own colour (the satellite sees the canopy above them, not them). */
export const UNDERGROWTH_OWN_COLOUR = 0.85;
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
/**
 * Grassland plants (approved 2026-12-18): Protea madiensis, Maesa lanceolata, Nuxia congesta, Harungana
 * madagascariensis (blender/scripts/make_shrub.py) and bracken (make_bracken.py). Detail distances are before the
 * apparent-size scaling in forest.ts (a 3 m shrub switches at 0.3 of these). On open grass there is no forest colour
 * in the satellite image to tint them to, so they keep most of their own colour.
 */
export const SHRUB_LODS_M: [number, number, number] = [40, 100, 250];
export const BRACKEN_LODS_M: [number, number, number] = [30, 70, 150];
export const GRASSLAND_LEAF_OWN_COLOUR = 0.8;
/** Bracken is not drawn beyond this, and casts shadows only within BRACKEN_SHADOW_M (patches of many plants). */
export const BRACKEN_MAX_M = 350;
export const BRACKEN_SHADOW_M = 25;
/**
 * Climbers (approved 2026-12-19, blender/scripts/make_climber.py). The lianas, Gouania longispicata and Landolphia
 * buchananii, hang from big trees inside the forest: each is built round a host tree and placed at its host's
 * position and height. Thin stems vanish with distance, so they are not drawn beyond LIANA_MAX_M (no impostor), cast
 * shadows only within LIANA_SHADOW_M, and their leaves, up in the host's crown, take the forest colour like it.
 * The drapes, Clematis hirsuta and Jasminum dichotomum, cover a share of the edge wall and of the margin shrubs: they
 * keep most of their own colour (pale seed heads, white flowers), like the grassland shrubs.
 */
export const LIANA_LODS_M: [number, number, number] = [20, 45, 1000];
export const LIANA_MAX_M = 90;
export const LIANA_SHADOW_M = 30;
export const LIANA_LEAF_OWN_COLOUR = 0.15;
export const CLIMBER_LEAF_OWN_COLOUR = 0.8;
/** Surface roots at the foot of big trees (realism plan I3, blender/scripts/make_roots.py): built round a host tree
 *  like the lianas, drawn to ROOTS_MAX_M, shadows within ROOTS_SHADOW_M. */
export const ROOTS_LODS_M: [number, number, number] = [12, 25, 1000];
export const ROOTS_MAX_M = 45;
export const ROOTS_SHADOW_M = 15;

/**
 * Horizon ring (realism plan C1, farTerrain.ts): coarse real terrain from data/terrain_far/ past the main grid's edge,
 * as a polar mesh from FAR_INNER_M to FAR_RING_M round the main grid's centre (FAR_RINGS rings spaced geometrically,
 * FAR_SEGMENTS round, in FAR_SECTORS slices culled on their own). Within FAR_EDGE_BLEND_M of the main grid its heights
 * and colours blend into the main grid's. The earth's radius is stretched by standard refraction (k = 0.13).
 */
export const FAR_INNER_M = 5000;
export const FAR_RING_M = 78000;
export const FAR_RINGS = 150;
export const FAR_SEGMENTS = 384;
export const FAR_SECTORS = 16;
export const FAR_EDGE_BLEND_M = 1500;
/** The ring runs on this far inside the main grid, just under the main terrain, so the join has no gaps. */
export const FAR_OVERLAP_M = 100;
export const EARTH_RADIUS_EFF_M = 6_371_000 / (1 - 0.13);

/**
 * Streams (phase 7, streams.ts): traced from the ground heights by flow accumulation. GUESSES (no stream photos
 * yet): water shows in forest from STREAM_MIN_AREA_KM2 of catchment, in open grass only from
 * STREAM_OPEN_AREA_KM2 (the small grass channels are dry in December).
 */
export const STREAM_MIN_AREA_KM2 = 0.3;
export const STREAM_OPEN_AREA_KM2 = 3;
/** Blurred forest cover (0..1) that counts as "in forest" for the rule above. */
export const STREAM_FOREST_COVER = 0.3;
/** Water surface below the ground line along the stream. */
export const STREAM_BANK_DEPTH_M = 0.5;
/** The channel is never cut deeper than this into the data (CLAUDE.md rule 1: detail under 2 m). */
export const STREAM_MAX_CARVE_M = 2;
/** Water is drawn out to this distance (inside FOREST_NEAR_M, where the drawn ground is the carved one). */
export const STREAM_VISIBLE_M = 1300;
/** Bank rocks are drawn out to this distance. */
export const STREAM_ROCKS_M = 200;
/** Ripple drift, m/s. */
export const STREAM_FLOW_SPEED = 0.4;

/**
 * Dry-grass colour seen from the side (phase 8, round 2). The satellite looks straight down and sees red
 * laterite between the tussocks, so its grass is a pinkish tan (hue about 27, sRGB 95,70,49). From the
 * side the blades hide the soil: the near grass in the Ngel Nyaki photo (29 Nov 2012) measures hue 42,
 * sat 0.34 and the December 2025 close-ups hue 59-66, sat 0.36. This is that straw colour in linear RGB
 * with luminance 1 (sRGB 125,117,81); grass keeps the satellite's brightness and takes this hue.
 */
export const GRASS_BLADE_CHROMA: [number, number, number] = [1.353, 0.958, 0.373];
/** Round 2b, by request: the straw above made warmer gold (sRGB 150,128,82, hue 41, sat 0.45) and a little brighter. */
export const GRASS_BLADE_GAIN = 1.08;
/** Green of the still-living bases and of greener patches (Dec 2025 close-ups; sRGB 110,118,70), luminance 1. */
export const GRASS_GREEN_CHROMA: [number, number, number] = [0.934, 1.084, 0.365];
/** Pale gold of the seed heads on tussock tips (Dec 2025 close-ups; sRGB 200,180,130), luminance 1. */
export const GRASS_SEED_CHROMA: [number, number, number] = [1.243, 0.98, 0.479];
/** Wet season (realism plan O1): fresh green blades and the deeper green of lush patches (wet-season photos, Sept 2016
 *  and June 2019: bright yellow-green slopes, sRGB about 100,130,55; deeper 70,110,40), luminance 1. */
export const GRASS_WET_CHROMA: [number, number, number] = [0.66, 1.2, 0.1];
export const GRASS_WET_DEEP_CHROMA: [number, number, number] = [0.5, 1.26, 0.12];
/** Wet-season grass is lit brighter than the satellite's average (fresh blades, wet sheen; photos: vivid slopes). */
export const GRASS_WET_GAIN = 1.25;
/** Dust and haze in the wet season, against the dry season's harmattan (atmosphere.ts dustScale; photos: clearer air,
 *  far ridges dark blue-green). */
export const WET_DUST_SCALE = 0.55;
/** Wet season: grass grows taller (photos: knee to waist high), and few seed heads yet. */
export const GRASS_WET_HEIGHT_SCALE = 1.3;
export const GRASS_WET_HEADS = 0.2;
/** At most this share of green in the greener patches (patches about 40-150 m across; GUESS). */
export const GRASS_GREEN_SHARE = 0.75;
/** Burn scars seen from the side: partly regrown, so lighter and greener than the satellite's dark scar. */
export const BURN_REGROWTH_LIFT = 1.9, BURN_REGROWTH_MIX = 0.8;
/**
 * How the ground turns from the satellite colour (seen from above) to the blade colour (seen from the
 * side), by the cosine between the ground normal and the view: all satellite at or above FROM, the most
 * blade colour at or below TO. The map view looks straight down and keeps matching the satellite.
 */
export const GRASS_SIDE_FROM = 0.97, GRASS_SIDE_TO = 0.5;
/** At most this much blade colour on the ground: some red soil still shows between tussocks (GUESS; 0.85 before, by request). */
export const GRASS_SIDE_MAX = 0.7;

/** Rendering quality (realism plan P1): leaf cards and impostors use alpha-to-coverage with the MSAA samples, so
 *  their edges are smooth and do not shimmer when the camera moves. */
export const TREE_ALPHA_TO_COVERAGE = true;
/** Alpha raised by this share per mip level (forest.ts mipAlpha), so far crowns keep their density. */
export const TREE_ALPHA_MIP_BOOST = 0.25;
/** Far tree shadows (realism plan P3, forest.ts): past the shadow maps out to BLOB_FAR_M, a soft oval under each crown
 *  (its radius the crown's times BLOB_CROWN_SCALE), darkening what is there to BLOB_SHADE in full sun. GUESSES. */
export const BLOB_FAR_M = 2500;
export const BLOB_SHADE = 0.62;
export const BLOB_CROWN_SCALE = 0.85;
/** Valley mist (realism plan O2, mist.ts): its top is the canopy surface smoothed over MIST_SMOOTH_M, less MIST_BELOW_M;
 *  mist MIST_DEPTH_M deep is about two thirds opaque; at most MIST_OPACITY; drawn on a MIST_CELL_M grid. GUESSES. */
export const MIST_SMOOTH_M = 600;
export const MIST_BELOW_M = 8;
export const MIST_DEPTH_M = 40;
export const MIST_OPACITY = 0.75;
export const MIST_CELL_M = 80;
/** Roads (realism plan K1, roads.ts): width by OpenStreetMap highway type, colours of red-earth and tarmac roads
 *  (linear), drawn within ROAD_VISIBLE_M. GUESSES from the photos. */
export const ROAD_WIDTH_M: Record<string, number> = { primary: 7, secondary: 6, tertiary: 5.5, unclassified: 4.5, residential: 4, track: 3, default: 4 };
export const ROAD_COLOUR: [number, number, number] = [0.3, 0.13, 0.06];
export const ROAD_PAVED_COLOUR: [number, number, number] = [0.055, 0.052, 0.05];
export const ROAD_VISIBLE_M = 6000;
/** Houses (realism plan K2, villages.ts): the full model within VILLAGE_LOD_M, the simple one to VILLAGE_FAR_M. */
export const VILLAGE_LOD_M = 300;
export const VILLAGE_FAR_M = 5000;

// Farm plots (realism plan K3, farmPlots.ts): rows and colours of the made-up fields on farm land. GUESSES from the
// farm photos (ridged red soil after harvest in the dry season; maize and other crops in rows in the wet season).
export const FARM_ROW_M = 0.9;
export const FARM_ROWS_NEAR_M = 35, FARM_ROWS_FAR_M = 130;
export const FARM_RIDGED_SHARE = 0.4, FARM_STUBBLE_SHARE = 0.25;
export const FARM_SOIL_TINT: [number, number, number] = [1.18, 0.9, 0.78];
export const FARM_STUBBLE_CHROMA: [number, number, number] = [1.38, 1.12, 0.7];
export const FARM_CROP_CHROMA: [number, number, number] = [0.72, 1.24, 0.46];
// Eucalyptus windbreaks along some plot edges (realism plan K4, approved 2026-12-19): heights in metres (GUESS)
// and detail-level distances.
export const EUCALYPTUS_HEIGHT_M: [number, number] = [15, 26];
export const EUCALYPTUS_LODS_M: [number, number, number] = [40, 90, 200];

// White Fulani cattle (realism plan L1, approved 2026-12-19, cattle.ts): herds, how far a herd wanders from home, and
// the distances for the detailed cow and for any cow at all. GUESSES.
export const CATTLE_HERDS = 22;
export const HERD_RANGE_M = 260;
export const CATTLE_LOD_M = 90, CATTLE_FAR_M = 2200;
