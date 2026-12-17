# Phase 2: Real terrain and basic light

Build the terrain from `public/data/terrain/height.f32` and `terrain.json`, using the world convention in data/README.md (1 unit = 1 m).
- Chunked terrain with LOD (or a clipmap), so the full 13 km x 12 km area runs at 60 fps.
- First material: the satellite image (`satellite_rgb.jpg`) draped over it as colour. This is our "far away" look.

## Two ground surfaces from one height file

The height data is a surface model: on forest pixels it is the top of the canopy, not the ground.
- **Near the camera** (start with 1.5 km): on forest pixels, lower the ground by the canopy offset from data/README.md (start with 20 m, smooth edges), so real trees can stand on it in phase 4.
- **Further away:** keep the raw heights. They already have the real shape of the canopy, so the far forest is just this surface with satellite colour. No trees are needed out there.
- Blend between the two smoothly with distance. Make the near distance and the blend width one shared setting, because phase 4 fades trees in over the same band.

## Camera on the real ground

`ground_altitude_m` in viewpoints.json comes from the raw heights, so on forest pixels it is the canopy top.
- For walking views (`height_above_ground_m` under 10) and for walk mode, put the camera on the ground the app actually built, after the canopy offset.
- Otherwise `forest-interior` and `stream-gully` would sit about 20 m up in the trees.

## Basic light, so colours can be judged

- A sun at the right angle for mid-morning, a simple sky, and distance fog that makes far ridges paler.
- Keep it simple and cheap. Phase 6 replaces it with the full version.

## Controls

- Free-fly camera with WASD + mouse, plus a walk mode that sticks to the ground at 1.7 m eye height.

Check: run `npm run capture aerial-satellite-match` and compare it with @data/satellite/satellite_rgb.jpg.
Then capture `escarpment-edge` and `high-ridge` and check the shape of the land against @data/terrain/hillshade.png.
Capture `forest-interior` and `stream-gully` and print the camera's height above the built ground (it should be 1.7 m).
Write the differences in captures/latest/NOTES.md and fix the biggest one.
