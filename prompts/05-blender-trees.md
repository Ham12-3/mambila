# Phase 5: Real trees in Blender

Replace the phase 4 placeholders with the dominant species in reference/realism-brief.md, starting with Pouteria altissima (the tall emergent).
Read blender/README.md first. Use headless Blender scripts in blender/scripts/ so every tree can be re-made. Use Cycles on Metal.

For each species:
1. Look at every photo in reference/species/<species>/ first. If there are fewer than 4, tell me before modelling. Describe the trunk, bark, branching and crown shape in 5 lines.
2. Build it with Geometry Nodes or a Python generator. Real height and crown width.
3. Make LOD0 (close), LOD1, LOD2, and an impostor (pictures from 8 to 16 angles baked to a texture atlas).
4. Export to public/assets/trees/ as .glb, optimised with `npx @gltf-transform/cli optimize --compress meshopt --texture-compress ktx2`.
5. Render a turntable still in Blender and save it next to a real photo as blender/previews/<species>_compare.jpg. Show me.
6. Swap it into the phase 4 placement in place of a placeholder. Capture `forest-interior` and `ngel-nyaki-east-edge` and show me.

Do one species, show me, wait for my OK, then do the next.
