# Phase 1: Project setup

Set up the app in this folder:
- Vite + TypeScript + three (latest), using `three/webgpu` (WebGPURenderer) with its WebGL2 fallback.
- Add `npm run dev`, `npm run build`, and `npm run capture` (runs `node scripts/capture_views.mjs`).
- Install playwright and sharp as dev dependencies and the playwright chromium browser.
- Copy `data/` into `public/data/` with a small script (`npm run sync-data`), so the app can fetch it.
- Implement the URL conventions from CLAUDE.md: `?view=`, `?time=`, `?season=`, and `window.__SCENE_READY__`.
- For now the scene is just a grey plane, a sky colour and an FPS counter (stats-gl).
- Log which renderer is really in use and set `window.__RENDERER__` to it (`webgpu`, `webgl2`, or the GPU adapter name if it is a software one).
  Make `scripts/capture_views.mjs` print it for each view and warn loudly if it is not WebGPU on the Apple GPU.
  Headless Chrome on a Mac can quietly fall back to WebGL2 or software drawing, and then captures would not look like the real app.
  If headless cannot get WebGPU, make `--headed` the default for `npm run capture`.

Then run `npm run capture` and show me one screenshot and the renderer it used, so we know the capture loop works.
