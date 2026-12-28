// Builds the viewer into a folder of its own, to look at without the dev server:
//   npx vite build -c dev/characters/vite.config.ts --outDir /tmp/viewer
import { defineConfig } from 'vite';

export default defineConfig({
  root: __dirname,
  base: './',
  publicDir: false,
  build: { emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
