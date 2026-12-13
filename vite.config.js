import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5173 },
  build: {
    rollupOptions: {
      input: { main: 'index.html', character: 'character.html', dressup: 'dressup.html' },
    },
  },
});
