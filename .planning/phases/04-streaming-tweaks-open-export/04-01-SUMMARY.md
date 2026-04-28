---
phase: 04-streaming-tweaks-open-export
plan: 01
subsystem: ui
tags: [react, markdown-it, acp, chat, tool-cards]
requires:
  - phase: 03.6-design-fidelity-pages
    provides: "ChatHeader, light-glass chat surface, and workspace visual shell"
provides:
  - "Turn-shaped chat renderer for user, assistant, tool, and system rows"
  - "Markdown-rendered assistant messages with html:false and per-fence copy metadata"
  - "Structured per-tool cards for ACP tool calls"
affects: [phase-04, chat, transcript, streaming-polish]
tech-stack:
  added: []
  patterns:
    - "Turn union shared by chat renderer and future transcript persistence"
    - "Inline style components using design tokens"
key-files:
  created:
    - src/renderer/lib/markdown.ts
    - src/renderer/components/workspace/turns/types.ts
    - src/renderer/components/workspace/turns/TurnUser.tsx
    - src/renderer/components/workspace/turns/TurnAssistant.tsx
    - src/renderer/components/workspace/turns/TurnTool.tsx
    - src/renderer/components/workspace/turns/TurnSystem.tsx
    - src/renderer/components/workspace/turns/tools/ReadCard.tsx
    - src/renderer/components/workspace/turns/tools/WriteCard.tsx
    - src/renderer/components/workspace/turns/tools/EditCard.tsx
    - src/renderer/components/workspace/turns/tools/BashCard.tsx
    - src/renderer/components/workspace/turns/tools/GlobCard.tsx
    - src/renderer/components/workspace/turns/tools/GrepCard.tsx
    - src/renderer/components/workspace/turns/tools/TaskCard.tsx
    - src/renderer/components/workspace/turns/tools/GenericCard.tsx
  modified:
    - src/renderer/components/workspace/Chat.tsx
key-decisions:
  - "Use a shared Turn union now so 04-03 can persist and replay the same UI shape."
  - "Keep markdown-it html:false and render assistant HTML only from the sanitized markdown output."
patterns-established:
  - "ACP tool_call and tool_call_update events merge into stable tool turns by toolCallId."
  - "Tool cards own visual rendering; Chat.tsx only classifies events and dispatches turns."
requirements-completed: [WORKSPACE-02, CHAT-01]
duration: "in progress"
completed: 2026-04-28
---

# Phase 04 Plan 01: Rich Chat Renderer Summary

**Turn-shaped chat rendering with markdown assistant text and structured ACP tool-call cards**

## Performance

- **Duration:** in progress
- **Started:** 2026-04-28T15:00:00Z
- **Completed:** 2026-04-28T15:44:56Z
- **Tasks:** 3
- **Files modified:** 15

## Accomplishments

- Added a secure markdown-it singleton with `html: false` and fenced-code copy metadata.
- Created the shared Turn model plus user, assistant, system, and tool renderers.
- Added per-tool card components for Read, Write/Edit, Bash, Glob, Grep, Task, and generic fallback.
- Rewrote `Chat.tsx` to store `Turn[]`, merge assistant chunks, merge tool updates by `toolCallId`, and dispatch through the new renderers.

## Task Commits

Each task was committed atomically:

1. **Task 1: Add markdown.ts singleton + Turn type module** - `2795522` (`feat(04-01): add markdown renderer and turn types`)
2. **Task 2: Per-Turn renderers + per-tool cards** - `f149774` (`feat(04-01): add turn renderers and tool cards`)
3. **Task 3: Rewrite Chat.tsx body to dispatch to Turn renderers** - `c7c80ac` (`feat(04-01): wire chat turn dispatcher`)

## Files Created/Modified

- `src/renderer/lib/markdown.ts` - markdown-it singleton with raw HTML disabled and fenced-code copy metadata.
- `src/renderer/components/workspace/turns/types.ts` - shared Turn, ToolStatus, and ToolCardProps contracts.
- `src/renderer/components/workspace/turns/*.tsx` - Turn renderers for user, assistant, tool, and system rows.
- `src/renderer/components/workspace/turns/tools/*.tsx` - structured tool-card renderers and fallback.
- `src/renderer/components/workspace/Chat.tsx` - ACP event classifier and Turn dispatcher.

## Decisions Made

- Used the plan's Turn union as the cross-plan contract for both rendering and future transcript persistence.
- Preserved the Phase 3.6 chat surface by moving row rendering into components while leaving the light-glass container and header relationship intact.

## Deviations from Plan

None - plan executed exactly as written.

---

**Total deviations:** 0 auto-fixed.
**Impact on plan:** No scope change.

## Issues Encountered

- The spawned executor completed task commits but did not create the required SUMMARY.md before stalling. The orchestrator closed the agent, verified the remaining Task 3 diff, committed it, and created this summary.
- The first sandboxed `rtk pnpm package` failed on `getaddrinfo ENOTFOUND github.com` while Electron Forge prepared native packaging metadata. The same command passed after approved network access.

## Verification

- `rtk pnpm run typecheck` - passed
- `rtk pnpm lint src/renderer/components/workspace/Chat.tsx` - passed
- `rtk pnpm package` - passed after approved network retry
- `rtk git diff --check` - passed

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Wave 2 can now build streaming polish and transcript persistence on top of the Turn renderer. `04-02` extends assistant/tool turn affordances; `04-03` can persist and replay the same Turn-shaped chat state.

## Self-Check: PASSED

- All planned files exist.
- Chat dispatches `TurnUser`, `TurnAssistant`, `TurnTool`, and `TurnSystem`.
- Markdown rendering uses `html: false`.
- Structured tool card dispatch is present via `TOOL_CARDS`.
- Typecheck, focused lint, and package verification passed.

---
*Phase: 04-streaming-tweaks-open-export*
*Completed: 2026-04-28*
