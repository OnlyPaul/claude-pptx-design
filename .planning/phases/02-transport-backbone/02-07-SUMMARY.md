---
phase: 02-transport-backbone
plan: "07"
subsystem: main-process
tags: [integration, boot-sequence, ipc, lifecycle, electron]
dependency_graph:
  requires:
    - "02-01"  # single-instance.ts
    - "02-02"  # ipc.ts, log-sink.ts
    - "02-03"  # session-store.ts
    - "02-04"  # acp-manager.ts
    - "02-05"  # http-server.ts
    - "02-06"  # file-watcher.ts
  provides:
    - "src/main/index.ts (Phase 2 wiring — all services integrated)"
  affects:
    - "02-08"  # preload + renderer can now depend on main services being live
tech_stack:
  added: []
  patterns:
    - "Module-scope single-instance lock (D-49) — before any async work"
    - "closeServerHandler hoisted to module scope (Fix W9)"
    - "before-quit: graceful ACP shutdown + watcher stop BEFORE SIGTERM fallback (Pitfall #3)"
    - "did-finish-load gate for server:ready push (no dropped events)"
    - "getMainWebContents closure over module-scoped mainWindow (refreshes on reopen)"
key_files:
  created: []
  modified:
    - src/main/index.ts
decisions:
  - "Boot order locked to D-49/D-48/BOOT-07/D-37/D-34/D-41/D-26/D-07 exactly as RESEARCH §Pattern 3 mandates"
  - "Fix W6: sessionRelease and sessionKillDebug do NOT call stopWatcher — watcher teardown lives in acp-manager.ts onTtlExpired (TTL/exit path)"
  - "Fix B1: acquireAcpSession receives getMainWebContents at acquire-time so acp-manager stores it in the runtime"
  - "Fix W5: sessionAcquire surfaces result.reason to renderer for 'busy'/'shutting-down'/'invalid-slug'/'spawn-failed'"
  - "Fix W9: closeServerHandler closure declared at module top so pre-listen quit still cleans up"
  - "Preserved Phase 1 console.warn for resolveAndPersistPaths failure — sink may not yet be ready at that error path"
metrics:
  duration: "~15 minutes"
  completed: "2026-04-26"
  tasks_completed: 2
  tasks_total: 2
  files_changed: 1
---

# Phase 02 Plan 07: Main Process Integration Summary

Rewrote `src/main/index.ts` to wire all six Phase 2 modules in the exact boot order mandated by RESEARCH §"Pattern 3" and CONTEXT.md "Integration points". The result: `pnpm start` now boots the Phase 1 window AND a localhost HTTP server, with IPC handlers live and the before-quit sequence tearing everything down gracefully.

## Boot Sequence (10 steps)

1. `acquireSingleInstanceLock()` — synchronous, at module top before any async work (D-49). Duplicate processes call `app.quit()` and skip all init.
2. `app.whenReady()` begins.
3. `initLogSink()` — first statement inside whenReady; all subsequent `logLine()` calls have a destination (D-48).
4. `await resolveAndPersistPaths(app.getPath('userData'))` — Phase 1 BOOT-07, preserved verbatim including `console.warn` fallback.
5. `const { port, broadcast, close } = await createHttpServer({ repoRoot }).listen()` — Express 5 + ws on `127.0.0.1:0` (D-37).
6. `initSessionStore()` — slug-keyed session registry boot hook; no-op for now, placeholder for future pre-warm (D-34).
7. `configureFileWatcher({ repoRoot, broadcast, getMainWebContents })` — injects HTTP broadcast and WebContents closure into the watcher module (D-41).
8. `registerIpc(deps)` — installs all `ipcMain.handle` channels with full deps: `acpSend → sendPrompt`, `sessionAcquire → acquireAcpSession + startWatcher`, `sessionRelease → releaseAcpSession`, `sessionKillDebug → killSessionForDebug`, `port`, `getMainWebContents` (D-26).
9. `createMainWindow()` — Phase 1 D-07 webPreferences preserved exactly (sandbox, contextIsolation, no nodeIntegration).
10. `mainWindow.webContents.on('did-finish-load')` → `pushToRenderer(CHANNELS.serverReady, { port })` — renderer learns port after it has subscribed.

## Before-Quit Ordering

```
1. shutdownAllAcpSessions()   ← closes ACP child stdin (graceful path, RESEARCH §"Stdin close ≠ kill")
2. stopAllWatchers()          ← cancels pending debounce timers + closes chokidar watchers
3. terminateRegisteredChildren()  ← SIGTERM → SIGKILL fallback for any child still alive (Pitfall #1/#3)
```

Each step is wrapped in `try/catch` so a throw in shutdownAllAcpSessions never prevents terminateRegisteredChildren from running (T-02-07-01 mitigation).

## Channel Registry Confirmation

No raw string literals for IPC channel names appear in `src/main/index.ts`. The sole channel reference is `CHANNELS.serverReady` (imported from `./ipc.js`). Confirmed by: `grep -c "'server:ready'" src/main/index.ts` returns 0.

## Deviations from Plan

### Auto-applied Fixes (from Plan 07 acceptance criteria)

**1. [Rule 2 - Missing critical functionality] Fix W6: watcher not stopped on sessionRelease/sessionKillDebug**
- **Found during:** Task 1 implementation
- **Issue:** Plan 07 acceptance criteria explicitly prohibit `stopWatcher(slug)` calls from `sessionRelease` and `sessionKillDebug` handlers — the watcher must keep running during the warm-idle TTL window (Plan 04's `onTtlExpired` owns watcher teardown)
- **Fix:** Neither handler calls stopWatcher; only `stopAllWatchers()` appears in the before-quit block
- **Files modified:** src/main/index.ts

**2. [Rule 2 - Missing critical functionality] Fix B1: acquireAcpSession(slug, getMainWebContents)**
- **Found during:** Task 1 implementation
- **Issue:** `acquireAcpSession` requires `getMainWebContents` to store in the AcpSessionRuntime so the module-scope chunk push helpers work
- **Fix:** sessionAcquire deps fn calls `acquireAcpSession(slug, getMainWebContents)` with the closure
- **Files modified:** src/main/index.ts

**3. [Rule 2 - Missing critical functionality] Fix W5: result.reason forwarded to renderer**
- **Found during:** Task 1 implementation
- **Issue:** When `acquireAcpSession` returns `{ ok: false, reason }`, the reason string must reach the renderer so it can distinguish 'busy'/'shutting-down'/'invalid-slug'/'spawn-failed'
- **Fix:** sessionAcquire returns `{ ok: false, reason: result.reason }` on failure
- **Files modified:** src/main/index.ts

**4. [Rule 2 - Missing critical functionality] Fix W9: closeServerHandler hoisted to module scope**
- **Found during:** Task 1 implementation
- **Issue:** If `httpServer.listen()` throws before resolving, the HTTP server close never gets wired into before-quit; a module-scope default no-op handler plus reassignment after listen solves this
- **Fix:** `closeServerHandler` declared at module scope with no-op default; reassigned after listen resolves
- **Files modified:** src/main/index.ts

## Known Stubs

None — this is a wiring plan. The stub renderer patterns are in plans 02-03/02-08.

## Threat Flags

None. All three threats in the plan's threat model (T-02-07-01, T-02-07-02, T-02-07-03) are mitigated by the wiring:
- T-02-07-01: each before-quit step wrapped in try/catch
- T-02-07-02: all `ipcMain.handle` calls inside `registerIpc()` only; renderer has no ipcMain access
- T-02-07-03: single-instance lock at module top prevents second HTTP server launch

## Self-Check: PASSED

| Item | Status |
|------|--------|
| src/main/index.ts exists | FOUND |
| 02-07-SUMMARY.md exists | FOUND |
| commit e618ad2 present | FOUND |
| acquireSingleInstanceLock in index.ts | FOUND |
| CHANNELS.serverReady in index.ts | FOUND |
| no stopWatcher(slug) calls in index.ts | CONFIRMED |
| shutdownAllAcpSessions in index.ts | FOUND |
| terminateRegisteredChildren in index.ts | FOUND |
