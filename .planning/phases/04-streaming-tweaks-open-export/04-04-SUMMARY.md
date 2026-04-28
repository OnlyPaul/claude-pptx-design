---
phase: 04-streaming-tweaks-open-export
plan: 04
subsystem: tweaks
tags: [electron-ipc, postmessage, editmode, debounce, acp]
requires:
  - phase: 04-streaming-tweaks-open-export
    plan: 03
    provides: "Renderer transcript-store + system-row TurnSystem expand"
provides:
  - "Origin-pinned TweaksToggle gated by __edit_mode_available (D-114, D-115)"
  - "250ms debounced atomic EDITMODE block merge-write (D-116, D-117)"
  - "ACP 're-read deck' notice + chat system-row diff after each tweak burst (D-118)"
affects: [phase-04, viewer, chat]
tech-stack:
  added: []
  patterns:
    - "Origin-pinned postMessage bridge (matches Viewer.tsx 3.6 listener)"
    - "Per-slug trailing-edge debounce + atomic tmp+rename writer"
key-files:
  created:
    - src/main/editmode-writer.ts
    - src/main/tweaks-bridge.ts
    - src/renderer/components/viewer/TweaksToggle.tsx
  modified:
    - src/main/file-watcher.ts
    - src/main/index.ts
    - src/main/ipc.ts
    - src/preload/index.ts
    - src/renderer/components/workspace/ViewerToolbar.tsx
    - src/renderer/components/workspace/Chat.tsx
    - src/renderer/components/workspace/turns/types.ts
    - src/renderer/components/workspace/turns/TurnSystem.tsx
key-decisions:
  - "EDITMODE writer no-ops on missing markers (D-116 last-write-wins) and never re-injects."
  - "ACP notice fires once per debounced burst, not per slider tick (D-117)."
  - "system Turn shape gains optional expandedText so the diff renders as a mono pre block (D-118)."
patterns-established:
  - "tweaks:set-keys (renderer→main invoke) + tweaks:notice (main→renderer push) symmetry."
  - "configureTweaksBridge is one-time injected with outputRoot + getMainWebContents (mirrors configureFileWatcher)."
requirements-completed: [TWEAKS-01, TWEAKS-02, TWEAKS-03, TWEAKS-04, TWEAKS-05]
duration: "~30 minutes"
completed: 2026-04-28
---

# Phase 04 Plan 04: Tweaks Bridge Summary

**Deck-authored Tweaks: origin-pinned toggle, 250ms debounced EDITMODE merge-write, queued ACP re-read notice, and a muted system-row diff in chat.**

## Performance

- **Duration:** ~30 minutes
- **Started:** 2026-04-28T16:00:00Z
- **Completed:** 2026-04-28T16:28:37Z
- **Tasks:** 2
- **Files modified:** 11 (3 created, 8 modified)

## Accomplishments

- Added `editmode-writer.ts` with marker parser + atomic `.tmp.editmode` write+rename. Recomposes the EDITMODE body via `JSON.stringify(merged, null, 2)` (Threat T-04-12 mitigation).
- Added `tweaks-bridge.ts` with a 250 ms trailing-edge debounce per slug. On fire, writes EDITMODE then queues a `user updated tweaks; re-read deck` ACP user message and pushes a `tweaks:notice` system row to the renderer. On `no-markers`, silent no-op (D-116 last-write-wins).
- Extended `file-watcher.ts` ignore regex with `/\.tmp\.editmode$/` so atomic EDITMODE writes do not race the 800 ms reload debounce mid-rename.
- New IPC channels: `tweaks:set-keys` (invoke) and `tweaks:notice` (push), wired through `ipc.ts`, preload, and `index.ts` (configureTweaksBridge + IpcDeps.tweaksSetKeys).
- Renderer: `TweaksToggle.tsx` listens for `__edit_mode_available` (origin + source pinned), drives `__activate_edit_mode`/`__deactivate_edit_mode` on click, and forwards `__edit_mode_set_keys` payloads via `electronAPI.tweaksSetKeys`. Disabled-stub matches D-115 with the "Deck does not expose Tweaks" tooltip.
- `ViewerToolbar.tsx` slots TweaksToggle between the flex spacer and `SlidePager` (D-114 placement).
- `Chat.tsx` subscribes to `onTweaksNotice` and appends a muted system row labelled "You changed Tweaks" with a per-key diff in `expandedText`. `TurnSystem.tsx` renders that field as a mono `<pre>` block when expanded; `types.ts` carries the new optional field.

## Task Commits

1. **Task 1: editmode-writer + tweaks-bridge + IPC channels** — `f3e42a1` (`feat(04-04): add EDITMODE writer + tweaks bridge IPC`)
2. **Task 2: TweaksToggle + ViewerToolbar wiring + Chat notice + TurnSystem diff** — `48049bf` (`feat(04-04): wire Tweaks toggle + system-row notice`)

## Files Created/Modified

**Created:**
- `src/main/editmode-writer.ts` — `parseEditmodeBlock`, `mergeEdits`, `writeMergedEditmode` (atomic).
- `src/main/tweaks-bridge.ts` — `configureTweaksBridge`, `setKeys`, internal `fire()` with 250 ms debounce.
- `src/renderer/components/viewer/TweaksToggle.tsx` — origin-pinned toggle button.

**Modified:**
- `src/main/file-watcher.ts` — ignore `.tmp.editmode`.
- `src/main/index.ts` — configure tweaks bridge, wire `tweaksSetKeys` IpcDep.
- `src/main/ipc.ts` — new channels + IpcDeps slot + handler.
- `src/preload/index.ts` — `tweaksSetKeys` invoke + `onTweaksNotice` subscription + `TweaksNoticePayload` type.
- `src/renderer/components/workspace/ViewerToolbar.tsx` — slot TweaksToggle (D-114 position).
- `src/renderer/components/workspace/Chat.tsx` — subscribe to onTweaksNotice and append system row.
- `src/renderer/components/workspace/turns/types.ts` — add optional `expandedText` to system Turn.
- `src/renderer/components/workspace/turns/TurnSystem.tsx` — render `expandedText` as a mono `<pre>` when expanded.

## Decisions Made

- **No `expandedText` payload duplication into `text`** — the summary is in `text`, the JSON diff lives in the new optional `expandedText`. Cleaner expand UX and persistence stays summary-only because Chat.tsx only writes turns to disk on `stream-end` / completed tool boundaries; tweaks notices stay in the live entries map and are not persisted (Tweaks already wrote to disk via EDITMODE).
- **`configureTweaksBridge` mirrors `configureFileWatcher`** — single deps injection at boot; per-slug state lives in a module-scope `Map`. Aligns with the established pattern.
- **Reset toggle state on slug change** — `useEffect([slug])` clears `available`/`active` because the iframe remounts; bridge handshake must replay. Suppressed the biome `useExhaustiveDependencies` warning with an explanatory comment.

## Deviations from Plan

None — plan executed exactly as written. The plan's `<action>` block sketched a `pushTweaksNoticeToRenderer` helper inside `tweaks-bridge.ts`; I inlined the `pushToRenderer` call at the fire site instead — same effect, one less indirection. Marker constants (`BEGIN`/`END`) are module constants rather than the inline string literals shown in the plan sketch — same behavior, no duplication.

**Total deviations:** 0 auto-fixed.
**Impact on plan:** No scope change.

## Issues Encountered

- Biome flagged `useExhaustiveDependencies` on the slug-reset effect inside `TweaksToggle.tsx`. Suppressed with a `// biome-ignore` comment because the slug change is the trigger — adding setters to the deps would be noise.
- Two minor stylistic biome lints (`useTemplate`, `noImplicitAnyLet`) cleaned up inline.

## Verification

- `rtk pnpm typecheck` — passed (no errors).
- `rtk pnpm lint src/main/editmode-writer.ts src/main/tweaks-bridge.ts src/main/ipc.ts src/main/index.ts src/preload/index.ts src/main/file-watcher.ts` — passed.
- `rtk pnpm lint src/renderer/components/viewer/ src/renderer/components/workspace/` — passed.
- `rtk pnpm package` — passed.
- D-46 guard: `git diff HEAD~2 -- assets/viewer.html assets/deck-stage.js` is empty.
- Acceptance grep markers (EDITMODE-BEGIN/END, fs.rename, no-markers, DEBOUNCE_MS = 250, sendPrompt, tweaksSetKeys/onTweaksNotice, expandedText, .tmp.editmode regex) all present.

## User Setup Required

None.

## Next Phase Readiness

Wave 3 is now half-complete (04-04 done). 04-05 (Export flow) and 04-06 (Keyboard + DEF fixes) are unblocked and can run in parallel — they touch disjoint files (`ExportButton.tsx`, `ExportToast.tsx`, `export-detector.ts`, `keyboard.ts`, `acp-classifier.ts`, `session-teardown.ts`) and reuse the same IPC + preload registry pattern this plan extended.

## Self-Check: PASSED

- `src/main/editmode-writer.ts` — exists; markers + atomic `fs.rename` + `no-markers` no-op present.
- `src/main/tweaks-bridge.ts` — exists; `DEBOUNCE_MS = 250` and `sendPrompt('re-read deck')` present.
- `src/renderer/components/viewer/TweaksToggle.tsx` — exists; origin pin, four bridge message types, "Deck does not expose Tweaks" tooltip present.
- `ViewerToolbar.tsx` — TweaksToggle imported and slotted.
- `Chat.tsx` — `onTweaksNotice` subscribed and appended.
- `turns/types.ts` — `expandedText` added.
- Commits `f3e42a1` and `48049bf` exist on `main`.
- Typecheck, focused lint, and `pnpm package` all green.
- D-46 assets untouched.

---
*Phase: 04-streaming-tweaks-open-export*
*Completed: 2026-04-28*
