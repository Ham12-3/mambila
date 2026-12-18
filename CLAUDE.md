# Mambilla 3D: project memory for Claude Code

## What we are building

A realistic, explorable 3D version of the forest on the Mambilla Plateau, Taraba State, Nigeria.
Built with Three.js in the browser. Assets made in Blender.
The goal is "looks like the real place", not "looks like a generic jungle".

The first target area is **Ngel Nyaki Forest Reserve** and the grassland around it
(centre about 7.08 N, 11.06 E, altitude about 1,400 to 1,600 m).
Read `reference/realism-brief.md` before any visual decision.

## Machine

- Mac mini, Apple Silicon (arm64), macOS. The GPU is the Apple GPU, used through Metal.
- Blender: render with Cycles, device = Metal (Preferences > System > Cycles Render Devices > Metal). EEVEE for quick previews.
- Browser: Chrome or Safari with WebGPU. Use `three/webgpu` (WebGPURenderer, TSL nodes). It falls back to WebGL2 by itself.
- Blender path for headless runs: `/Applications/Blender.app/Contents/MacOS/Blender -b <file.blend> -P <script.py>`

## Stack

- Vite + TypeScript + three (latest). Shaders in TSL, not raw GLSL, unless there is no other way.
- Asset pipeline: Blender -> `.glb` -> `npx @gltf-transform/cli optimize` (meshopt + KTX2 textures) -> `public/assets/`.
  Trees and undergrowth: `npm run trees` runs each `blender/scripts/make_<species>.py` (`make_dracaena.py` twice, with `-- fragrans` and `-- arborea`) (model, LOD0-2, impostor atlas, turntable into `blender/build/` and `blender/previews/`), then `scripts/build_trees.mjs` optimises into `public/assets/trees/`. Shared generator code (meshes, materials, pale bark, export, impostor, turntable) is `blender/scripts/treegen.py`; a species script holds only its skeleton, leaves and bark. Each script's docstring lists what comes from evidence and what is a GUESS. KTX2 needs the Khronos `ktx` tool; without it the script uses WebP and says so. `blender/build/` is not committed.
- Real data lives in `data/` and is made by `scripts/fetch_geo.py`. Never hand-edit it.

## Folder map

| Folder | What is in it |
|---|---|
| `reference/photos/<topic>/` | Real photos of the place, grouped by topic. `captions.md` in each folder says what each photo shows. |
| `reference/frames/<clip>/` | Stills pulled from video clips, plus `contact_sheet.jpg` |
| `reference/species/` | Photos of the real tree, plant and animal species |
| `reference/INDEX.md` | Auto list of every reference image (run `python3 scripts/index_references.py`) |
| `data/terrain/` | Real elevation: `height.f32`, `heightmap_16bit.png`, `terrain.json`, `hillshade.png` |
| `data/landcover/` | Real land cover classes and masks (forest, grass, shrub, water, farm) on the same grid |
| `data/satellite/` | Real Sentinel-2 colour image on the same grid |
| `blender/` | `.blend` files and Python scripts for Blender |
| `public/assets/` | Optimised `.glb`, `.ktx2`, audio, used by the app |
| `captures/` | Screenshots of the app from fixed viewpoints, for comparing with real photos |
| `viewpoints.json` | Camera spots used for captures, each linked to a reference photo |

## Hard rules

1. **Units:** 1 unit = 1 metre. Terrain comes from `data/terrain/height.f32` and `terrain.json`. No made-up hills. Add only small detail noise (under 2 m) on top.
2. **Where things grow comes from data:** use `data/landcover/` masks. Forest sits in gullies and along streams. Grassland covers the open ridges. Do not cover the whole map in forest.
3. **Species:** only use plants and animals listed in `reference/realism-brief.md` or `reference/species/`. If you need one that is not listed, ask me first.
4. **Look before you build:** before any visual work, open the matching reference folder (read `captions.md` and the contact sheet first, then 3 to 6 key photos).
5. **Compare after you build:** after any visual change, run `npm run capture`, open the new screenshots in `captures/latest/`, put each next to its reference photo from `viewpoints.json`, and write the 3 biggest differences in `captures/latest/NOTES.md`. Fix the biggest one first.
6. **Performance budget** (Mac mini, 1440p): 60 fps target, never below 30. Under 300 draw calls. Under 3 million visible triangles. Under 1.5 GB of GPU texture memory. Use instancing, LODs and impostors for trees and grass. Individual trees only near the camera (about 1.5 km); further out, the raw height surface with satellite colour is the forest.
7. **Licences:** every outside asset (texture, HDRI, sound, model) goes in `ASSET_LICENSES.md` with source URL and licence. Prefer CC0 (Poly Haven, ambientCG). Never ship Google Earth images or clips from other people's videos; those are for looking at only.
8. **Small steps:** one feature per task. Show me a capture after each step. Do not start the next phase until I say so.

## App conventions the capture script needs

- `npm run dev` serves on `http://localhost:5180` (fixed port: 5173 is used by another project on this Mac). `npm run capture` checks the page title is "Mambilla 3D" before capturing.
- URL `?view=<name>` puts the camera at that viewpoint from `viewpoints.json` and turns off controls and animation. `fov_deg` is the vertical field of view.
  Walking views (`height_above_ground_m` under 10) stand on the ground the app built (after the canopy offset), not on `ground_altitude_m`.
- `window.__RENDERER__` says which renderer is really in use (`webgpu`, `webgl2` or `software`), and `window.__RENDERER_DETAIL__` the GPU behind it. The capture script prints both and exits with code 1 if any view is not `webgpu`.
- When the scene has finished loading and drawn a frame, set `window.__SCENE_READY__ = true`. If it fails to start, set `window.__SCENE_ERROR__` to the message instead.
- `?time=<0-24>` sets time of day. `?season=wet|dry` sets the season. `?clouds=<0-1>` sets the cloud cover (default by season; 0 = none; no clouds when the haze is off).
- `?stats=1|0` shows or hides the FPS counter (shown by default, hidden in `?view` captures). `?renderer=webgl2` forces the WebGL2 fallback for testing. `?haze=0` turns the haze off. `?sound=0` turns sound off (always off with `?view`). `?trees=0` hides trees and understory (to check the forest edge against the satellite colour). `?dynres=0` keeps full resolution (dynamic resolution is on in the free camera, off in `?view`).
- Optional viewpoint fields: `"projection": "orthographic"` with `"ortho_height_m"` (map view), `"reference_fit": "contain"` (show the whole reference, not cropped), `"haze": false`. The aerial view uses all three, because the satellite image is a map with its atmosphere removed.
- `window.__PERF__` holds the last frame's draw calls, visible triangles, triangles drawn into shadow maps (`shadowTriangles`), the last tree re-pick's CPU time (`treePickMs`), the render scale (`renderScale`) and terrain nodes. With `?view`, `window.__VIEW_INFO__` says how high the camera is above the drawn ground; the capture script prints it.
- Free camera (no `?view`): click to look, WASD, Q/E down/up, Shift fast, mouse wheel = fly speed, F = walk/fly, M = sound, N = map, C = credits.
- Code lives in `src/`: `main.ts` (scene), `config.ts` (shared settings: canopy offset, near band, LOD, haze), `terrainData.ts` (heights, canopy offset, CPU lookups), `heightField.ts` (GPU height lookups shared by terrain and grass), `terrainMesh.ts` (GPU terrain, one draw call; also the mid-distance ground detail: procedural brightness patches and speckle on grass from about 50 m to 8 km, mean 1, off in the map view), `groundMaterials.ts` (close-up ground textures by land cover and burn ratio, tinted to the satellite colour; `bladeColour()`: dry grass seen from the side takes a straw hue, as the satellite sees red soil between tussocks from above, so the map view still matches the satellite), `grass.ts` (dry-season tussocks, clumped, three draw calls: near, mid, and a far layer out to 220 m that is hidden under the canopy), `forest.ts` (tree and understory placement from the forest mask, near band only, LODs and impostors; under the canopy, trees hidden behind nearer trees are not drawn, and trees whose shadows cannot land in sight cast none, worked out from the height data; a second pass fills the outer 10-15 m of the forest edge with small edge trees (EDGE_SPACING_M, EDGE_FILL_P) so the edge is leaves to the ground; trees under LOD_REF_HEIGHT_M switch detail level sooner in proportion to their height; every forest place goes to one of the seven real species, so the placeholder tree shapes only stand in if a species fails to load; trees use diffuse (Lambert) lighting, each batch is drawn nearest first, and trunks past the shadow-receiving detail level take the canopy shade; bark textures are scaled to real bark brightness (BARK_ALBEDO_SCALE) and branches inside the leafy crown take the leaves' shade), `treeKinds.ts` (the tree shapes: placeholders, and the `TreeKind` interface every species fills), undergrowth (realism plan I1: Psychotria, Dracaena fragrans and D. arborea, Marattia, Piper, Aframomum, Cyathea tree fern, fallen logs) made by `blender/scripts/make_<plant>.py` with the shared `undergen.py` (each leaf a strip shaped like the leaf, so little of it is see-through), loaded like the trees and placed per 3 m spot inside the forest from `UNDERGROWTH` in `config.ts` (share, height, habitat: stream banks or edges and gaps), with three detail levels out to `UNDERSTORY_M`; the phase 4 placeholders stand in only if they fail to load, `treeAssets.ts` (loads a Blender species from `public/assets/trees/` as a `TreeKind`: textures, LOD0-2, impostor atlas; `main.ts` swaps species in for placeholders: Pouteria altissima is the "emergent" kind, Polyscias fulva is a fourth "pioneer" kind that takes some canopy places at edges and in gaps, Carapa grandiflora a fifth "carapa" kind that takes a share of the canopy places, Entandrophragma angolense a sixth "entandrophragma" kind: a few big trees above the canopy inside the forest, Dombeya ledermannii a seventh "dombeya" kind that takes a share of the small-tree places, mostly at edges, Celtis gomphophylla an eighth "celtis" kind that takes a share of the canopy places, Croton macrostachyus a ninth "croton" kind that takes a share of the canopy places at the forest edge), `streams.ts` (streams traced from the heights by flow accumulation: water ribbons (dark tea-brown water fading out over the shore, sine-wave ripples running downstream that drive only the reflection; avoid mx_noise on the water, it gave pixel grain), bank rocks, and the wet banks in `terrain.wet` that grass, trees and ground materials read; it lowers the ground along streams by at most 2 m, so it runs before anything reads heights), `waterfall.ts` (the Ngel Nyaki waterfall: a white-water cascade, rocks, pool, foam and mist on the steepest real stream drop by the reserve, WATERFALL_TOP_XZ to WATERFALL_FOOT_XZ in `config.ts`; trees and undergrowth keep WATERFALL_CLEAR_M away; its roar is in `sound.ts`; viewpoint `ngel-nyaki-waterfall`), `credits.ts` (credits screen built from the Credits section of `data/README.md` and every entry of `ASSET_LICENSES.md`, so a new asset shows up there once it is logged; C or the Credits button), `minimap.ts` (corner map of the whole area from the satellite image, your position and view wedge; free camera only, N hides it), `loading.ts` (loading screen over the canvas until the first frame; every download starts at once, shaders compiled behind it), colour grading after tone mapping and the bloom are in `main.ts` (both off in the map view, which must match the satellite image), `renderScale.ts` (pixel ratio capped at about 2560x1440 worth of pixels, and dynamic resolution in the free camera), `skyBirds.ts` (a few dove-sized flocks and single birds crossing the sky, one instanced draw call), `sound.ts` (soundscape: generated wind, water and insects, real bird calls from `public/assets/audio/birds/birds.json` chosen by habitat and time of day; starts on the first click or key, M mutes), `wind.ts` (shared wind: strength, direction, time, and `gust(xz)`, gust waves rolling downwind; grass and trees both sway from it), `sky.ts` (sun position, sun light with cascaded shadows, sky and haze set-up), `clouds.ts` (one cumulus layer from a tiling density map: drawn on the sky, its shadows on everything through the sun light, drifting downwind in the free camera; in `?view` captures the field slides downwind until the ground in view is in sun, and the capture script prints the shift), `atmosphere.ts` (one air + harmattan-dust model for sky colour, haze per colour channel (far ridges turn blue), sun colour and sky light), `sunHorizon.ts` (hill shadows at any distance, from the height data), `bilinear.ts` (reads data grids without samplers: the ground shader is at WebGPU's 16-sampler limit), `controls.ts`, `viewpoints.ts`, `renderer.ts`, `params.ts`.
- Ground textures: `node scripts/fetch_ground_textures.mjs` downloads them into `public/assets/ground/` and writes `ground.json` (tile size, mean colour). To swap one, change its id in that script, run it again and update `ASSET_LICENSES.md`.
- On the dev server only, `window.__CAMERA__` is the camera, `window.__SCENE__` the scene and `window.__GROUND__(x, z)` the drawn ground height and `window.__RENDERER_OBJ__` the renderer, `window.__STREAMS__` the traced streams (e.g. `renderer.debug.getShaderAsync`), so test scripts can move the camera to spots no viewpoint covers (e.g. next to a Pouteria).
- The terrain's near-band formula exists twice, in `heightField.ts` (GPU) and `nearWeight()` in `terrainData.ts` (CPU, for camera heights). Change both together.
- Terrain vertices sit on data-cell centres (half a cell in from the corners), so the drawn ground passes through each cell's height.
