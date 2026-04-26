import { defineConfig } from 'vite';

// Vite config for the Electron preload bundle.
// Forge plugin-vite forces `rollupOptions.output.entryFileNames: '[name].js'`,
// which overrides `lib.fileName`. We force the entry name to `preload` via
// the lib.entry object form so the emitted file is `preload.js`.
export default defineConfig({
  build: {
    sourcemap: 'inline',
    lib: {
      entry: { preload: 'src/preload/index.ts' },
      formats: ['cjs'],
    },
    rollupOptions: {
      external: ['electron'],
      output: {
        entryFileNames: 'preload.cjs',
      },
    },
  },
});
