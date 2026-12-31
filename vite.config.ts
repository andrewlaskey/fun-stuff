import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from "@vitejs/plugin-vue";
import react from "@vitejs/plugin-react";

// Absolute paths, because `root` below is not the project folder
const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: 'src',
  base: '/fun-stuff/',
  plugins: [vue(), react()],
  build: {
    outDir: '../dist',
    rollupOptions: {
      input: {
        main: page('src/index.html'),
        tunnel: page('src/experiments/flashing-tunnel/index.html'),
        mellings: page('src/experiments/mellings/index.html'),
        pixi: page('src/experiments/pixi/index.html'),
        solarSystem: page('src/experiments/solar-system/index.html'),
        inBillions: page('src/experiments/in-billions/index.html'),
        planetGen: page('src/experiments/planet-gen/index.html'),
        sketchTimer: page('src/experiments/sketch-timer/index.html'),
      },
    },
  },
});
