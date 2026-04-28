---
phase: 04-streaming-tweaks-open-export
plan: 07
subsystem: workspace
tags: [acp, open-existing, keyboard, ipc, electron]
requires:
  - phase: 04-03
    provides: open-existing handoff and transcript continuity flow
  - phase: 04-05
    provides: main-process reveal bridge pattern via shell.showItemInFolder
  - phase: 04-06
    provides: global keyboard dispatch infrastructure
provides:
  - open-existing always tears down and recreates ACP runtime before handoff
  - Cmd/Ctrl+B routes to back-to-gallery behavior
  - non-deck tool artifact clicks reveal files via renderer-to-main IPC
affects: [OPEN-01, KBD-01, CHAT-01, phase-04-verification]
tech-stack:
  added: []
  patterns: [forced fresh-session acquire path, generic file reveal IPC channel, keyboard callback contract routing]
key-files:
  created: []
  modified:
    - src/main/acp-manager.ts
    - src/main/index.ts
    - src/renderer/lib/keyboard.ts
    - src/renderer/components/workspace/WorkspaceView.tsx
    - src/main/ipc.ts
    - src/preload/index.ts
    - src/renderer/components/workspace/turns/TurnTool.tsx
key-decisions:
  - "Open-existing now uses a dedicated fresh-session helper instead of reusable acquire semantics."
  - "Cmd/Ctrl+B callback contract is renamed to backToGallery to match requirement intent."
  - "Generic file reveal is separated as file:reveal while export-specific reveal flow remains intact."
patterns-established:
  - "Fresh-open lifecycle: force teardown of existing runtime/session before spawnAndInitialize."
  - "Non-deck artifact reveal path: TurnTool -> window.electronAPI.fileReveal -> main shell.showItemInFolder."
requirements-completed: [OPEN-01, KBD-01, CHAT-01]
duration: 4 min
completed: 2026-04-29
---

# Phase 4 Plan 07: Gap-Closure Verification Summary

**Fresh open-existing session semantics, corrected Cmd/Ctrl+B routing, and generic non-deck artifact reveal wiring close the three failed Phase 4 contract gaps.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-04-28T17:20:00Z
- **Completed:** 2026-04-28T17:24:29Z
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments
- Added `acquireFreshSessionForOpen` and switched open-existing flow to force teardown before new ACP session creation.
- Remapped `Cmd/Ctrl+B` to back-to-gallery in keyboard dispatcher and workspace shortcut wiring.
- Added generic `file:reveal` IPC bridge and replaced non-deck TurnTool no-op with real file reveal behavior.

## Task Commits

Each task was committed atomically:

1. **Task 1: Enforce OPEN-01 fresh-session open-existing flow** - `a591133` (feat)
2. **Task 2: Align KBD-01 Cmd/Ctrl+B to back-to-gallery** - `599614b` (fix)
3. **Task 3: Wire CHAT-01 non-deck artifact reveal through IPC** - `a9e641d` (feat)

**Plan metadata:** pending

## Files Created/Modified
- `src/main/acp-manager.ts` - Added forced teardown + fresh acquire helper for open-existing path.
- `src/main/index.ts` - Routed open-existing through fresh helper and added generic file reveal handler.
- `src/renderer/lib/keyboard.ts` - Changed Cmd/Ctrl+B callback from chat-collapse to back-to-gallery.
- `src/renderer/components/workspace/WorkspaceView.tsx` - Wired back-to-gallery shortcut action.
- `src/main/ipc.ts` - Added `file:reveal` channel and handler registration.
- `src/preload/index.ts` - Exposed `fileReveal(absPath)` on `window.electronAPI`.
- `src/renderer/components/workspace/turns/TurnTool.tsx` - Non-deck artifact click now calls `window.electronAPI.fileReveal`.

## Decisions Made
- Use a dedicated fresh-acquire helper instead of overloading warm-reuse `acquireAcpSession`.
- Keep export reveal path untouched and add a separate generic file reveal path for chat artifacts.
- Preserve input-focus guards and all non-B shortcuts while updating KBD-01 behavior.

## Deviations from Plan

None - plan executed exactly as written.

**Total deviations:** 0 auto-fixed (0 rule-1, 0 rule-2, 0 rule-3)
**Impact on plan:** None.

## Issues Encountered
- `rtk` combined verification command returned non-zero after successful typecheck output; reran lint/typecheck/package as individual gates and all passed.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- OPEN-01, KBD-01, and CHAT-01 code-level gaps are closed and ready for re-verification.
- Phase 4 verification should be rerun to move these items from failed to verified.

## Self-Check: PASSED
- Summary file exists at `.planning/phases/04-streaming-tweaks-open-export/04-07-SUMMARY.md`.
- Task commit hashes verified in `git log`: `a591133`, `599614b`, `a9e641d`.
