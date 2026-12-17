# Phase 4: Put the forest where it really is (simple trees first)

Most viewpoints are far from the trees, where crown shape, density and sharp edges matter more than bark.
So place simple trees now, get the big look right, and swap in the real species in phase 5.

- Make 2 or 3 simple placeholder trees: a trunk and a lumpy crown, with the real height and crown width of a canopy tree and an emergent (see reference/realism-brief.md). Procedural in Three.js or a headless Blender script, whichever is quicker.
- Keep the tree asset swappable, so phase 5 can replace the placeholders without touching the placement code.

Scatter the trees using `mask_forest.png`:
- Only inside the near band from phase 2 (about 1.5 km). Beyond it, the raw-height forest surface is the forest.
- Fade the trees in over the same band as the canopy offset. Look hard for a visible ring or seam where they meet.
- GPU instancing, LOD switching, impostors in the outer part of the near band.
- Dense core where the forest is deep, emergents scattered above the canopy, a sharp edge where forest meets grass (see reference/photos/03-forest-edge-grassland/).
- Thin stream forests follow the valleys: trees there should sit in the lowest ground.
- Understory inside the forest: shrubs, ferns, fallen logs.

Budget: CLAUDE.md rule 6. Show me the FPS for each viewpoint.
Check: capture all views, compare, write NOTES.md, fix the biggest difference.
In `drone-over-forest-edge`, check that the forest edge in the scene follows the edge in the satellite image.
