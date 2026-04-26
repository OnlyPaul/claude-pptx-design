import { defineConfig } from 'vite';

// Vite config for the Electron preload bundle.
export default defineConfig({
  build: {
    sourcemap: 'inline',
    lib: {
      entry: 'src/preload/index.ts',
      formats: ['cjs'],
      fileName: () => 'index.cjs',
    },
    rollupOptions: {
      external: ['electron'],
    },
  },
});
