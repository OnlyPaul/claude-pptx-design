---
phase: 04-streaming-tweaks-open-export
plan: 02
subsystem: ui
tags: [react, electron-ipc, acp, streaming, keyboard-copy]
requires:
  - phase: 04-streaming-tweaks-open-export
    plan: 01
    provides: "Turn-shaped chat renderer and tool-card surface"
provides:
  - "Stop-turn IPC and renderer Stop button"
  - "Pause-on-scroll chat behavior with Jump to latest pill"
  - "Per-message copy controls and fenced-code copy delegate"
  - "Deck edit tool-card click-to-slide navigation"
  - "CHAT-V2-01 documented v1 limitation"
affects: [phase-04, chat, viewer, export]
tech-stack:
  added: []
  patterns:
    - "Renderer-to-main stop request through chat:stop IPC"
    - "Viewer-store mediated deck navigation requests from chat to iframe"
key-files:
  created:
    - src/renderer/components/workspace/JumpToLatestPill.tsx
    - src/renderer/components/workspace/CopyMessageButton.tsx
    - docs/known-limitations.md
  modified:
    - src/main/acp-manager.ts
    - src/main/http-server.ts
    - src/main/ipc.ts
    - src/preload/index.ts
    - src/renderer/components/workspace/Chat.tsx
    - src/renderer/components/workspace/Composer.tsx
    - src/renderer/components/workspace/Viewer.tsx
    - src/renderer/components/workspace/turns/TurnAssistant.tsx
    - src/renderer/components/workspace/turns/TurnTool.tsx
    - src/renderer/components/workspace/turns/TurnUser.tsx
    - src/renderer/store/session-status-store.ts
    - src/renderer/store/viewer-store.ts
key-decisions:
  - "Route chat tool-card deck navigation through viewer-store so TurnTool does not own iframe refs."
  - "Keep non-deck reveal as an explicit 04-05 seam until export:reveal exists."
patterns-established:
  - "Scroll auto-follow is gated by an 80px bottom proximity ref and user scroll listener."
  - "Cancellation request state is renderer-visible so partial turns can retain a Stopped badge."
requirements-completed: [CHAT-02, CHAT-03, CHAT-04, ITERATE-01]
duration: "in progress"
completed: 2026-04-28
---

# Phase 04 Plan 02: Streaming UX Polish Summary

**Stop, jump-to-latest, copy, and deck-card navigation affordances for the Turn-based chat surface**

## Performance

- **Duration:** in progress
- **Started:** 2026-04-28T15:45:00Z
- **Completed:** 2026-04-28T16:00:25Z
- **Tasks:** 4
- **Files modified:** 13

## Accomplishments

- Added `chat:stop` IPC, `cancelTurn(slug)`, preload exposure, and renderer Stop button visibility for streaming/tool-pending sessions.
- Replaced unconditional chat autoscroll with bottom-proximity detection and a `Jump to latest` pill.
- Added raw-message copy controls and preserved per-fence copy through the markdown renderer.
- Added deck-edit tool-card click handling that posts label or index navigation to the viewer iframe.
- Documented `CHAT-V2-01` as a known v1 limitation in code and docs.

## Task Commits

Each task was committed atomically:

1. **Task 1: Add chat:stop IPC channel + cancelTurn + label nav bridge** - `9289c0e` (`feat(04-02): add chat stop IPC and deck label navigation`)
2. **Task 2a: Composer Stop button + Chat scroll model + Stopped badges** - `1a50eb4` (`feat(04-02): add stop and jump-to-latest chat controls`)
3. **Task 2b: CopyMessageButton + click-to-jump-slide parser** - `faa5751` (`feat(04-02): add copy and deck jump affordances`)
4. **Task 4: Document CHAT-V2-01 known limitation** - `bf17be3` (`docs(04-02): document message edit retry limitation`)

## Files Created/Modified

- `src/renderer/components/workspace/JumpToLatestPill.tsx` - sticky auto-scroll recovery pill.
- `src/renderer/components/workspace/CopyMessageButton.tsx` - clipboard affordance for user and assistant turns.
- `src/renderer/components/workspace/Chat.tsx` - scroll state, cancel state, copy/jump wiring, limitation comment.
- `src/renderer/components/workspace/Composer.tsx` - Stop button that invokes `chatStop`.
- `src/renderer/components/workspace/turns/TurnAssistant.tsx` - copy button and Stopped badge.
- `src/renderer/components/workspace/turns/TurnTool.tsx` - Stopped badge and deck-card navigation parser.
- `src/main/acp-manager.ts`, `src/main/ipc.ts`, `src/preload/index.ts` - stop IPC path.
- `src/main/http-server.ts`, `src/renderer/components/workspace/Viewer.tsx`, `src/renderer/store/viewer-store.ts` - label/index deck navigation path.
- `docs/known-limitations.md` - v1 limitation record for message edit/retry.

## Decisions Made

- Used a store-mediated navigation request rather than passing iframe refs through chat components.
- Left non-deck file reveal as a greppable 04-05 TODO because the `export:reveal` IPC channel does not exist until the export plan.

## Deviations from Plan

None - plan executed exactly as written.

---

**Total deviations:** 0 auto-fixed.
**Impact on plan:** No scope change.

## Issues Encountered

- The spawned executor produced two task commits and then stalled without SUMMARY.md. The orchestrator closed it, completed Tasks 2b and 4 locally, verified, and wrote this summary.

## Verification

- `rtk pnpm run typecheck` - passed
- `rtk pnpm lint src/renderer/components/workspace/ src/renderer/store/viewer-store.ts docs/known-limitations.md` - passed
- `rtk pnpm package` - passed
- `rtk git diff --check` - passed
- `rtk git diff -- assets/viewer.html assets/deck-stage.js` - empty, D-46 preserved

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

`04-03` can persist and replay Turn-shaped chat state with Stop/copy/scroll affordances in place. `04-05` has an explicit non-deck reveal seam in `TurnTool.tsx` for `export:reveal`.

## Self-Check: PASSED

- Stop IPC and renderer button are present.
- Jump-to-latest threshold logic is present.
- Copy controls are mounted in assistant and user turns.
- Deck-card navigation includes `deck-stage:navigate` and `data-screen-label` handling.
- CHAT-V2-01 is documented in `docs/known-limitations.md` and referenced in `Chat.tsx`.

---
*Phase: 04-streaming-tweaks-open-export*
*Completed: 2026-04-28*
