import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

// Vite config for the Electron renderer (React + Tailwind v4 CSS-first).
// `root` is `src/renderer/` so index.html resolves there. `build.outDir` is
// pinned to the project-root `.vite/renderer/main_window/` directory that
// Forge's plugin-vite copies into the packaged app.
export default defineConfig({
  root: path.join(projectRoot, 'src/renderer'),
  plugins: [react(), tailwindcss()],
  build: {
    outDir: path.join(projectRoot, '.vite/renderer/main_window'),
    emptyOutDir: true,
    sourcemap: true,
  },
});
