#!/usr/bin/env bash
# One-time setup on the Mac mini. Safe to run again.
# Usage: bash scripts/setup_mac.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "1/5 Homebrew tools (ffmpeg for clips, uv for the Blender MCP server)"
if ! command -v brew >/dev/null; then
  echo "   Homebrew not found. Install it from https://brew.sh then run this again."; exit 1
fi
brew list ffmpeg >/dev/null 2>&1 || brew install ffmpeg
command -v uv >/dev/null || brew install uv

echo "2/5 Python packages for the map data scripts"
python3 -m pip install --user --quiet rasterio pystac-client pillow numpy || \
python3 -m pip install --user --quiet --break-system-packages rasterio pystac-client pillow numpy

echo "3/5 Blender"
if [ -x /Applications/Blender.app/Contents/MacOS/Blender ]; then
  /Applications/Blender.app/Contents/MacOS/Blender --version | head -1
else
  echo "   Blender not found in /Applications. Get the Apple Silicon build from https://www.blender.org/download/"
fi

echo "4/5 Connect Blender to Claude Code (MCP)"
if command -v claude >/dev/null; then
  claude mcp list 2>/dev/null | grep -qi blender && echo "   already added" || \
    claude mcp add blender -- uvx blender-mcp
  echo "   Next: in Blender install the add-on (see blender/README.md) and click 'Connect to Claude'."
else
  echo "   Claude Code not found. Install it, then run: claude mcp add blender -- uvx blender-mcp"
fi

echo "5/5 Map data"
if [ -f data/terrain/height.f32 ]; then
  echo "   Real Ngel Nyaki data already included in data/. To refresh: python3 scripts/fetch_geo.py"
else
  python3 scripts/fetch_geo.py
fi
echo "Setup done. Open README.md for the next step."
