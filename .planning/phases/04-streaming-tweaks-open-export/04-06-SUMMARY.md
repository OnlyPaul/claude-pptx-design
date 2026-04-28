---
phase: 04-streaming-tweaks-open-export
plan: 06
subsystem: ui
tags: [keyboard, ipc, electron, zustand, acp]
requires:
  - phase: 03.6-design-fidelity-pages
    provides: workspace/viewer surfaces and fresh view routing used by keyboard shortcuts
provides:
  - Focus-aware global keyboard shortcut dispatcher for workspace
  - Chat rail collapsed state with re-expand affordance
  - Fullscreen keyboard IPC path and ACP defect fixes (DEF-01, DEF-02)
affects: [phase-4-verification, workspace, viewer, acp-session-lifecycle]
tech-stack:
  added: []
  patterns:
    - Focus-gated keyboard dispatch via renderer hook
    - Renderer-to-main fullscreen control through typed IPC
    - Windowed stderr error classification dedup for ACP exit races
key-files:
  created:
    - src/renderer/lib/keyboard.ts
  modified:
    - src/renderer/store/workspace-store.ts
    - src/renderer/components/chrome/Titlebar.tsx
    - src/renderer/components/workspace/WorkspaceView.tsx
    - src/renderer/components/workspace/Splitter.tsx
    - src/renderer/components/workspace/Viewer.tsx
    - src/renderer/store/viewer-store.ts
    - src/main/acp-manager.ts
    - src/main/ipc.ts
    - src/main/index.ts
    - src/preload/index.ts
key-decisions:
  - "Use WorkspaceView as the keyboard mount point because Workspace.tsx no longer exists."
  - "Collapse crash-loop/spawn-failed pairs inside 250ms to fix DEF-01 root-cause double emission."
patterns-established:
  - "Keyboard shortcuts must respect input focus and explicitly gate arrow navigation to viewer focus."
  - "Main-process teardown deferral logs should emit once per slug with active tool-call context."
requirements-completed: [KBD-01]
duration: 4 min
completed: 2026-04-28
---

# Phase 4 Plan 06: Keyboard model + folded defect cleanup Summary

**Focus-aware keyboard dispatch now routes Cmd/Ctrl+N, Cmd/Ctrl+B, Cmd/Ctrl+,, F/Esc fullscreen, and viewer-gated arrow navigation while fixing ACP duplicate error classification and teardown-deferral logging clarity.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-04-28T16:41:00Z
- **Completed:** 2026-04-28T16:45:38Z
- **Tasks:** 2
- **Files modified:** 11

## Accomplishments
- Added `useGlobalShortcuts()` with `isInputFocused()` and `isViewerFocused()` to enforce D-121 focus behavior.
- Added `chatCollapsed`, toggle/set actions, and settings tooltip flash state in workspace store; wired collapse/re-expand UI in workspace splitter.
- Wired fullscreen keyboard IPC (`keyboard:fullscreen`) and fixed DEF-01/DEF-02 in ACP manager with dedup and explicit in-flight deferral logs.

## Task Commits

Each task was committed atomically:

1. **Task 1: src/renderer/lib/keyboard.ts + workspace-store chatCollapsed + Titlebar Cmd+N + Workspace mount** - `95107f5` (feat)
2. **Task 2: Fullscreen IPC + DEF-01 dedup + DEF-02 log clarity** - `30afe02` (fix)

## Files Created/Modified
- `src/renderer/lib/keyboard.ts` - global keyboard hook and focus helper primitives.
- `src/renderer/components/workspace/WorkspaceView.tsx` - shortcut mount, fresh view routing, and viewer navigation bridge.
- `src/renderer/components/workspace/Splitter.tsx` - collapsed-chat re-expand affordance strip.
- `src/renderer/components/chrome/Titlebar.tsx` - disabled settings cog and flash tooltip message.
- `src/main/acp-manager.ts` - error dedup window + related-code suppression and teardown deferral log rewrite.
- `src/main/ipc.ts`, `src/main/index.ts`, `src/preload/index.ts` - fullscreen IPC channel registration and typed bridge.

## Decisions Made
- Mounted keyboard dispatch in `WorkspaceView` and documented this path substitution because `Workspace.tsx` is no longer present in the current codebase.
- Implemented DEF-01 dedup with both exact-code and crash-loop/spawn-failed related-code suppression to match the recorded race condition in state.
- Logged DEF-02 teardown deferral once per slug and included state + active tool-call identifier sourced from activity state.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Planned file path drift (`Workspace.tsx` renamed)**
- **Found during:** Task 1
- **Issue:** Plan referenced `src/renderer/components/workspace/Workspace.tsx`, but the active codebase uses `WorkspaceView.tsx`.
- **Fix:** Applied all Workspace changes and acceptance checks against `WorkspaceView.tsx` while preserving the intended behavior.
- **Files modified:** `src/renderer/components/workspace/WorkspaceView.tsx`
- **Verification:** Typecheck, lint, and acceptance pattern checks all passed against `WorkspaceView.tsx`.
- **Committed in:** `95107f5`

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** No scope creep; deviation was a file-name drift only and all intended behavior landed.

## Known Stubs
None.

## Issues Encountered
- `rtk pnpm typecheck && ...` chained commands returned non-zero despite successful TypeScript output, so verification was executed as separate explicit commands (`typecheck`, file-scoped lint, full lint, package).

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Keyboard requirement `KBD-01` and both folded P2 defects are implemented and code-verified.
- Ready for phase-level verification/UAT sweep of Phase 4.

## Self-Check: PASSED

