# Phase 0b: Install the tools (once)

Check what is installed and tell me what is missing:
Homebrew, Node 20+ with npm, ffmpeg, uv, the Python packages (pillow, numpy, rasterio, pystac-client), and Blender (Apple Silicon build).

- Homebrew and Blender need me. Give me the exact steps (Homebrew from https://brew.sh asks for my password, Blender comes from https://www.blender.org/download/) and wait until I say they are done.
- Then run `bash scripts/setup_mac.sh` and `brew install node`.
- Then walk me through blender/README.md: Metal GPU on, add-on installed, Blender MCP connected.
- If there are photos or clips in reference/, run `bash scripts/clips_to_frames.sh` and `python3 scripts/index_references.py`.

Check: print the version of every tool, and run one headless Blender command that prints the Cycles devices, so we know the Metal GPU is visible.
