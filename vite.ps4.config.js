// Builds the console edition's script: three.js swapped for a small software renderer, one plain script.
// scripts/build-ps4.mjs then lowers it to ES5 and puts everything into a single ps4.html.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^three\/addons\/utils\/BufferGeometryUtils\.js$/, replacement: here('./src/ps4/bgu.js') },
      { find: /^three\/addons\/geometries\/RoundedBoxGeometry\.js$/, replacement: here('./src/ps4/rbox.js') },
      { find: /^\.\/post\.js$/, replacement: here('./src/ps4/post.js') },
      { find: /^three$/, replacement: here('./src/ps4/three-lite.js') },
    ],
  },
  publicDir: false,
  build: {
    outDir: 'build-ps4',
    emptyOutDir: true,
    target: 'es2015',
    minify: false,
    cssCodeSplit: false,
    lib: { entry: here('./src/ps4/entry.js'), name: 'BrightSide', formats: ['iife'], fileName: () => 'game.js' },
  },
});
