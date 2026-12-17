// Download the CC0 ground textures from Poly Haven into public/assets/ground/ and write
// public/assets/ground/ground.json, which the app reads.
//
// Run:  node scripts/fetch_ground_textures.mjs
// To swap a texture: change its Poly Haven id below, run again, and update ASSET_LICENSES.md.
//
// The app tints every texture to the satellite colour at its spot, so only each texture's
// variation matters, not its own colour. That is why the manifest stores each texture's mean
// colour: the shader divides by it.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const outDir = path.join(root, "public", "assets", "ground");
const UA = { "User-Agent": "mambilla-3d-texture-fetch" };

/** Land-cover material -> Poly Haven texture id. */
const MATERIALS = {
  grass: "grass_ground",                // dry, dead grass over dirt (grass, shrub, wetland)
  forest: "forest_leaves_03",           // dry broadleaf leaf litter
  bare: "red_laterite_soil_stones",     // red laterite with stones (bare ground, built-up)
  farm: "farm_soil",                    // ploughed soil
  burnt: "burned_ground_01",            // ash and charred stubble (grass where data/satellite/nbr.png says burnt)
};

const getJson = async (url) => {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};
const getBuffer = async (url) => {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};
const srgbToLinear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };

fs.mkdirSync(outDir, { recursive: true });
const manifest = { source: "Poly Haven (CC0)", materials: {} };

for (const [name, id] of Object.entries(MATERIALS)) {
  process.stdout.write(`${name}: ${id} ... `);
  const [files, info] = await Promise.all([
    getJson(`https://api.polyhaven.com/files/${id}`),
    getJson(`https://api.polyhaven.com/info/${id}`),
  ]);
  const diffUrl = files.Diffuse["2k"].jpg.url;
  const norUrl = files.nor_gl["1k"].jpg.url;
  const [diff, nor] = await Promise.all([getBuffer(diffUrl), getBuffer(norUrl)]);

  const diffFile = `${id}_diff_2k.jpg`, norFile = `${id}_nor_gl_1k.jpg`;
  await sharp(diff).jpeg({ quality: 85, mozjpeg: true }).toFile(path.join(outDir, diffFile));
  fs.writeFileSync(path.join(outDir, norFile), nor);

  // Mean colour in linear light, from a small copy.
  const { data, info: px } = await sharp(diff).resize(256, 256).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const mean = [0, 0, 0];
  for (let i = 0; i < data.length; i += px.channels) for (let c = 0; c < 3; c++) mean[c] += srgbToLinear(data[i + c]);
  const n = data.length / px.channels;

  manifest.materials[name] = {
    id,
    url: `https://polyhaven.com/a/${id}`,
    authors: Object.keys(info.authors ?? {}),
    // Poly Haven gives the real size in millimetres.
    tile_m: +(info.dimensions[0] / 1000).toFixed(2),
    diffuse: diffFile,
    normal: norFile,
    mean_linear: mean.map((v) => +(v / n).toFixed(5)),
  };
  console.log(`ok (${manifest.materials[name].tile_m} m tile, by ${manifest.materials[name].authors.join(", ")})`);
}

fs.writeFileSync(path.join(outDir, "ground.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Wrote ${path.relative(root, outDir)}/ground.json`);
