import { defineConfig } from 'vite';

// Vite config for the Electron main process bundle.
export default defineConfig({
  build: {
    sourcemap: 'inline',
    lib: {
      entry: 'src/main/index.ts',
      formats: ['es'],
      fileName: () => 'index.mjs',
    },
    rollupOptions: {
      external: ['electron'],
    },
  },
});
