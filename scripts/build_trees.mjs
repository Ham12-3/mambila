// Optimise the trees made by blender/scripts/make_<species>.py into public/assets/trees/.
//   node scripts/build_trees.mjs
// For each blender/build/<species>.json: the .glb gets meshopt geometry and compressed textures, the
// impostor atlas is compressed, and the .json is copied next to them for the app.
// Texture format: KTX2 when the Khronos `ktx` tool is installed (CLAUDE.md pipeline); otherwise WebP,
// and the script says so. LODs, the second UV set (shade, part) and mesh names must survive, so
// simplify, join, palette and attribute pruning are off.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const BUILD = "blender/build";
const OUT = "public/assets/trees";
mkdirSync(OUT, { recursive: true });

const hasKtx = (() => {
  try { execFileSync("ktx", ["--version"], { stdio: "ignore" }); return true; } catch { return false; }
})();
const format = hasKtx ? "ktx2" : "webp";
if (!hasKtx) console.warn("[trees] the `ktx` tool is not installed: using WebP textures instead of KTX2");

// Optional names on the command line (e.g. `node scripts/build_trees.mjs eucalyptus`) build only those.
const only = process.argv.slice(2);
for (const f of readdirSync(BUILD).filter((n) => n.endsWith(".json") && (!only.length || only.includes(n.replace(/\.json$/, ""))))) {
  const name = f.replace(/\.json$/, "");
  const info = JSON.parse(readFileSync(join(BUILD, f), "utf8"));
  const glbIn = join(BUILD, `${name}.glb`), glbOut = join(OUT, `${name}.glb`);
  execFileSync("npx", ["gltf-transform", "optimize", glbIn, glbOut,
    "--compress", "meshopt", "--texture-compress", format, "--texture-size", "1024",
    "--simplify", "false", "--join", "false", "--palette", "false", "--instance", "false",
    "--flatten", "false", "--prune-attributes", "false"], { stdio: "inherit" });
  const atlasIn = join(BUILD, `${name}_impostor.png`);
  if (existsSync(atlasIn)) {
    await sharp(atlasIn).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(join(OUT, `${name}_impostor.webp`));
    info.impostor.file = `${name}_impostor.webp`;
  }
  info.model = `${name}.glb`;
  info.texture_format = format;
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify(info, null, 2));
  console.log(`[trees] ${name}: ${glbOut}`);
}
