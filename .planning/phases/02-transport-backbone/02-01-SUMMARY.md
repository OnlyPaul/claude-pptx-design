---
phase: 02-transport-backbone
plan: 01
subsystem: infra
tags: [electron, forge, vite, acp, chokidar, express, websocket, pnpm]

requires:
  - phase: 01-foundation
    provides: Electron Forge + Vite scaffold with pnpm, split tsconfigs, and CJS main bundle output
provides:
  - Phase 2 transport dependency set installed and locked
  - Main-process Vite externals for ESM, native, and dynamic-runtime packages
  - Package smoke confirmation for the unchanged Phase 1 app shell
affects: [02-transport-backbone, acp, live-reload, local-http-server, package-smoke]

tech-stack:
  added: [@agentclientprotocol/claude-agent-acp, chokidar, express, ws, zustand, zutron, @types/express, @types/ws]
  patterns: [runtime externalization for Electron main CJS bundle, ACP bin resolution through node_modules/.bin]

key-files:
  created:
    - .planning/phases/02-transport-backbone/02-01-SUMMARY.md
  modified:
    - package.json
    - pnpm-lock.yaml
    - vite.main.config.ts

key-decisions:
  - "Keep Phase 2 transport packages as runtime dependencies so Forge can package them with the app."
  - "Externalize chokidar, ws, express, ACP adapter, and Node builtins from the CJS main bundle."

patterns-established:
  - "Main-process Vite externals include both bare Node builtin names and node: builtin specifiers."
  - "ACP adapter runtime is resolved through the package bin shim rather than bundled into main.cjs."

requirements-completed: []

duration: 4min
completed: 2026-04-26
---

# Phase 02 Plan 01: Transport Dependency Foundation Summary

**Phase 2 transport dependencies are locked, and the Electron main Vite bundle now leaves ESM/native/dynamic packages to Node runtime resolution.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-04-26T17:33:04Z
- **Completed:** 2026-04-26T17:36:45Z
- **Tasks:** 3
- **Files modified:** 4

## Accomplishments

- Added the locked Phase 2 runtime set: ACP adapter, chokidar 5, Express 5, ws 8, Zustand 5, and zutron.
- Added Express/ws type packages and regenerated `pnpm-lock.yaml`.
- Extended `vite.main.config.ts` externals to cover Node builtins plus ACP, chokidar, ws, and express.
- Verified install, lint, package smoke, and raw typecheck execution.

## Task Commits

Each task was committed atomically:

1. **Task 1: Add Phase 2 deps + dev deps to package.json and run pnpm install** - `300b268` (chore)
2. **Task 2: Externalize chokidar, ws, express, ACP, and node: builtins in vite.main.config.ts** - `428eaa7` (chore)
3. **Task 3: Verify deps + externals end-to-end with typecheck, lint, and package smoke** - `c1bcaef` (test, empty verification commit)

## Files Created/Modified

- `package.json` - Declares Phase 2 transport runtime and type dependencies.
- `pnpm-lock.yaml` - Locks deterministic dependency resolution for the new package set.
- `vite.main.config.ts` - Externalizes Node builtins and Phase 2 ESM/native/dynamic packages from the CJS main bundle.
- `.planning/phases/02-transport-backbone/02-01-SUMMARY.md` - Captures execution results.

## Decisions Made

- Followed the plan's dependency pinning exactly, including installing but not wiring `zutron`.
- Used an empty `test(02-01)` commit for Task 3 because the verification task had no source-file changes.

## Deviations from Plan

None - implementation changes were executed exactly as written.

**Total deviations:** 0 auto-fixed.
**Impact on plan:** No scope expansion.

## Issues Encountered

- `rtk pnpm typecheck` returned exit code 1 while summarizing "TypeScript: No errors found." Re-running the same script through `rtk proxy pnpm typecheck` exited 0, so this was treated as an RTK filtered-wrapper issue rather than a TypeScript failure.
- `find out -type f -name 'claude-agent-acp*'` returned no filesystem matches after `pnpm package`. Per the plan, this is a warning to carry forward: Plan 04 may need explicit Forge packaging/resource handling for the ACP bin shim if packaged-app spawn requires it.

## Verification

- `rtk pnpm install` - passed.
- `node_modules/.bin/claude-agent-acp` - present and points to `../@agentclientprotocol/claude-agent-acp/dist/index.js`.
- `rtk proxy pnpm typecheck` - passed.
- `rtk pnpm lint` - passed.
- `rtk pnpm package` - passed.
- `rtk proxy find out -type f -name 'claude-agent-acp*'` - no matches; warning recorded above.

## Known Stubs

None.

## Threat Flags

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Plans 02-02 through 02-08 can import the Phase 2 packages and rely on `vite.main.config.ts` externalization for the Electron main bundle. The ACP bin exists in development `node_modules/.bin`; packaged-artifact bin copying still needs follow-up validation or mitigation before packaged ACP spawn is considered complete.

## Self-Check: PASSED

- Summary file exists.
- Task commits found: `300b268`, `428eaa7`, `c1bcaef`.
- No `.planning/STATE.md` or `.planning/ROADMAP.md` updates were made by this plan.

---
*Phase: 02-transport-backbone*
*Completed: 2026-04-26*
