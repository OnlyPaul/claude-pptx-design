import { defineConfig } from 'vite';
import { builtinModules } from 'node:module';

// Vite config for the Electron main process bundle.
//
// Phase 2 externalization rationale (RESEARCH.md §"Vite Main-Bundle Config"):
//   - chokidar 5 is ESM-only; bundling into a CJS main bundle triggers
//     ERR_REQUIRE_ESM at runtime (Pitfall #6).
//   - ws pulls optional native deps (bufferutil, utf-8-validate) that
//     complicate Forge's packager step when bundled.
//   - express has many dynamic require() transitive deps (e.g. mime-db)
//     that break when statically bundled.
//   - @agentclientprotocol/claude-agent-acp is consumed for types only
//     (D-28) — runtime is invoked as a child process via the .bin shim.
// Externalized deps are loaded from node_modules at runtime via Node's
// loader, which transparently handles the CJS-importing-ESM dance for
// chokidar.
export default defineConfig({
  build: {
    sourcemap: 'inline',
    lib: {
      entry: 'src/main/index.ts',
      formats: ['cjs'],
      fileName: () => 'main.cjs',
    },
    rollupOptions: {
      external: [
        'electron',
        ...builtinModules,
        ...builtinModules.map((m) => `node:${m}`),
        '@agentclientprotocol/claude-agent-acp',
        'chokidar',
        'ws',
        'express',
      ],
    },
  },
});
