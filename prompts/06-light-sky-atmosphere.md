# Phase 6: Light, sky and air

This phase makes the biggest jump in realism.
Phase 2 added a basic sun, sky and fog. Replace them with the full version:
- Physically based sky and sun with the correct sun position for 7.07 N, 11.05 E. `?time=` sets the hour.
- Dry season look first: warm hazy light, harmattan dust in the air, long views fade to pale. Look at reference/photos/07-sky-mist-light/ and reference/frames/ first.
- Aerial perspective / height fog so far ridges get lighter and bluer.
- Shadows: cascaded shadow maps for the sun, plus ambient occlusion so forest interiors are dark.
- Light through the canopy inside the forest (god rays only if cheap).
- Post: ACES or AgX tone mapping, slight bloom, no heavy colour grading.

Check: capture every view at `--time=9` and `--time=17`, compare, fix the biggest difference.
