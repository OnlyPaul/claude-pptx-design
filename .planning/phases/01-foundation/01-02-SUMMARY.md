---
phase: 01-foundation
plan: 02
subsystem: shell
tags: [electron, forge, vite, react, tailwind, typescript, biome, pnpm]
requires: [01-01]
provides:
  - root pnpm-managed Electron Forge + Vite project scaffold
  - strict TypeScript configs for main, preload, and renderer
  - macOS hardened-runtime entitlements and env-gated signing config
  - biome lint/format wired as the sole code-quality tool
affects: [shell, packaging, renderer-toolchain]
tech-stack:
  added: [pnpm, electron, react, react-dom, tailwindcss, vite, typescript, "@electron-forge/cli", "@electron-forge/plugin-vite", "@electron-forge/maker-dmg", "@electron-forge/maker-zip", "@electron-forge/maker-squirrel", "@tailwindcss/vite", "@vitejs/plugin-react", "@biomejs/biome", "@electron/notarize", "@electron/osx-sign", "electron-devtools-installer"]
  patterns: [pnpm hoisted node_modules for Electron native deps, Vite multi-entry build via Forge plugin, env-gated osxSign/osxNotarize]
key-files:
  created:
    - .npmrc
    - pnpm-lock.yaml
    - forge.config.ts
    - vite.main.config.ts
    - vite.preload.config.ts
    - vite.renderer.config.ts
    - tsconfig.base.json
    - tsconfig.main.json
    - tsconfig.preload.json
    - tsconfig.renderer.json
    - build/entitlements.mac.plist
    - biome.json
    - src/main/index.ts
    - src/preload/index.ts
    - src/renderer/main.tsx
  modified:
    - package.json
    - scripts/export_pptx.mjs
  deleted:
    - package-lock.json
key-decisions:
  - "Pinned packageManager to pnpm@9.15.0 even though pnpm 10.30 is the local toolchain — D-23 says pnpm 9 line, and Corepack will activate the pinned version on machines that have it enabled."
  - "Added @vitejs/plugin-react to devDependencies in Task 2 (per plan guidance) so the renderer config can process .tsx files with fast refresh."
  - "Set packageJSON.main to .vite/build/main.js and emit main.js / preload.js in CommonJS from the Vite configs — the convention Forge's plugin-vite expects."
  - "Biome formatter normalized scripts/export_pptx.mjs (existing Phase 0 file) because it sits inside the configured includes glob (scripts/**/*.mjs); the change is whitespace-only."
patterns-established:
  - "Strict TypeScript everywhere: noUncheckedIndexedAccess + exactOptionalPropertyTypes + strict in tsconfig.base.json."
  - "Three sibling Vite configs (main / preload / renderer) coordinated by forge.config.ts; renderer is the only one that loads Tailwind v4 + React plugins."
  - "Apple signing/notarization is env-gated — packaging works locally without credentials and emits a console warning."
requirements-completed: [SHELL-01]
duration: 38min
completed: 2026-04-26
---

# Phase 1: Foundation Plan 02 Summary

**Root Electron Forge + Vite + React + TypeScript + Tailwind v4 scaffold under pnpm with biome as the sole linter/formatter.**

## Performance

- **Duration:** ~38 min
- **Started:** 2026-04-26
- **Completed:** 2026-04-26
- **Tasks:** 3 (plus one follow-up fix commit for Forge main entry)
- **Files created:** 15
- **Files modified:** 2 (package.json, scripts/export_pptx.mjs)
- **Files deleted:** 1 (package-lock.json)

## Accomplishments

- Switched the project from npm to pnpm; deleted package-lock.json and committed pnpm-lock.yaml.
- Added .npmrc with `node-linker=hoisted` and public-hoist patterns for `*electron*`, `*@electron-forge/*`, `*vite*`, `*@vitejs/*` so Forge resolves Electron and native deps under pnpm.
- Pinned packageManager to `pnpm@9.15.0`.
- Installed only Phase-1 SHELL-01 deps (electron 41, react 19, react-dom 19, tailwindcss 4, plus Forge/Vite/TS/biome dev toolchain). Phase-2 transport deps (`@agentclientprotocol/claude-agent-acp`, `chokidar`, `ws`, `express`, `zustand`, `zutron`, `update-electron-app`) are NOT installed.
- Authored forge.config.ts wiring `@electron-forge/plugin-vite` to three Vite entries (main, preload, renderer/`main_window`) plus DMG, ZIP, and Squirrel makers. macOS signing/notarization is gated on `APPLE_ID` + `APPLE_APP_SPECIFIC_PASSWORD` + `APPLE_TEAM_ID`.
- Authored three strict tsconfigs extending tsconfig.base.json — main and preload are Node + Electron flavored; renderer is DOM + React (`jsx: react-jsx`).
- Added `build/entitlements.mac.plist` with `com.apple.security.cs.allow-unsigned-executable-memory` and `com.apple.security.cs.disable-library-validation` (required when child processes spawn in Phase 2).
- Added biome.json (v2.4.13 schema) with recommended linter, 2-space / 100-col formatter, single quotes, trailing commas, semicolons. Added `lint`, `format`, `format:check` scripts.
- Added scaffold placeholders in `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/main.tsx` so all three tsconfigs typecheck cleanly. Plan 01-03 will overwrite them.

## Task Commits

1. **Task 1: Switch to pnpm and install the Forge Vite toolchain** — `857328c`
2. **Task 2: Add Forge, Vite, TypeScript, and signing config** — `4d423b7`
3. **Task 3: Configure biome lint/format** — `4f2bf89`
4. **Follow-up: fix Forge main entry path and bundle filenames** — `29afcd5`

## Files Created/Modified

**Created**

- `.npmrc` — pnpm config (node-linker=hoisted + public-hoist patterns).
- `pnpm-lock.yaml` — generated by `pnpm install`.
- `forge.config.ts` — Electron Forge + Vite plugin + makers + env-gated signing.
- `vite.main.config.ts` — main process Vite bundle (CJS, `main.js`).
- `vite.preload.config.ts` — preload Vite bundle (CJS, `preload.js`).
- `vite.renderer.config.ts` — renderer Vite bundle (React + Tailwind v4).
- `tsconfig.base.json` — shared strict TypeScript options.
- `tsconfig.main.json` — Node + Electron typings, ES2022 lib.
- `tsconfig.preload.json` — Node + Electron + DOM lib.
- `tsconfig.renderer.json` — DOM + React-jsx + Vite client typings.
- `build/entitlements.mac.plist` — macOS hardened-runtime entitlements.
- `biome.json` — Biome v2 config (lint + format + scoped includes).
- `src/main/index.ts` — scaffold placeholder (Plan 01-03 implements).
- `src/preload/index.ts` — scaffold placeholder (Plan 01-03 implements).
- `src/renderer/main.tsx` — scaffold placeholder (Plan 01-03 implements).

**Modified**

- `package.json` — added `packageManager: pnpm@9.15.0`, `main: .vite/build/main.js`, scripts (`start`, `package`, `make`, `typecheck`, `lint`, `format`, `format:check`), all SHELL-01 dependencies.
- `scripts/export_pptx.mjs` — Biome formatter normalization (whitespace-only).

**Deleted**

- `package-lock.json` — replaced by `pnpm-lock.yaml`.

## Decisions Made

- **packageManager pin = pnpm@9.15.0**: Plan 01-CONTEXT.md D-23 specifies the pnpm 9 line. Corepack activation on developer machines respects this pin; locally pnpm 10.30 still drives the install with no warnings.
- **Added @vitejs/plugin-react in Task 2**: required by the renderer Vite config to process .tsx and provide fast refresh under React 19. Plan guidance explicitly permits this.
- **Vite main bundle is CJS, not ESM**: Electron's main process bootstraps as CommonJS by default and the Vite plugin's expected output convention is `.vite/build/main.js`. Setting CJS keeps that contract.
- **Biome `files.includes` uses bare folder patterns** (e.g. `!**/design`) instead of trailing `/**` after lint flagged the pattern as deprecated since Biome 2.2.0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] electron-forge package failed: `packageJSON.main must be set to a valid entry point`**
- **Found during:** plan-level `pnpm package` verification.
- **Issue:** Forge requires `package.json` `main` to point at the built main bundle.
- **Fix:** Added `"main": ".vite/build/main.js"` to package.json and standardized vite.main.config.ts (`main.js`, CJS) and vite.preload.config.ts (`preload.js`, CJS).
- **Verification:** Forge advances past the system check and into the prePackage hook (now blocked by deviation #1 below).
- **Committed in:** `29afcd5`.

**2. Biome `files.includes` lint warning (`useBiomeIgnoreFolder`) on initial config**
- **Found during:** Task 3 verification (`pnpm lint`).
- **Issue:** Biome 2.2.0+ deprecates trailing `/**` in folder ignore patterns.
- **Fix:** Replaced `!**/design/**`-style entries with bare `!**/design` patterns.
- **Verification:** `pnpm lint` and `pnpm format:check` exit 0 with zero warnings.
- **Committed in:** `4f2bf89`.

### Open Deviation (BLOCKING the plan-level `pnpm package` verification)

**`pnpm package` cannot complete in Plan 01-02 alone — requires `src/renderer/index.html` from Plan 01-03.**
- **Found during:** plan-level `pnpm package` verification.
- **Issue:** After resolving the `main` entry, Forge's plugin-vite renderer build fails with:
  ```
  [UNRESOLVED_ENTRY] Error: Cannot resolve entry module index.html.
  ```
  Vite's renderer build requires an `index.html` entry. The plan task-specific guidance for Task 2 explicitly says:
  > "Do NOT add the renderer index.html or theme.css here — that's 01-03's job."
- **Status:** Cannot be resolved within Plan 01-02 without violating the task scope. The plan's frontmatter `must_haves.truths` includes `pnpm package` producing artifacts, but this is unsatisfiable until Plan 01-03 lands `src/renderer/index.html`.
- **Recommendation:** treat the `pnpm package` verification line as **deferred to Plan 01-03**. All other Plan 01-02 verifications pass.

---

**Total deviations:** 2 auto-fixed, 1 open (deferred to Plan 01-03 by design).

## Issues Encountered

- **`pnpm package` blocked on missing `src/renderer/index.html`** — see open deviation above. The plan's verification list assumes the renderer entry exists, but Plan 01-02's task scope explicitly defers it to Plan 01-03. All other verifications pass.
- **`pnpm format --write` accidentally double-passes `--write`** — pnpm forwards extra args to the script. Worked around by running `pnpm exec biome format --write` directly when needed; the npm-style `pnpm format <file>` invocation has the documented pnpm caveat. The `format:check` script (`biome format`) does not have this issue.
- Native `gyp` builds for `fs-xattr` and `macos-alias` (transitive deps of `@electron-forge/maker-dmg`) compiled successfully on Apple Silicon with the bundled Node 25.9.0 headers.

## User Setup Required

None for Plan 01-02 itself. To exercise `pnpm package` end-to-end on a signed bundle, the developer needs to set `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID` env vars; without them, packaging produces an unsigned local bundle.

## Verification Status

| Check | Status |
|---|---|
| `pnpm install` | ✓ exits 0 |
| `package-lock.json` absent | ✓ |
| `.npmrc` contains `node-linker=hoisted` | ✓ |
| `pnpm typecheck` | ✓ exits 0 |
| `pnpm lint` | ✓ exits 0 |
| `pnpm format:check` | ✓ exits 0 |
| Forbidden Phase-2 deps absent | ✓ |
| `pnpm package` | ✗ blocked by missing `src/renderer/index.html` (deferred to Plan 01-03) |

## Next Phase Readiness

Plan 01-03 can now:
- Overwrite `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/main.tsx` with the empty branded window implementation.
- Add `src/renderer/index.html` and `src/renderer/theme.css` (the Tailwind v4 token file with `--color-accent: #6e8aff`).
- Re-run `pnpm package` to validate end-to-end packaging.

The Forge / Vite / TS / Tailwind / biome plumbing is in place; Plan 01-03 only needs to author the renderer surface that proves the stack renders.

---
*Phase: 01-foundation*
*Completed: 2026-04-26*
