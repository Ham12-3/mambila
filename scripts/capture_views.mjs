// Take screenshots of the running app from every viewpoint in viewpoints.json,
// and put each one side by side with its real reference photo.
// Claude Code reads captures/latest/*_compare.jpg to see how close the scene is to reality.
//
// Setup once:  npm i -D playwright sharp && npx playwright install chromium
// Run:         npm run dev   (in one terminal)
//              node scripts/capture_views.mjs [viewName ...] [--season=wet] [--time=8]
import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter(a => a.startsWith("--")).map(a => a.slice(2).split("=")));
const only = args.filter(a => !a.startsWith("--"));
const { views } = JSON.parse(fs.readFileSync(path.join(root, "viewpoints.json"), "utf8"));
const base = flags.url || "http://localhost:5173";
const W = 1600, H = 900;

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const outDir = path.join(root, "captures", stamp);
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  // Use the Mac GPU through Metal so WebGPU works and the frame looks like the real app
  args: ["--enable-unsafe-webgpu", "--enable-features=Vulkan,WebGPU", "--use-angle=metal", "--ignore-gpu-blocklist"],
  headless: flags.headed ? false : true,
});
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on("pageerror", e => console.log("  page error:", e.message));

for (const v of views) {
  if (only.length && !only.includes(v.name)) continue;
  const q = new URLSearchParams({ view: v.name });
  if (flags.season) q.set("season", flags.season);
  if (flags.time) q.set("time", flags.time);
  process.stdout.write(`- ${v.name} ... `);
  await page.goto(`${base}/?${q}`);
  try {
    await page.waitForFunction(() => window.__SCENE_READY__ === true, null, { timeout: 120000 });
  } catch {
    console.log("timed out waiting for window.__SCENE_READY__ (is npm run dev running?)");
    continue;
  }
  await page.waitForTimeout(1500); // let streaming textures and shadows settle
  const shot = path.join(outDir, `${v.name}.png`);
  await page.screenshot({ path: shot });

  // Side-by-side with the real photo, if one exists
  const ref = v.reference_photo && path.join(root, v.reference_photo);
  if (ref && fs.existsSync(ref)) {
    const left = await sharp(ref).resize(W, H, { fit: "cover" }).jpeg().toBuffer();
    const right = await sharp(shot).resize(W, H).jpeg().toBuffer();
    const label = (t) => Buffer.from(`<svg width="${W}" height="60"><rect width="100%" height="60" fill="black" opacity="0.6"/><text x="20" y="40" font-size="30" font-family="Helvetica" fill="white">${t}</text></svg>`);
    const sideBySide = await sharp({ create: { width: W * 2 + 10, height: H, channels: 3, background: "#fff" } })
      .composite([
        { input: left, left: 0, top: 0 }, { input: label("REAL: " + path.basename(ref)), left: 0, top: 0 },
        { input: right, left: W + 10, top: 0 }, { input: label("OURS: " + v.name), left: W + 10, top: 0 },
      ])
      .png()
      .toBuffer();
    // resize in a second step: sharp resizes before compositing inside one pipeline
    await sharp(sideBySide).resize(2400).jpeg({ quality: 85 })
      .toFile(path.join(outDir, `${v.name}_compare.jpg`));
    console.log("saved + compare");
  } else {
    console.log("saved (no reference photo yet)");
  }
}
await browser.close();

const latest = path.join(root, "captures", "latest");
fs.rmSync(latest, { recursive: true, force: true });
fs.cpSync(outDir, latest, { recursive: true });
fs.writeFileSync(path.join(latest, "NOTES.md"),
  "# Capture notes\n\nFor each view: the 3 biggest differences from the real photo, biggest first.\n\n");
console.log(`\nDone: captures/latest/ (also kept in captures/${stamp}/)`);
