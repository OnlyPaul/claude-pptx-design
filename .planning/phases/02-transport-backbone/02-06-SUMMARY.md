---
phase: 02-transport-backbone
plan: 06
subsystem: electron-main
tags: [chokidar, live-reload, websocket, ipc, debounce]

requires:
  - phase: 02-transport-backbone
    provides: Phase 2 chokidar/ws dependencies, log sink, IPC channel registry, and HTTP server broadcast API
provides:
  - Per-slug chokidar watcher scoped to output/<slug>/
  - 800 ms trailing-edge reload debounce on top of chokidar awaitWriteFinish
  - Reload fanout to both HTTP server WebSocket clients and renderer IPC viewer:reload
affects: [main-index-wiring, viewer-live-reload, renderer-zustand-reload]

tech-stack:
  added: []
  patterns:
    - Dependency-injected main-process service with configureFileWatcher(deps)
    - Per-slug watcher registry with idempotent start/stop lifecycle
    - Trailing-edge debounce for burst coalescing before broadcast

key-files:
  created:
    - src/main/file-watcher.ts
    - .planning/phases/02-transport-backbone/02-06-SUMMARY.md
  modified: []

key-decisions:
  - "Used DEBOUNCE_MS = 800 per D-42, with the LIVE-01 numerical deviation rationale logged inline."
  - "Kept chokidar ignored regexes locked to screenshots, .transcript.json(.tmp), and .bak outputs."
  - "Relayed reload events through CHANNELS.viewerReload in addition to the Plan 05 broadcast callback."

patterns-established:
  - "File watcher dependencies are injected once and then reused by startWatcher/stopWatcher."
  - "Reload payloads use repo-relative paths via path.relative(depsRef.repoRoot, filePath)."

requirements-completed: [VIEWER-02, LIVE-01]

duration: 2min
completed: 2026-04-26
---

# Phase 02 Plan 06: File Watcher Summary

**Per-slug chokidar live-reload watcher with an 800 ms burst-coalescing debounce and dual WS/IPC reload fanout**

## Performance

- **Duration:** 2 min
- **Started:** 2026-04-26T17:46:18Z
- **Completed:** 2026-04-26T17:48:03Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Added `src/main/file-watcher.ts` with `configureFileWatcher()`, `startWatcher()`, `stopWatcher()`, and `stopAllWatchers()`.
- Watches `<repoRoot>/output/<slug>/` with `ignoreInitial: true`, `awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 50 }`, and ignored regexes for screenshots, transcript dotfiles, and `.bak` files.
- Implements `DEBOUNCE_MS = 800` as a trailing-edge timer, resetting on every `add`, `change`, or `unlink` event.
- Broadcasts `{ type: 'reload', slug, path, ts }` through the Plan 05 HTTP server callback and pushes the same payload through `CHANNELS.viewerReload`.
- Validates slugs with `/^[a-z0-9][a-z0-9-]{0,127}$/` before constructing the watched path.

## Task Commits

Each task was committed atomically:

1. **Task 1: Create src/main/file-watcher.ts (D-41/D-42/D-43)** - `74d1398` (feat)
2. **Task 2: Commit Wave 2 file-watcher** - satisfied by `74d1398`; HEAD subject contains `feat(02-06):`

**Plan metadata:** this summary is committed separately.

## Files Created/Modified

- `src/main/file-watcher.ts` - Chokidar watcher service with dependency injection, slug validation, trailing-edge debounce, WS broadcast, renderer IPC relay, and per-slug teardown helpers.
- `.planning/phases/02-transport-backbone/02-06-SUMMARY.md` - Execution summary and verification record.

## Decisions Made

- Used the locked 800 ms D-42 debounce instead of LIVE-01's nominal 300-500 ms guidance, because PITFALLS section 4 prioritizes suppressing reload storms from multi-file bursts.
- Kept watcher output decoupled from `http-server.ts` by accepting a `broadcast(msg)` dependency from Plan 07 wiring.
- Used `CHANNELS.viewerReload`, not a raw `'viewer:reload'` string, for the renderer-side relay.

## Deviations from Plan

None - plan executed exactly as written.

---

**Total deviations:** 0 auto-fixed.
**Impact on plan:** No scope expansion.

## Issues Encountered

- `rtk pnpm lint` exits 0 but continues to report the pre-existing informational Biome suggestion in `src/main/http-server.ts` about `'.' + req.path`. This is outside this plan's write scope and was left unchanged.

## Verification

- Static acceptance grep suite for `DEBOUNCE_MS = 800`, D-41 chokidar options, ignored regexes, reload payload, exported lifecycle functions, `.js` IPC import, and absence of `http-server` import - passed.
- Negative scan for `from './http-server` and `usePolling: true` in `src/main/file-watcher.ts` - no matches.
- `rtk pnpm run typecheck` - passed.
- `rtk pnpm lint` - passed with the pre-existing `src/main/http-server.ts` info note described above.
- `rtk git log -1 --oneline` contains `feat(02-06):`.
- Manual smoke remains pending until Plans 07/08 wire the watcher into the running app and stub renderer.

## Known Stubs

None. The `null` assignments in `src/main/file-watcher.ts` are internal dependency/timer/path sentinels and do not flow to UI rendering.

## Threat Flags

None. The filesystem-to-main slug boundary and burst/relative-path behavior are exactly the planned surfaces in the 02-06 threat model.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Plan 07 can call `configureFileWatcher({ repoRoot, broadcast, getMainWebContents })` once during main-process boot, then call `startWatcher(slug)`, `stopWatcher(slug)`, and `stopAllWatchers()` from session lifecycle and app shutdown wiring.

## Self-Check: PASSED

- Found `src/main/file-watcher.ts`.
- Found `.planning/phases/02-transport-backbone/02-06-SUMMARY.md`.
- Found task commit `74d1398`.
- Confirmed no `.planning/STATE.md` or `.planning/ROADMAP.md` edits were made by this executor.

---
*Phase: 02-transport-backbone*
*Completed: 2026-04-26*
