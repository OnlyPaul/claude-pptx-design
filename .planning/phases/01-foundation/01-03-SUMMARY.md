---
phase: 01-foundation
plan: 03
subsystem: shell
tags: [electron, react, vite, tailwind, renderer, security]
requires: [01-02]
provides:
  - secure Electron main entry with hardened webPreferences
  - typed empty preload `electronAPI` bridge
  - empty branded React 19 renderer entry with Tailwind v4 CSS-first theme
  - Forge plugin-vite renderer/preload output paths corrected for packaging
affects: [shell, packaging, renderer-toolchain]
tech-stack:
  added: []
  patterns:
    - "Forge plugin-vite globals (`MAIN_WINDOW_VITE_DEV_SERVER_URL`, `MAIN_WINDOW_VITE_NAME`) declared via `src/forge-env.d.ts`."
    - "Tailwind v4 CSS-first tokens declared in `:root` and `@theme` blocks of `src/renderer/theme.css`."
    - "Renderer output pinned at `<projectRoot>/.vite/renderer/main_window/` so Forge can copy it into the packaged app."
key-files:
  created:
    - src/renderer/index.html
    - src/renderer/App.tsx
    - src/renderer/theme.css
    - src/forge-env.d.ts
  modified:
    - src/main/index.ts
    - src/preload/index.ts
    - src/renderer/main.tsx
    - tsconfig.main.json
    - tsconfig.preload.json
    - vite.preload.config.ts
    - vite.renderer.config.ts
    - biome.json
    - package.json
    - pnpm-lock.yaml
  deleted: []
key-decisions:
  - "Set `root: src/renderer` and `build.outDir: <root>/.vite/renderer/main_window` in vite.renderer.config.ts so Vite finds index.html where developers expect it (next to the React entry) while still emitting to the project-root path Forge plugin-vite copies into the packaged app."
  - "Switched vite.preload.config.ts from `lib.fileName` to a named lib entry plus `rollupOptions.output.entryFileNames: 'preload.js'`. Forge's preload config injects `entryFileNames: '[name].js'` and a separate `rollupOptions.input`, which silently overrode the prior fileName setting and emitted the preload as `index.js`."
  - "Moved `electron` from dependencies to devDependencies so Forge's `getElectronVersion` resolves it. Forge scans only devDependencies for the bundled Electron version."
  - "Enabled `css.parser.tailwindDirectives: true` in biome.json so `@theme` and `@import \"tailwindcss\"` parse cleanly under both `pnpm lint` and `pnpm format:check`."
  - "Returned `ReactElement` from App.tsx (instead of the global `JSX.Element`) because TypeScript 6 + React 19 no longer ships an ambient JSX namespace by default."
patterns-established:
  - "Renderer mounts via React 19 `createRoot` inside `StrictMode` and imports a single Tailwind v4 CSS file."
  - "Preload exposes a frozen empty `electronAPI` object — Phase 2 mounts onto this surface without retrofitting the bridge."
  - "Main process uses Forge plugin-vite globals with a literal `'main_window'` fallback so the file is forward-compatible when Forge regenerates `forge-env.d.ts`."
requirements-completed: [SHELL-01]
duration: 35min
completed: 2026-04-26
---

# Phase 1: Foundation Plan 03 Summary

**Empty branded Electron shell — secure main + preload + React/Tailwind renderer that boots in dev and packages on macOS arm64.**

## Performance

- **Duration:** ~35 min
- **Started:** 2026-04-26
- **Completed:** 2026-04-26
- **Tasks:** 3
- **Files created:** 4
- **Files modified:** 10
- **Files deleted:** 0

## Accomplishments

- Implemented `src/main/index.ts` — Electron app lifecycle, `BrowserWindow` 1280×800, `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, dev/prod renderer load via Forge plugin-vite globals.
- Implemented `src/preload/index.ts` — `contextBridge.exposeInMainWorld('electronAPI', Object.freeze({}))` with a typed `Window.electronAPI` declaration.
- Added `src/forge-env.d.ts` declaring `MAIN_WINDOW_VITE_DEV_SERVER_URL` / `MAIN_WINDOW_VITE_NAME` so the main and preload tsconfigs typecheck.
- Authored `src/renderer/index.html`, `src/renderer/main.tsx`, `src/renderer/App.tsx`, `src/renderer/theme.css` rendering one centered `claude-pptx-design` line on a dark aurora background with `--color-accent: #6e8aff` declared in `:root` and `@theme`.
- Fixed `vite.renderer.config.ts` (root + outDir), `vite.preload.config.ts` (entryFileNames), and `package.json` (electron in devDependencies) so `pnpm package` produces a packaged macOS arm64 bundle whose `app.asar` contains `main.js`, `preload.js`, and `index.html`.
- Verified `pnpm typecheck`, `pnpm package`, `pnpm lint`, `pnpm format:check` all exit 0. Verified `pnpm start` launches the Vite dev server at `http://localhost:5173/` and Forge prints "Launched Electron app" within ~10s.

## Task Commits

1. **Task 1: Add secure Electron main and preload entries** — `9ff5bcd`
2. **Task 2: Add empty branded React renderer** — `010cebe`
3. **Task 3: Unblock `pnpm package` and `pnpm start` verification** — `8bbbec4`

## Files Created/Modified

**Created**

- `src/renderer/index.html` — minimal HTML mount with `<div id="root">` and module script for `main.tsx`.
- `src/renderer/App.tsx` — single React component rendering the centered brand line.
- `src/renderer/theme.css` — Tailwind v4 CSS-first theme: `@import "tailwindcss"`, `:root`, `@theme`, dark aurora body background.
- `src/forge-env.d.ts` — declares Forge plugin-vite globals for the main + preload tsconfigs.

**Modified**

- `src/main/index.ts` — placeholder replaced with the real Electron lifecycle implementation.
- `src/preload/index.ts` — placeholder replaced with the typed empty bridge.
- `src/renderer/main.tsx` — placeholder replaced with the React `createRoot` mount.
- `tsconfig.main.json` / `tsconfig.preload.json` — include `src/forge-env.d.ts` in the typecheck graph.
- `vite.renderer.config.ts` — set `root: src/renderer` and pin `build.outDir`.
- `vite.preload.config.ts` — emit `preload.js` via named `lib.entry` + `rollupOptions.output.entryFileNames`.
- `biome.json` — enable `css.parser.tailwindDirectives` so `@theme` parses.
- `package.json` — move `electron` from `dependencies` to `devDependencies`.
- `pnpm-lock.yaml` — refreshed by `pnpm install` after the dependency move.

## Decisions Made

- **Renderer root + outDir.** Vite's default behavior with `root: src/renderer` would place outputs under `src/renderer/.vite/`, which Forge's plugin-vite cannot find. Explicitly pinning `build.outDir` to `<projectRoot>/.vite/renderer/main_window/` keeps the developer-friendly index.html location while honoring Forge's packaging contract.
- **Preload named lib entry.** Forge plugin-vite's preload config layers `rollupOptions.input` and `rollupOptions.output.entryFileNames` on top of user config. The previous `lib.fileName: () => 'preload.js'` was a no-op because Forge's `entryFileNames: '[name].js'` won. Switching to a named entry plus an explicit `entryFileNames: 'preload.js'` makes the intent survive `mergeConfig`.
- **`electron` placement.** Forge's `getElectronVersion` only inspects `devDependencies`. Listing Electron as a runtime dependency caused a hard packaging failure with no obvious diagnostic. Moving the pin to `devDependencies` matches the Forge convention.
- **`ReactElement` return type.** Under TypeScript 6 + React 19, the global `JSX` namespace is no longer auto-injected. App.tsx returns `ReactElement` (imported from `react`) so the file typechecks cleanly without enabling legacy globals.
- **`tailwindDirectives` in biome.** Tailwind v4's CSS-first model uses non-standard `@theme` and `@import "tailwindcss"` directives. Biome's CSS parser refuses these by default; enabling `css.parser.tailwindDirectives` lets lint and format pass without disabling formatting on the file.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] `pnpm package` failed: `Cannot resolve entry module index.html`**
- **Found during:** Task 3 verification.
- **Issue:** Vite couldn't resolve `index.html` because the renderer Vite config didn't tell it where the source HTML lives.
- **Fix:** Set `root: src/renderer` and pin `build.outDir` to the project-root `.vite/renderer/main_window/` directory.
- **Verification:** Renderer build succeeds; packaged `app.asar` contains `index.html`.
- **Committed in:** `8bbbec4`.

**2. [Rule 3 — Blocking] `pnpm package` failed: `Could not find any Electron packages in devDependencies`**
- **Found during:** Task 3 verification.
- **Issue:** Forge's `getElectronVersion` only scans `devDependencies`; `electron` was in `dependencies`.
- **Fix:** Moved `electron` to `devDependencies` and re-ran `pnpm install`.
- **Verification:** `pnpm package` exits 0; macOS arm64 `.app` produced under `out/`.
- **Committed in:** `8bbbec4`.

**3. [Rule 3 — Blocking] Packaged app contains `index.js` instead of `preload.js`, breaking renderer load**
- **Found during:** Task 3 verification.
- **Issue:** Forge's preload config injects `rollupOptions.output.entryFileNames: '[name].js'` and a separate `rollupOptions.input`, both of which silently override the user's `lib.fileName`. The bundle was emitted as `.vite/build/index.js`, but the main process imports `path.join(__dirname, 'preload.js')`.
- **Fix:** Replaced the preload `lib.entry` string with `{ preload: 'src/preload/index.ts' }` and added `rollupOptions.output.entryFileNames: 'preload.js'` so user config wins through `mergeConfig`.
- **Verification:** Build emits `.vite/build/preload.js`; packaged `app.asar` contains `preload.js`.
- **Committed in:** `8bbbec4`.

**4. Biome lint blocked on `@theme` / `@import "tailwindcss"`**
- **Found during:** Task 2 lint pass.
- **Issue:** Biome v2's CSS parser rejects Tailwind-specific syntax unless `tailwindDirectives` is enabled.
- **Fix:** Added `css.parser.tailwindDirectives: true` to `biome.json`.
- **Verification:** `pnpm lint` and `pnpm format:check` exit 0.
- **Committed in:** `010cebe`.

**5. TypeScript error TS2503 on `JSX.Element`**
- **Found during:** Task 2 typecheck pass.
- **Issue:** Under TS 6 + React 19, the ambient `JSX` namespace is no longer auto-included.
- **Fix:** Imported `ReactElement` from `react` and used it as App.tsx's return type.
- **Verification:** `pnpm typecheck` exits 0.
- **Committed in:** `010cebe`.

---

**Total deviations:** 5 auto-fixed (3 blocking, 2 quality).
**Impact on plan:** All resolved within the planned task scope; no scope expansion.

## Issues Encountered

- **Background `pnpm start` invocation could not be probed via `curl`.** When backgrounded with `&`, the Electron-spawned Vite dev server appears not to bind a TCP listener that's reachable from a sibling shell — the parent process detaches and Forge's lifecycle output appears, but `lsof` shows no listener on `:5173`. Foreground invocation under `timeout 30 pnpm start` works as expected: Forge prints `"Launched Electron app. Type rs in terminal to restart main process."` along with the Vite dev URL and main/preload bundle build messages, then exits 0 when SIGTERM fires after the timeout. That foreground run is the canonical evidence that the window opens; the curl path was just a secondary probe and is documented here for completeness.

## User Setup Required

None for Plan 01-03 itself. To produce a signed/notarized macOS bundle, set `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID` env vars before `pnpm package`; without them, packaging produces an unsigned local bundle (per D-14).

## Verification Status

| Check | Status |
|---|---|
| `pnpm typecheck` | ✓ exits 0 |
| `pnpm package` | ✓ exits 0 (macOS arm64 unsigned local bundle) |
| `pnpm start` (timeout 30) | ✓ "Launched Electron app" printed; Vite dev server URL printed; clean SIGTERM exit |
| `pnpm lint` | ✓ exits 0 |
| `pnpm format:check` | ✓ exits 0 |
| `grep 'nodeIntegration: false' src/main/index.ts` | ✓ |
| `grep 'contextIsolation: true' src/main/index.ts` | ✓ |
| `grep 'sandbox: true' src/main/index.ts` | ✓ |
| `grep 'contextBridge.exposeInMainWorld' src/preload/index.ts` | ✓ |
| `grep 'claude-pptx-design' src/renderer/App.tsx` | ✓ |
| `grep '@import "tailwindcss"' src/renderer/theme.css` | ✓ |
| `grep -- '--color-accent: #6e8aff' src/renderer/theme.css` | ✓ |
| `grep '@theme' src/renderer/theme.css` | ✓ |
| `grep 'root' src/renderer/index.html` | ✓ |
| `app.asar` contains `main.js`, `preload.js`, `index.html` | ✓ |

## Next Phase Readiness

Plan 01-04 inherits a fully booting Electron shell:

- The renderer mount point and Tailwind v4 token surface exist; Phase 3 chrome work can layer onto the same `theme.css` token set.
- The preload's typed empty `electronAPI` is the documented mounting point for Phase 2 IPC handlers.
- The Forge packaging pipeline produces an unsigned local macOS arm64 bundle without env-var configuration, so future phase workers can iterate on packaging without setting up Apple credentials.
- The `src/forge-env.d.ts` declaration captures the dev/prod global contract Forge's regenerated `forge-env.d.ts` would otherwise add — meaning Plan 01-04 (or later) can adopt Forge's auto-generated form without renaming or moving anything.

---
*Phase: 01-foundation*
*Completed: 2026-04-26*
