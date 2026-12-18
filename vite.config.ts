import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 5180, strictPort: true },
  // Relative paths: the built app runs from any folder of any static server (phase 9).
  base: "./",
  build: { target: "es2022" },
});
