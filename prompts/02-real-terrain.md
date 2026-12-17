# Phase 2: Real terrain

Build the terrain from `public/data/terrain/height.f32` and `terrain.json`, using the world convention in data/README.md (1 unit = 1 m).
- Chunked terrain with LOD (or a clipmap), so the full 13 km x 12 km area runs at 60 fps.
- First material: the satellite image (`satellite_rgb.jpg`) draped over it as colour. This is our "far away" look.
- Add the forest canopy offset from data/README.md: on forest pixels, lower the ground by about 20 m with smooth edges.
- Free-fly camera with WASD + mouse, plus a walk mode that sticks to the ground at 1.7 m eye height.

Check: run `npm run capture aerial-satellite-match` and compare it with @data/satellite/satellite_rgb.jpg.
Then capture `escarpment-edge` and `high-ridge` and check the shape of the land against @data/terrain/hillshade.png.
Write the differences in captures/latest/NOTES.md and fix the biggest one.
