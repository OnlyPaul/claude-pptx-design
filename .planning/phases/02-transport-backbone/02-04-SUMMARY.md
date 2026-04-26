---
phase: 02-transport-backbone
plan: 04
subsystem: electron-main
tags: [acp, json-rpc, ndjson, child-process, session-lifecycle]

requires:
  - phase: 02-transport-backbone
    provides: Phase 2 dependencies, log/ipc foundations, session activity state, and file watcher lifecycle hooks
provides:
  - NDJSON bridge for claude-agent-acp with readline framing and 4 KB stderr tail
  - Per-session 256-cap outbound queue with drop-oldest non-essential policy
  - ACP lifecycle manager for initialize, session/new, session/prompt, cancel, crash retry, and idle-aware TTL shutdown
affects: [main-index-wiring, preload-ipc, renderer-acp-store, session-lifecycle]

tech-stack:
  added: []
  patterns:
    - Readline-based JSON-RPC over NDJSON bridge for child stdio
    - Per-slug ACP runtime map with request correlator and crash-window tracking
    - Typed IPC fanout through CHANNELS and pushToRenderer

key-files:
  created:
    - src/main/acp-bridge.ts
    - src/main/acp-manager.ts
    - .planning/phases/02-transport-backbone/02-04-SUMMARY.md
  modified: []

key-decisions:
  - "Kept ACP runtime invocation vanilla: fixed node_modules/.bin/claude-agent-acp path, repo-root cwd, no args, no shell, no config overrides."
  - "Deferred auto-replay after crash until Phase 4 because Phase 2 has no deck-context handoff yet."
  - "Stored crash timestamps outside individual runtimes so the second crash within 30 seconds is still detected after respawn."

patterns-established:
  - "Bridge layer owns only stdio framing, stderr tailing, and queue mechanics; manager owns lifecycle policy."
  - "Auth-not-configured is classified from stderr before retry policy runs, avoiding auth failures becoming crash loops."
  - "TTL teardown sets wantsShutdown first, waits for isIdle(), then closes stdin and stops the watcher."

requirements-completed: [ACP-01, ACP-02, ACP-03, ACP-04, ACP-05, ACP-06]

duration: 7min
completed: 2026-04-26
---

# Phase 02 Plan 04: ACP Child Bridge and Manager Summary

**ACP stdio transport with bounded streaming fanout, typed crash/auth errors, and idle-aware per-deck session shutdown**

## Performance

- **Duration:** 7 min
- **Started:** 2026-04-26T17:50:22Z
- **Completed:** 2026-04-26T17:57:27Z
- **Tasks:** 3
- **Files modified:** 3

## Accomplishments

- Added `src/main/acp-bridge.ts` with `spawnAcpBridge()`, `RpcEnvelope`, `QUEUE_CAPACITY = 256`, and `BoundedQueue<T>`.
- Added `src/main/acp-manager.ts` with `acquireAcpSession`, `releaseAcpSession`, `sendPrompt`, `killSessionForDebug`, and `shutdownAllAcpSessions`.
- Implemented constants required by the plan: 256 queue cap, 30s crash retry window, 10s POSIX / 15s Windows spawn watchdog, 250 ms shutdown poll, 30s heartbeat warning, and 2s graceful close escalation after idle.
- Implemented Pitfall #7 mitigation: stderr auth checks run before crash retry, emitting `auth-not-configured` without respawn.

## Task Commits

Each implementation task was committed atomically:

1. **Task 1: Create ACP NDJSON bridge** - `76cec64` (feat)
2. **Task 2: Create ACP lifecycle manager** - `5ebc62e` (feat)
3. **Task 3: Commit Wave 2 ACP layer** - satisfied by the two task-level commits above; HEAD subject contains `feat(02-04):`

**Plan metadata:** committed separately after this summary.

## Files Created/Modified

- `src/main/acp-bridge.ts` - Child-process stdio bridge using `readline.createInterface`, NDJSON writes, stderr tail capture, and bounded queue export.
- `src/main/acp-manager.ts` - Per-deck ACP runtime owner, JSON-RPC correlator, IPC chunk/error/crash fanout, retry/auth classification, and idle-aware TTL teardown.
- `.planning/phases/02-transport-backbone/02-04-SUMMARY.md` - Execution summary and verification record.

## Decisions Made

- Used a module-level `crashTimesBySlug` map so crash-loop detection survives first-crash respawn.
- Added a terminal-failure marker for spawn timeout/spawn-failed exits so those typed errors do not fall through into the D-32 crash-respawn branch.
- Kept permission requests auto-cancelled for Phase 2, matching the stub policy until Phase 4 introduces UI.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Preserved crash-loop history across respawn**
- **Found during:** Task 2 (Create ACP lifecycle manager)
- **Issue:** Storing crash timestamps only on the per-child runtime would reset the count after first-crash respawn, so a second crash within 30 seconds would not emit `crash-loop`.
- **Fix:** Added a module-level `crashTimesBySlug` map and reattached recent timestamps to each new runtime.
- **Files modified:** `src/main/acp-manager.ts`
- **Verification:** Typecheck passed; static acceptance confirmed `crashTimes`, `RETRY_WINDOW_MS = 30_000`, and `'crash-loop'` handling are present.
- **Committed in:** `5ebc62e`

**2. [Rule 1 - Bug] Prevented timeout/spawn-failed exits from being retried as crashes**
- **Found during:** Task 2 (Create ACP lifecycle manager)
- **Issue:** The spawn watchdog could emit `timeout`, kill the child, and then the subsequent exit path could classify the same failure as a crash and respawn.
- **Fix:** Added `terminalFailureSlugs` to short-circuit `handleExit()` after timeout or spawn-failed classification, and rejected pending JSON-RPC requests on terminal child exits.
- **Files modified:** `src/main/acp-manager.ts`
- **Verification:** `rtk pnpm run typecheck` and `rtk pnpm lint` passed.
- **Committed in:** `5ebc62e`

---

**Total deviations:** 2 auto-fixed (2 bugs).
**Impact on plan:** Both fixes preserve the plan's required D-31/D-32 behavior without adding new architecture or scope.

## Issues Encountered

- `rtk pnpm typecheck` returned exit code 1 while reporting `TypeScript: No errors found`, matching the RTK wrapper quirk already documented by earlier Phase 2 summaries. Verification used `rtk pnpm run typecheck` and `rtk proxy pnpm typecheck`, both of which exited 0.
- `rtk pnpm lint` exits 0 with the pre-existing informational Biome note in `src/main/http-server.ts` about string concatenation. It is outside this plan's write scope and was left unchanged.

## Verification

- Static acceptance grep suite for both new files - passed.
- `rtk pnpm run typecheck` - passed.
- `rtk proxy pnpm typecheck` - passed.
- `rtk pnpm lint` - passed with the pre-existing `src/main/http-server.ts` info note described above.
- `rtk proxy bash -lc 'git log -1 --oneline | grep -q "02-04"'` - passed.

## Known Stubs

None. The scan hits in `src/main/acp-bridge.ts` and `src/main/acp-manager.ts` are internal queue initialization and internal null sentinel checks; they do not flow to UI rendering.

## Threat Flags

None. The new stdout, stderr, renderer slug, process-spawn, and IPC surfaces are the planned threat-model surfaces for 02-04 and were mitigated in implementation.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Plan 07 can wire `acquireAcpSession`, `releaseAcpSession`, `sendPrompt`, `killSessionForDebug`, and `shutdownAllAcpSessions` into the main-process handler bag. Plan 08 can subscribe to `CHANNELS.acpChunk`, `CHANNELS.acpError`, and `CHANNELS.acpCrash`.

## Self-Check: PASSED

- Found `src/main/acp-bridge.ts`.
- Found `src/main/acp-manager.ts`.
- Found `.planning/phases/02-transport-backbone/02-04-SUMMARY.md`.
- Found task commits `76cec64` and `5ebc62e`.
- Confirmed no `.planning/STATE.md` or `.planning/ROADMAP.md` edits were made by this executor.

---
*Phase: 02-transport-backbone*
*Completed: 2026-04-26*
