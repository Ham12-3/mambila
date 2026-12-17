# Blender on the Mac mini

There are two ways Claude Code can use Blender. Use both.

## Way 1: headless scripts (best for repeatable work)

Claude Code writes a Python script in `blender/scripts/` and runs it with no window:

```
/Applications/Blender.app/Contents/MacOS/Blender -b blender/trees.blend -P blender/scripts/make_tree.py
```

Use this for: making trees from rules, baking impostor textures, exporting `.glb`, batch jobs.
Every result is a file, so it can be re-run and fixed.

## Way 2: live Blender through MCP (best for looking and tweaking)

Claude Code talks to an open Blender window, can see the scene and take viewport screenshots.

1. Run once in Terminal: `claude mcp add blender -- uvx blender-mcp`
2. Download `addon.py` from https://github.com/ahujasid/blender-mcp
3. Blender > Edit > Preferences > Add-ons > Install from Disk > pick `addon.py` > tick it.
4. In the 3D view press N > BlenderMCP tab > Connect to Claude.
5. In Claude Code, type `/mcp` and check that `blender` shows as connected.

Only run one MCP client against Blender at a time (Claude Code OR Claude Desktop, not both).
Check the add-on's README for any newer install steps, it changes often.

## Use the Apple GPU

Blender > Edit > Preferences > System > Cycles Render Devices > **Metal** > tick the GPU.
Then in Render Properties set Device = GPU Compute.

In headless scripts, put this at the top:

```python
import bpy
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for d in prefs.devices:
    d.use = True
bpy.context.scene.cycles.device = "GPU"
```

## What Blender is for in this project

| Job | Output |
|---|---|
| Hero trees for each real species (3 LODs each) | `public/assets/trees/<species>_lod0..2.glb` |
| Tree impostors (pictures of the tree from 8 to 16 angles) for far away | `public/assets/trees/<species>_impostor.ktx2` |
| Grass clumps, ferns, shrubs, rocks | `public/assets/plants/*.glb` |
| Optional: a Cycles "truth render" of a viewpoint | `captures/blender_truth/<view>.png` to compare with the web version |

The terrain itself stays in Three.js (made from `data/terrain/height.f32`), so it is always the real shape.
