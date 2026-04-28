---
phase: 04-streaming-tweaks-open-export
plan: 05
subsystem: export
tags: [electron-ipc, shell-shellitem, regex-detection, acp-tap]
requires:
  - phase: 04-streaming-tweaks-open-export
    plan: 03
    provides: "IPC + preload registry pattern reused for export channels"
provides:
  - "Synthetic-message Export trigger from viewer toolbar (D-119, EXPORT-01)"
  - "Recursive .pptx absolute-path detector over ACP tool_call_update payloads (D-120)"
  - "In-content ExportToast with Reveal action via shell.showItemInFolder (D-120, EXPORT-02)"
affects: [phase-04, viewer, chat]
tech-stack:
  added: []
  patterns:
    - "ACP tap inside acp-manager.handleFrame; reuse existing pushToRenderer fan-out"
    - "Renderer subscribes via preload onExportDetected; invoke exportReveal returns to main shell"
key-files:
  created:
    - src/main/export-detector.ts
    - src/renderer/components/viewer/ExportButton.tsx
    - src/renderer/components/viewer/ExportToast.tsx
  modified:
    - src/main/acp-manager.ts
    - src/main/ipc.ts
    - src/main/index.ts
    - src/preload/index.ts
    - src/renderer/components/workspace/ViewerToolbar.tsx
    - src/renderer/components/workspace/Viewer.tsx
    - src/renderer/components/workspace/turns/TurnTool.tsx
key-decisions:
  - "Detector runs only on status==='completed' (Tier-1 detection scope keeps false positives low — T-04-16)."
  - "Single-source-of-truth Reveal: ExportToast owns it; TurnTool .pptx fall-through documented as D-120 no-op."
  - "synthetic message text is a verbatim string constant in ExportButton.tsx (D-119)."
patterns-established:
  - "export:detected (push) + export:reveal (invoke) symmetry mirrors tweaks:set-keys/tweaks:notice from 04-04."
  - "ExportToast slug-keyed reset inside the listener effect (no second useEffect)."
requirements-completed: [EXPORT-01, EXPORT-02]
duration: "~25 minutes"
completed: 2026-04-28
---

# Phase 04 Plan 05: Export Flow Summary

**Click-to-export from the viewer toolbar: synthetic ACP user message delegates to the agent, a recursive .pptx-path detector taps tool_call_update, and an in-content toast with Reveal opens the file in Finder/Explorer.**

## Performance

- **Duration:** ~25 minutes
- **Started:** 2026-04-28T16:45:00Z
- **Completed:** 2026-04-28T17:10:00Z
- **Tasks:** 2
- **Files modified:** 10 (3 created, 7 modified)

## Accomplishments

- `src/main/export-detector.ts` — pure, recursively-typed `detectExportPath(payload)` matching `/([/\\][\w.\-/\\ ]+\.pptx)\b/` over strings, arrays, and plain objects. Pure-function seam for future unit tests.
- `acp-manager.ts handleFrame` — taps the existing `tool_call_update` branch; on `status === 'completed'` runs the detector against `{ rawOutput, content }` and (if a path is found) pushes `export:detected` via the existing `pushToRenderer` fan-out. No second event emitter, per PATTERNS.md guidance.
- IPC additions in `ipc.ts`: `exportReveal` (invoke) and `exportDetected` (push), with new `ExportDetectedPayload` type, and a typed `IpcDeps.exportReveal` slot wired to a default `{ ok: false }` fallback.
- `index.ts` — `electron.shell.showItemInFolder(absPath)` handler installed via the new `exportReveal` IpcDep (validates string + length, logs reveal/failure).
- Preload mirror: `exportReveal(absPath)` invoke + `onExportDetected(cb)` push subscription + exported `ExportDetectedPayload` type.
- `ExportButton.tsx` — viewer-toolbar trigger; busy-flag guard, acquire-then-send pattern matching `Composer.tsx:135`, sends the verbatim D-119 synthetic message: `Export this deck to PPTX. Editable mode preferred; fall back to screenshots mode if needed.`
- `ExportToast.tsx` — slug-pinned `onExportDetected` subscription, slides in from top of the iframe-relative viewer container, auto-dismisses after 6000ms, Reveal button calls `exportReveal` IPC. Resets in the same listener effect on slug change so a stale toast cannot bleed across decks.
- `ViewerToolbar.tsx` — toolbar slot order finalized per D-114: folder + path → reload-flash chip → [flex spacer] → TweaksToggle → ExportButton → SlidePager.
- `Viewer.tsx` — mounts `<ExportToast slug={slug} />` as a sibling of the iframe inside the same `position: relative` container so the toast renders above the iframe.
- `TurnTool.tsx` — comment annotates the `.pptx` no-op fall-through as D-120 single-source-of-truth (no duplicate Reveal in the in-chat artifact card; the existing deckPath regex `output/<slug>/presentation\.html$` only matches the deck HTML, not `.pptx`).

## Task Commits

1. **Task 1: export-detector + acp-manager tap + IPC channels** — `677ceeb` (`feat(04-05): add export-detector + reveal IPC`)
2. **Task 2: ExportButton + ExportToast + ViewerToolbar/Viewer wiring + TurnTool D-120 comment** — `bf44441` (`feat(04-05): wire ExportButton + ExportToast surfaces`)

## Files Created/Modified

**Created:**
- `src/main/export-detector.ts` — `detectExportPath` pure recursive scanner.
- `src/renderer/components/viewer/ExportButton.tsx` — synthetic ACP message trigger (D-119).
- `src/renderer/components/viewer/ExportToast.tsx` — slug-pinned toast, 6s auto-dismiss, Reveal button (D-120).

**Modified:**
- `src/main/acp-manager.ts` — `tool_call_update` `status==='completed'` tap pushing `export:detected`.
- `src/main/ipc.ts` — `exportReveal`/`exportDetected` channels, `ExportDetectedPayload`, `IpcDeps.exportReveal` slot + handler.
- `src/main/index.ts` — `shell.showItemInFolder` handler.
- `src/preload/index.ts` — `exportReveal` invoke + `onExportDetected` subscription + `ExportDetectedPayload`.
- `src/renderer/components/workspace/ViewerToolbar.tsx` — slot ExportButton between TweaksToggle and SlidePager.
- `src/renderer/components/workspace/Viewer.tsx` — mount ExportToast in the iframe-relative container.
- `src/renderer/components/workspace/turns/TurnTool.tsx` — D-120 single-source-of-truth comment.

## Decisions Made

- **Detector restricted to `status==='completed'`** — the `tool_call_update` stream emits in-progress payloads while a tool is running. Running the detector on every update would risk picking up speculative paths (e.g., the model echoing a path it has not yet written). Tier-1 scope (T-04-16 mitigation) is the simplest correct behavior; we trade a microseconds-late toast for zero false positives.
- **Inline biome-friendly regex** — the original plan sketch used `/([\/\\][\w.\-\/\\ ]+\.pptx)\b/`, which biome flags as `noUselessEscapeInRegex` for `\/` inside the character class. Switched to `/([/\\][\w.\-/\\ ]+\.pptx)\b/` (same behavior, no unnecessary escape) — single auto-fixed lint, recorded as a stylistic deviation only.
- **ExportToast slug reset inside the listener effect** — the second `useEffect([slug], () => setPath(null))` proposed by the sketch tripped biome's `useExhaustiveDependencies` (the body uses no value of slug). Folded the reset into the existing listener effect (which already keys on `slug`), preserving the cross-deck no-bleed contract.

## Deviations from Plan

**1. [Rule 1 - Lint] Regex character-class escape cleanup**
- **Found during:** Task 1 lint pass.
- **Issue:** `/([\/\\][\w.\-\/\\ ]+\.pptx)\b/` triggers biome `noUselessEscapeInRegex` (forward-slash and hyphen inside a character class don't need escaping).
- **Fix:** rewrote as `/([/\\][\w.\-/\\ ]+\.pptx)\b/` — same matches.
- **Files modified:** `src/main/export-detector.ts`.
- **Commit:** `677ceeb`.

**2. [Rule 1 - Lint] ExportToast double-effect collapsed into one**
- **Found during:** Task 2 lint pass.
- **Issue:** A standalone `useEffect(() => { setPath(null); }, [slug])` tripped biome `useExhaustiveDependencies` because the effect body did not read `slug`.
- **Fix:** moved the reset into the existing listener effect, which already depends on `slug`. Cross-deck no-bleed contract preserved.
- **Files modified:** `src/renderer/components/viewer/ExportToast.tsx`.
- **Commit:** `bf44441`.

**Total deviations:** 2 auto-fixed (both stylistic, no scope change).
**Impact on plan:** None.

## Issues Encountered

- Two minor biome lint findings, both auto-fixed (see Deviations above).

## Verification

- `rtk pnpm typecheck` — passed (no errors).
- `rtk pnpm lint src/main/export-detector.ts src/main/acp-manager.ts src/main/ipc.ts src/main/index.ts src/preload/index.ts` — passed.
- `rtk pnpm lint src/renderer/components/viewer/ src/renderer/components/workspace/` — passed.
- `rtk pnpm package` — passed (Forge/Vite production bundle, macOS arm64).
- D-46 guard: `git diff -- assets/viewer.html assets/deck-stage.js` is empty.
- Acceptance grep markers verified:
  - `PPTX_PATH_RE`, `\.pptx`, `detectExportPath` in `export-detector.ts`.
  - `detectExportPath` import + tap in `acp-manager.ts`.
  - `exportDetected`/`export:detected` and `exportReveal`/`export:reveal` in `ipc.ts`.
  - `shell.showItemInFolder` in `index.ts`.
  - `onExportDetected` and `exportReveal` in `preload/index.ts`.
  - Verbatim D-119 synthetic message string in `ExportButton.tsx`.
  - `acpSend`, `onExportDetected`, `exportReveal`, and `6000` (auto-dismiss) in the export components.
  - `ExportButton` + `TweaksToggle` both in `ViewerToolbar.tsx`.
  - `ExportToast` in `Viewer.tsx`.
  - `D-120` comment in `TurnTool.tsx`.

## Threat Surface Notes

The plan's threat register (T-04-15..17) covers all new surface:
- T-04-15 (malicious agent path): `shell.showItemInFolder` only opens the file manager — no execution, no read, mitigated.
- T-04-16 (false-positive `.pptx` match): Tier-1 detection scope (`status==='completed'`) accepted; toast offers Reveal only, no side effect.
- T-04-17 (DoS via deep payload recursion): bounded by ACP `tool_call_update` payload size + P2 ACP-06 bounded-queue back-pressure; no additional mitigation required.

No new threat surface introduced beyond what the plan documented.

## User Setup Required

None.

## Next Phase Readiness

Wave 3 is now 2/3 complete. `04-06` (Keyboard model + Cmd+B chat collapse + DEF-01/DEF-02) is the only remaining plan in Phase 4 — it touches disjoint files (`keyboard.ts`, `keyboard-store.ts`, `workspace-store.ts`, `Titlebar.tsx`, `acp-classifier.ts`, `session-teardown.ts`) and can run immediately.

Once 04-06 completes, Phase 4 closes out the v1 feature set.

## Self-Check: PASSED

- `src/main/export-detector.ts` — exists; `detectExportPath`, `PPTX_PATH_RE`, `.pptx` all present.
- `src/renderer/components/viewer/ExportButton.tsx` — exists; verbatim D-119 message, `acpSend`, `sessionAcquire` present.
- `src/renderer/components/viewer/ExportToast.tsx` — exists; `onExportDetected`, `exportReveal`, `6000` all present.
- `src/main/acp-manager.ts` — `detectExportPath` import + tap present.
- `src/main/ipc.ts` — both new channel constants and the IpcDeps slot + handler present.
- `src/main/index.ts` — `shell.showItemInFolder` handler present.
- `src/preload/index.ts` — `exportReveal` + `onExportDetected` both present.
- `ViewerToolbar.tsx` — `ExportButton` and `TweaksToggle` both imported and slotted.
- `Viewer.tsx` — `<ExportToast />` mounted.
- `TurnTool.tsx` — `D-120` comment present.
- D-46 assets untouched (empty `git diff` on assets/viewer.html, assets/deck-stage.js).
- Commits `677ceeb` and `bf44441` exist on `main`.
- `rtk pnpm typecheck`, focused `rtk pnpm lint`, and `rtk pnpm package` all green.

---
*Phase: 04-streaming-tweaks-open-export*
*Completed: 2026-04-28*
