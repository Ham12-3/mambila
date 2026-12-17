# Phase 1: Project setup

Set up the app in this folder:
- Vite + TypeScript + three (latest), using `three/webgpu` (WebGPURenderer) with its WebGL2 fallback.
- Add `npm run dev`, `npm run build`, and `npm run capture` (runs `node scripts/capture_views.mjs`).
- Install playwright and sharp as dev dependencies and the playwright chromium browser.
- Copy `data/` into `public/data/` with a small script (`npm run sync-data`), so the app can fetch it.
- Implement the URL conventions from CLAUDE.md: `?view=`, `?time=`, `?season=`, and `window.__SCENE_READY__`.
- For now the scene is just a grey plane, a sky colour and an FPS counter (stats-gl).

Then run `npm run capture` and show me one screenshot so we know the capture loop works.
