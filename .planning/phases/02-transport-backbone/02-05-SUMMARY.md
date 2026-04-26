---
phase: 02-transport-backbone
plan: 05
subsystem: electron-main
tags: [express, ws, localhost, live-reload, csp]

requires:
  - phase: 02-transport-backbone
    provides: Phase 2 dependencies from Plan 01 and log sink from Plan 02
provides:
  - Localhost-only Express static server rooted at output/
  - Shared-port ws live-reload endpoint at /__live
  - createHttpServer({ repoRoot }).listen() handle with port, broadcast, and close
affects: [file-watcher, main-index-wiring, viewer-live-reload]

tech-stack:
  added: []
  patterns:
    - Express 5 static server wrapped in node:http
    - WebSocketServer({ noServer: true }) with manual upgrade filtering
    - Path containment guard before express.static

key-files:
  created:
    - src/main/http-server.ts
    - .planning/phases/02-transport-backbone/02-05-SUMMARY.md
  modified: []

key-decisions:
  - "Used WebSocketServer({ noServer: true }) so only /__live upgrades are accepted on the shared HTTP port."
  - "Preserved the planned path.resolve(outputRoot, '.' + req.path) guard despite Biome's optional template-literal info because the exact anchor expression is a Phase 2 requirement."
  - "Verified TypeScript with rtk pnpm run typecheck and rtk proxy pnpm typecheck because rtk pnpm typecheck still reports no TypeScript errors but exits nonzero."

patterns-established:
  - "Local viewer assets are served from path.join(repoRoot, 'output') with dotfiles denied and a containment guard before static middleware."
  - "Live-reload broadcasts stringify non-string payloads and fan out only to OPEN ws clients."

requirements-completed: [VIEWER-01]

duration: 10min
completed: 2026-04-26
---

# Phase 02 Plan 05: Local HTTP Server Summary

**Localhost-only Express file server with a same-port /__live WebSocket broadcast channel for deck live reload**

## Performance

- **Duration:** 10 min
- **Started:** 2026-04-26T17:33:00Z
- **Completed:** 2026-04-26T17:42:45Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Added `createHttpServer({ repoRoot })` in `src/main/http-server.ts`.
- The server binds with `server.listen(0, '127.0.0.1', ...)` and resolves the OS-assigned port from `server.address()`.
- Static files are served from `<repoRoot>/output/` using `express.static` with `dotfiles: 'deny'`, `etag: true`, and `maxAge: 0`.
- Added a pre-static traversal guard using `path.resolve(outputRoot, '.' + req.path)` and `startsWith(outputRoot + path.sep)`, returning 403 on escape attempts.
- Added `WebSocketServer({ noServer: true })` with upgrade filtering for `WS_PATH = '/__live'`; all other upgrade paths receive `HTTP/1.1 404 Not Found` and socket close.
- Added heartbeat cleanup with a 30,000 ms ping interval and `ws.terminate()` for missed pongs.

## Exported Surface

- `createHttpServer(opts: { repoRoot: string })`
- `listen(): Promise<HttpServerHandle>`
- `HttpServerHandle.port: number`
- `HttpServerHandle.broadcast(msg: unknown): void`
- `HttpServerHandle.close(): Promise<void>`

Plan 06 can pass file watcher reload events to `broadcast()`. Plan 07 can call `await server.listen()` and publish the returned `port` through `server:ready`.

## CSP and WebSocket Constants

- `WS_PATH = '/__live'`
- CSP literal:

```text
default-src 'self' 'unsafe-inline' 'unsafe-eval'; font-src 'self' https://fonts.gstatic.com https://fonts.googleapis.com https://api.fontshare.com data:; img-src 'self' data: blob:; connect-src 'self' ws://127.0.0.1:*
```

## Task Commits

Each task was committed atomically:

1. **Task 1: Create src/main/http-server.ts with Express 5 + ws 8 sharing one port** - `72b4a5c` (feat)
2. **Task 2: Commit Wave 2 HTTP server module** - satisfied by `72b4a5c`; HEAD subject contains `feat(02-05):`

**Plan metadata:** committed separately.

## Files Created/Modified

- `src/main/http-server.ts` - Localhost HTTP static server and `/__live` WebSocket broadcast endpoint.
- `.planning/phases/02-transport-backbone/02-05-SUMMARY.md` - Execution summary and verification record.

## Decisions Made

- Followed the plan's `noServer: true` WebSocket attach pattern rather than the older D-37 shorthand, so the server can reject non-`/__live` upgrade paths.
- Kept `'.' + req.path` exactly as planned for the traversal anchor. Biome reports an optional `useTemplate` info, but the lint command exits 0 and the literal expression is part of the acceptance criteria.
- Did not add CORS middleware or viewer injection; same-origin viewer wiring remains owned by later plans.

## Deviations from Plan

### Verification Deviations

**1. RTK filtered typecheck command returns a false nonzero**
- **Found during:** Task 1 acceptance verification
- **Issue:** `rtk pnpm typecheck` exits 1 while printing `TypeScript: No errors found`, matching the wrapper issue already documented by Plans 01 and 02.
- **Fix:** No source fix was needed. Verification used `rtk pnpm run typecheck` and `rtk proxy pnpm typecheck`, both of which exited 0.
- **Files modified:** None
- **Verification:** `rtk pnpm run typecheck` exits 0; `rtk proxy pnpm typecheck` exits 0.
- **Committed in:** `72b4a5c`

---

**Total deviations:** 1 verification substitution, 0 source auto-fixes.
**Impact on plan:** Source implementation followed the planned API, security mitigations, and scope.

## Issues Encountered

- `rtk pnpm lint` exits 0 but reports one informational Biome suggestion to replace `'.' + req.path` with a template literal. The planned expression was kept because acceptance criteria explicitly check for it.
- `rtk pnpm typecheck` retains the known filtered-wrapper false nonzero; raw/proxy typecheck passes.

## Verification

- Static acceptance grep suite for bind host, `WS_PATH`, `noServer`, path guard, CSP, MIME, upgrade rejection, export, broadcast, and `.js` log-sink import - passed.
- `rtk pnpm run typecheck` - passed.
- `rtk proxy pnpm typecheck` - passed.
- `rtk pnpm lint` - passed with one informational `useTemplate` note.
- `rtk git log -1 --oneline | grep -q "02-05"` - passed.
- Post-Plan 07 manual smoke remains pending by plan design.

## Known Stubs

None.

## Threat Flags

None. The new HTTP and WebSocket trust boundaries are exactly the planned surfaces in the 02-05 threat model.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Plan 06 can import `createHttpServer` from `./http-server.js` and wire reload events through `broadcast()`. Plan 07 can call `listen()` to obtain the localhost port for `server:ready`.

## Self-Check: PASSED

- Found `src/main/http-server.ts`.
- Found `.planning/phases/02-transport-backbone/02-05-SUMMARY.md`.
- Found task commit `72b4a5c`.
- Confirmed no `.planning/ROADMAP.md` changes from this plan; pre-existing `.planning/STATE.md` modification was left untouched.

---
*Phase: 02-transport-backbone*
*Completed: 2026-04-26*
