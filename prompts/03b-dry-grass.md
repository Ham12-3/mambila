# Phase 3b: Dry-season grass

Grass covers 56% of the area and is in almost every view, so it gets its own step.

Look first at reference/photos/04-grassland-ridges/ and 03-forest-edge-grassland/ (captions and contact sheet, then 3 to 6 key photos).
Describe the real grass in 5 lines before building: height, clump shape, colours, how dense, what the ground between clumps looks like.

- Grass only on `mask_grass.png`, thinner on `mask_shrub.png`.
- Near the camera: GPU grass blades in tussocks (clumps), not an even lawn. Middle distance: grass cards. Far away: the ground colour from phase 3.
- Dry-season colours: red-brown and straw, varying from clump to clump. The far colour must match the satellite at the same spot.
- Burnt patches: only if the reference photos show them. A few dark burnt areas with short regrowth.
- Wind: cheap sway in the vertex shader, with one setting for wind strength (phase 7 uses it).

Budget: CLAUDE.md rule 6. Show me the FPS at `high-ridge` and `ngel-nyaki-east-edge`.
Check: capture `high-ridge` and `ngel-nyaki-east-edge`, compare with the real photos, note and fix the biggest difference.
