// Copy data/ into public/data/ so the app can fetch it.
// data/ is the source of truth (made by scripts/fetch_geo.py); public/data/ is a throwaway copy.
// Runs by itself before `npm run dev` and `npm run build`.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = path.join(root, "data");
const dst = path.join(root, "public", "data");

fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, {
  recursive: true,
  // raw downloads and notes are not needed by the app
  filter: (p) => path.relative(src, p).split(path.sep)[0] !== "raw" && !p.endsWith(".md"),
});

let files = 0, bytes = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else { files++; bytes += fs.statSync(p).size; }
  }
})(dst);
console.log(`sync-data: ${files} files, ${(bytes / 1e6).toFixed(1)} MB -> public/data/`);
