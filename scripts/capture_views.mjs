// Take screenshots of the running app from every viewpoint in viewpoints.json,
// and put each one side by side with its real reference photo.
// Claude Code reads captures/latest/*_compare.jpg to see how close the scene is to reality.
//
// Setup once:  npm i -D playwright sharp && npx playwright install chromium
// Run:         npm run dev   (in one terminal)
//              npm run capture [viewName ...] [--season=wet] [--time=8] [--headed] [--url=http://...]
//
// For every view it prints the renderer the app really used (window.__RENDERER__).
// Anything other than WebGPU on the Apple GPU means the capture may not look like the real app:
// it warns and exits with code 1. On this Mac, headless Chromium gets WebGPU on Metal (checked Dec 2026).
import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
// --flag=value -> { flag: "value" }, bare --flag -> { flag: "true" }
const flags = Object.fromEntries(args.filter(a => a.startsWith("--")).map(a => {
  const [k, ...rest] = a.slice(2).split("=");
  return [k, rest.length ? rest.join("=") : "true"];
}));
const only = args.filter(a => !a.startsWith("--"));
const { views } = JSON.parse(fs.readFileSync(path.join(root, "viewpoints.json"), "utf8"));
const base = flags.url || "http://localhost:5180";
const W = 1600, H = 900;

for (const name of only) {
  if (!views.some(v => v.name === name)) {
    console.error(`Unknown view "${name}". Known views: ${views.map(v => v.name).join(", ")}`);
    process.exit(1);
  }
}

// Fail fast if the dev server is not running, or if another app is on that port.
try {
  const html = await (await fetch(base)).text();
  if (!html.includes("<title>Mambilla 3D</title>")) {
    console.error(`${base} is serving a different app, not Mambilla 3D. Check the port.`);
    process.exit(1);
  }
} catch {
  console.error(`Nothing is running at ${base}. Start it first: npm run dev`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const outDir = path.join(root, "captures", stamp);
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  // Use the Mac GPU through Metal so WebGPU works and the frame looks like the real app
  args: ["--enable-unsafe-webgpu", "--enable-features=Vulkan,WebGPU", "--use-angle=metal", "--ignore-gpu-blocklist"],
  headless: flags.headed !== "true",
});
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on("pageerror", e => console.log("  page error:", e.message));

const renderers = []; // "view: kind (detail)" for NOTES.md
const notWebGPU = [];

for (const v of views) {
  if (only.length && !only.includes(v.name)) continue;
  const q = new URLSearchParams({ view: v.name });
  if (flags.season) q.set("season", flags.season);
  if (flags.time) q.set("time", flags.time);
  process.stdout.write(`- ${v.name} ... `);
  await page.goto(`${base}/?${q}`);
  try {
    await page.waitForFunction(() => window.__SCENE_READY__ === true || !!window.__SCENE_ERROR__, null, { timeout: 120000 });
  } catch {
    console.log("timed out waiting for window.__SCENE_READY__");
    continue;
  }
  const state = await page.evaluate(() => ({
    error: window.__SCENE_ERROR__, kind: window.__RENDERER__, detail: window.__RENDERER_DETAIL__, info: window.__VIEW_INFO__,
  }));
  if (state.error) {
    console.log(`scene failed to start: ${state.error}`);
    continue;
  }
  const renderer = `${state.kind ?? "unknown"} (${state.detail ?? "no detail"})`;
  const camInfo = state.info
    ? `, camera ${state.info.heightAboveDrawnGround} m above drawn ground${state.info.walking ? " (walking)" : ""}, canopy offset here ${state.info.canopyOffsetHere} m${state.info.cloudShiftM ? `, clouds shifted ${state.info.cloudShiftM} m` : ""}`
    : "";
  renderers.push(`- ${v.name}: ${renderer}${camInfo}`);
  process.stdout.write(`[${renderer}${camInfo}] `);
  if (state.kind !== "webgpu") notWebGPU.push(v.name);
  await page.waitForTimeout(1500); // let streaming textures and shadows settle
  const shot = path.join(outDir, `${v.name}.png`);
  await page.screenshot({ path: shot });

  // Side-by-side with the real photo, if one exists
  const ref = v.reference_photo && path.join(root, v.reference_photo);
  if (ref && fs.existsSync(ref)) {
    // "cover" crops a photo to fill the frame; "contain" shows all of it (used for the map-like aerial view).
    const fit = v.reference_fit === "contain" ? "contain" : "cover";
    const left = await sharp(ref).resize(W, H, { fit, background: "#d8d4c8" }).jpeg().toBuffer();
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
  "# Capture notes\n\n## Renderer and camera\n\n" + renderers.join("\n") +
  "\n\nFor each view: the 3 biggest differences from the real photo, biggest first.\n\n");
console.log(`\nDone: captures/latest/ (also kept in captures/${stamp}/)`);

if (notWebGPU.length) {
  console.warn(`\n!!! WARNING: not WebGPU on the GPU for: ${notWebGPU.join(", ")}`);
  console.warn("!!! These captures may not look like the real app. Try: npm run capture -- --headed");
  process.exitCode = 1;
}
