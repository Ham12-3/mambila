// Copy data/ into public/data/ so the app can fetch it.
// data/ is the source of truth (made by scripts/fetch_geo.py); public/data/ is a throwaway copy.
// Runs by itself before `npm run dev` and `npm run build`.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = path.join(root, "data");
const dst = path.join(root, "public", "data");

// Only the files the app reads (phase 9: the build ships nothing it does not use). The 16-bit heightmap,
// hillshade, overview and per-class masks are for Blender and for looking at; they stay in data/.
const USED = [
  "terrain/terrain.json", "terrain/height.f32",
  "landcover/classes.png", "landcover/landcover.json",
  "satellite/satellite_rgb.jpg", "satellite/nbr.png", "satellite_wet/satellite_rgb.jpg", "roads/roads.json",
  "terrain_far/far.json", "terrain_far/height_far.f32", "terrain_far/classes_far.png",
];

fs.rmSync(dst, { recursive: true, force: true });
for (const f of USED) {
  fs.mkdirSync(path.dirname(path.join(dst, f)), { recursive: true });
  fs.copyFileSync(path.join(src, f), path.join(dst, f));
}

let files = 0, bytes = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else { files++; bytes += fs.statSync(p).size; }
  }
})(dst);
console.log(`sync-data: ${files} files, ${(bytes / 1e6).toFixed(1)} MB -> public/data/`);
