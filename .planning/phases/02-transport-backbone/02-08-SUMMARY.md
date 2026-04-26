---
phase: 02-transport-backbone
plan: 08
subsystem: electron-preload-renderer
tags: [preload, contextBridge, zustand, ipc, stub-ui, slide-index, acp-stream]

requires:
  - phase: 02-transport-backbone
    provides: IPC channel registry (CHANNELS in ipc.ts), ACP manager (acp-manager.ts), HTTP server broadcast, file watcher viewer:reload events, session lifecycle handlers

provides:
  - Typed electronAPI contextBridge surface — Pattern A invokes + Pattern B push-unsubscribe helpers
  - useViewerStore — slideIndexBySlug + currentPort + setSlideIndex/getSlideIndex/setPort
  - useAcpStore — streamLogBySlug bounded-500 + lastTurnEndBySlug + appendChunk/appendError/appendCrash/appendSystem/clear
  - Three-section PHASE-2-STUB App.tsx exposing SC#1–SC#5 through AcpTestSection, ViewerTestSection, SessionTestSection

affects: [phase-3-shell, phase-4-streaming, renderer-acp-store, renderer-viewer-store, preload-surface]

tech-stack:
  added: []
  patterns:
    - Pattern A (ipcRenderer.invoke) + Pattern B (ipcRenderer.on with per-channel unsubscribe) in preload
    - Zustand create() store with set()/get() for slide-index and ACP stream log
    - Origin-checked postMessage with cache-bust query string for iframe src on viewer:reload
    - import.meta.env.DEV gate for debug-only IPC surface in renderer

key-files:
  created:
    - src/renderer/store/viewer-store.ts
    - src/renderer/store/acp-store.ts
    - .planning/phases/02-transport-backbone/02-08-SUMMARY.md
  modified:
    - src/preload/index.ts
    - src/renderer/App.tsx

key-decisions:
  - "Preload duplicates CHANNELS strings as literals per the documented exception in PATTERNS §'Single-Source Channel Registry' — preload owns the renderer-facing boundary."
  - "acp-store import of types from ../../preload/index.js is type-only — the .js extension follows the ESM-with-extension convention and resolves at compile time only."
  - "Bounded to 500 log entries per slug; pushBounded uses slice(-(MAX-1)) so the most recent entries are always retained when the cap is exceeded."

patterns-established:
  - "Pattern B unsubscribe: on<T>() wraps ipcRenderer.on with a named closure, returns () => ipcRenderer.off(channel, wrapped); the returned function is always stored and called in useEffect cleanup."
  - "slideIndexChanged listener origin-checks against http://127.0.0.1:${port} exactly (T-02-08-01 mitigation)."
  - "Force-kill debug button rendered only when import.meta.env.DEV (T-02-08-03 mitigation)."

requirements-completed: [LIVE-02]

duration: 4min
completed: 2026-04-27
---

# Phase 02 Plan 08: Renderer Stub Wiring Summary

**Typed contextBridge surface (10 channels, Pattern A/B), Zustand slide-index + ACP-log stores, and three-section PHASE-2-STUB App.tsx that exercises all five Phase 2 success criteria**

## Performance

- **Duration:** 4 min
- **Started:** 2026-04-26T18:03:46Z
- **Completed:** 2026-04-27T18:07:13Z
- **Tasks:** 4
- **Files modified:** 4 (2 replaced, 2 created)

## Accomplishments

- Replaced `src/preload/index.ts` — exposes the full D-47 `electronAPI` surface: `acpSend`, `sessionAcquire`, `sessionRelease`, `sessionKillDebug`, `serverGetPort` (Pattern A), plus `onAcpChunk`, `onAcpError`, `onAcpCrash`, `onViewerReload`, `onServerReady` (Pattern B with per-channel unsubscribe). `ipcRenderer` itself is never exposed.
- Created `src/renderer/store/viewer-store.ts` — `useViewerStore` with `slideIndexBySlug` (D-44 LIVE-02 restore), `currentPort`, and `setSlideIndex`/`getSlideIndex`/`setPort`. No zutron (deferred to Phase 3 per RESEARCH A3).
- Created `src/renderer/store/acp-store.ts` — `useAcpStore` with `streamLogBySlug` bounded to 500 entries per slug, `lastTurnEndBySlug` (explicit SC#1 turn-completion observable updated when `acp:chunk.kind === 'stream-end'`), and `appendChunk`/`appendError`/`appendCrash`/`appendSystem`/`clear`.
- Replaced `src/renderer/App.tsx` — three sections each marked `PHASE-2-STUB: remove in Phase 3 (SHELL-02)`: ACP test (SC#1, SC#2), Viewer test (SC#3, SC#4), Session test (SC#5). Force-kill button gated by `import.meta.env.DEV`. iframe src cache-busted on `viewer:reload`. Origin-checked `slideIndexChanged` listener.

## Phase 2 Verification Checklist

| Success Criterion | Section | What to do |
|-------------------|---------|------------|
| SC#1: ACP send-and-stream | ACP test | slug `demo-deck` → Acquire → enter `/help` → Send → log shows `available_commands_update` chunks |
| SC#2: Kill-and-respawn | ACP test | After Send in flight, `kill -9 $(pgrep -f claude-agent-acp)` → orange `[crash]` line → resend succeeds |
| SC#3: 12-file burst → 1 reload | Viewer test | `for i in {1..12}; do touch output/demo-deck/presentation.html; sleep 0.05; done` → exactly one iframe reload |
| SC#4: Slide-index restore | Viewer test | Set picker to 5 → trigger reload → iframe still on slide 5 |
| SC#5: No kill mid-tool-call | Session test | Long /Bash prompt → click Release → child stays alive until `stream-end` → graceful close |

**Phase 2 verification ready — run `/gsd-verify-phase 2`.**

## Task Commits

All four tasks were committed atomically in one commit:

1. **Task 1: Replace src/preload/index.ts with typed D-47 surface** — included in `f8d267d`
2. **Task 2: Create viewer-store.ts and acp-store.ts** — included in `f8d267d`
3. **Task 3: Replace src/renderer/App.tsx with three-section stub** — included in `f8d267d`
4. **Task 4: Commit Wave 3 renderer surface** — `f8d267d` (feat(02-08))

**Plan metadata:** committed separately after this summary.

## Files Created/Modified

- `src/preload/index.ts` — Replaced Phase 1 empty placeholder with full D-47 typed `electronAPI` bridge (10 channels, Pattern A invokes + Pattern B push-unsubscribe, `Object.freeze`, `declare global Window.electronAPI`).
- `src/renderer/store/viewer-store.ts` — New Zustand store; `slideIndexBySlug`, `currentPort`, `setSlideIndex`, `getSlideIndex`, `setPort`.
- `src/renderer/store/acp-store.ts` — New Zustand store; `streamLogBySlug` bounded 500 entries, `lastTurnEndBySlug`, append/clear helpers, `pushBounded` utility.
- `src/renderer/App.tsx` — Replaced branded surface with three PHASE-2-STUB sections exercising SC#1–SC#5; origin-checked postMessage; import.meta.env.DEV gate; cache-bust on viewer:reload.

## Decisions Made

- Preload string literals duplicate CHANNELS — documented exception per PATTERNS §"Single-Source Channel Registry": preload owns the renderer-facing boundary and is the single source for string literals visible to the renderer.
- `acp-store.ts` imports types from `../../preload/index.js` (type-only, .js extension for ESM-with-extension convention) — preload runs in a separate context but TypeScript resolves the types at compile time.
- `App.tsx` uses `void` prefix on async event handlers (`onClick={() => void onSend()}`) to satisfy the no-floating-promises lint rule without wrapping in try/catch (stub only).

## Deviations from Plan

None — plan executed exactly as written. All four acceptance criteria suites passed. `pnpm package` smoke completed without errors.

## Issues Encountered

- `pnpm lint` (via `rtk pnpm lint`) returns exit code 1 in the worktree because Biome receives the worktree absolute path as an argument and cannot match it against the relative `src/**` includes pattern. Pre-existing issue documented in Plans 05 and 06. Verification used `./node_modules/.bin/biome lint src/` (exit 0, 1 pre-existing info note in `http-server.ts`).
- `rtk pnpm typecheck` correctly passes through to `pnpm run typecheck` which exits 0 with no TypeScript errors. No issues with the typecheck wrapper in this worktree.
- `node_modules` was not present in the worktree; `pnpm install --frozen-lockfile` completed in 1.6 s by reusing the pnpm store.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

Phase 2 is now complete (all 8 plans shipped):
- Plans 01–03: dependencies, IPC registry, session/activity/log infrastructure
- Plans 04–06: ACP bridge/manager, HTTP server, file watcher
- Plan 07: main-process wiring (parallel agent, wave 3)
- Plan 08 (this plan): renderer surface — preload, stores, stub UI

The operator can run `pnpm start` and use the three-section stub UI to verify all five Phase 2 success criteria manually. Phase 3 (SHELL-02) will grep for `PHASE-2-STUB: remove in Phase 3 (SHELL-02)` to locate and replace all stub sections.

## Known Stubs

The three-section App.tsx is intentionally stubbed (D-45). All UI stubs are tracked by the `PHASE-2-STUB` marker for Phase 3 removal. No data-flowing stubs that prevent the plan's goal — all IPC surfaces are wired and exercisable.

## Threat Flags

None. The security mitigations from the plan's `<threat_model>` are all implemented:
- T-02-08-01: `e.origin !== \`http://127.0.0.1:${port}\`` check in `ViewerTestSection` rejects non-matching origins.
- T-02-08-02: Main-process slug re-validation in `acquireAcpSession` / `sendPrompt` (Plan 04) provides the renderer-side protection.
- T-02-08-03: `import.meta.env.DEV` gate ensures force-kill button is dead-code-eliminated in production bundles.
- T-02-08-04: All `on*` returns are called in `useEffect` cleanups.

## Self-Check: PASSED

- Found `src/preload/index.ts` (replaced with typed surface).
- Found `src/renderer/store/viewer-store.ts` (new).
- Found `src/renderer/store/acp-store.ts` (new).
- Found `src/renderer/App.tsx` (replaced with three-section stub).
- Found task commit `f8d267d`.
- Confirmed no `.planning/STATE.md` or `.planning/ROADMAP.md` edits (worktree executor skips shared file updates per parallel execution protocol).

---
*Phase: 02-transport-backbone*
*Completed: 2026-04-27*
