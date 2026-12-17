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

- `npm run dev` serves on `http://localhost:5173`.
- URL `?view=<name>` puts the camera at that viewpoint from `viewpoints.json` and turns off controls and animation.
  Walking views (`height_above_ground_m` under 10) stand on the ground the app built (after the canopy offset), not on `ground_altitude_m`.
- `window.__RENDERER__` says which renderer is really in use (`webgpu`, `webgl2`, or a software adapter). The capture script prints it.
- When the scene has finished loading and drawn a frame, set `window.__SCENE_READY__ = true`.
- `?time=<0-24>` sets time of day. `?season=wet|dry` sets the season.
