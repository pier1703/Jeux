import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Build autonome : tout (JS, CSS, Three.js) est intégré dans un seul fichier dist/index.html,
// qui s'ouvre sans serveur et sans aucun appel réseau.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'] },
});
