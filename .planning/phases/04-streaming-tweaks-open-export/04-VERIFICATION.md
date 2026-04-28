---
phase: 04-streaming-tweaks-open-export
verified: 2026-04-28T17:44:42Z
status: human_needed
score: 10/10 must-haves verified
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 10/10 must-haves verified
  gaps_closed: []
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "Create/open a deck, send an edit prompt, and observe viewer update timing without manual reload."
    expected: "Viewer reflects resulting deck changes automatically within ~1s after agent write completion."
    why_human: "Requires live ACP runtime + renderer timing validation."
  - test: "Open a deck without edit-mode bridge support and attempt normal chat iteration."
    expected: "Tweaks stays disabled while chat iteration remains fully usable."
    why_human: "UX continuity and interaction feel cannot be proven statically."
---

# Phase 4: Streaming + Iteration + Tweaks + Open Existing + Export + Keyboard Verification Report

**Phase Goal:** Complete the v1 feature set for streaming iteration, tweaks, open-existing continuity, export, and keyboard controls.
**Verified:** 2026-04-28T17:44:42Z
**Status:** human_needed
**Re-verification:** Yes - after gap closure

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Assistant messages render markdown and tool calls render structured cards | ✓ VERIFIED | `src/renderer/components/workspace/turns/TurnAssistant.tsx` uses `renderMarkdown(...)`; `src/renderer/components/workspace/turns/TurnTool.tsx` dispatches to per-tool cards. |
| 2 | Stop button appears for active runs and sends cancellation while preserving partial context | ✓ VERIFIED | `src/renderer/components/workspace/Composer.tsx` gates Stop by `STREAMING/TOOL_PENDING` and calls `chatStop`; `TurnAssistant`/`TurnTool` render `Stopped` when cancellation is requested. |
| 3 | Auto-scroll pause/resume, jump pill, and message/code copy affordances exist | ✓ VERIFIED | `src/renderer/components/workspace/Chat.tsx` implements bottom-threshold pause and `JumpToLatestPill`; message/fence copy wiring remains in `CopyMessageButton.tsx` + `TurnAssistant.tsx`. |
| 4 | Tweaks bridge writes merged EDITMODE and notifies agent/chat | ✓ VERIFIED | `src/main/tweaks-bridge.ts` debounces `writeMergedEditmode(...)`, then sends `sendPrompt('user updated tweaks; re-read deck')` and pushes `tweaks:notice`. |
| 5 | Open-existing always starts a fresh ACP session before handoff | ✓ VERIFIED | `src/main/acp-manager.ts` now marks terminal teardown before kill (`terminalFailureSlugs.add(slug)`), waits for `handleExit` cleanup, and only falls back to `releaseSession` after exit is observed; `src/main/index.ts` open-existing path still gates handoff on `acquireFreshSessionForOpen(...)` success and `waitForSessionIdle(...)`. |
| 6 | Reopen renders persisted transcript + divider + collapsed handoff row | ✓ VERIFIED | `src/renderer/components/workspace/Chat.tsx` hydrates transcript, renders `New session` divider, and prepends collapsed `Reopened deck` row from returned handoff. |
| 7 | Export flow surfaces trigger, detection, toast, and reveal wiring | ✓ VERIFIED | `src/renderer/components/viewer/ExportButton.tsx` sends synthetic export prompt; `src/main/acp-manager.ts` emits `export:detected`; `src/renderer/components/viewer/ExportToast.tsx` calls `exportReveal`; `src/main/index.ts` calls `shell.showItemInFolder`. |
| 8 | Keyboard contract matches documented KBD-01 behavior | ✓ VERIFIED | `src/renderer/lib/keyboard.ts` maps Cmd/Ctrl+B to `backToGallery`; `src/renderer/components/workspace/WorkspaceView.tsx` wires `backToGallery` to app-shell gallery view. |
| 9 | Chat artifact links reveal files through main process | ✓ VERIFIED | `src/renderer/components/workspace/turns/TurnTool.tsx` calls `window.electronAPI.fileReveal(nonDeckPath)`; `src/preload/index.ts` exposes `fileReveal`; `src/main/index.ts` reveals via `shell.showItemInFolder` with `path.isAbsolute(absPath)` + `output/` scope guard. |
| 10 | Arrow key slide navigation is viewer-focus gated | ✓ VERIFIED | `src/renderer/lib/keyboard.ts` keeps `isViewerFocused(...)` gate for ArrowLeft/ArrowRight before navigation callbacks. |

**Score:** 10/10 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `src/renderer/lib/markdown.ts` | markdown-it sanitizer + fence copy metadata | ✓ VERIFIED | `html:false` and fenced renderer injects `data-copy-text`. |
| `src/renderer/components/workspace/turns/TurnTool.tsx` | tool card dispatch + card interactions | ✓ VERIFIED | Deck jump preserved; non-deck artifact click now uses `fileReveal(...)`. |
| `src/main/transcript-store.ts` | 500ms debounced atomic transcript writes + flush | ✓ VERIFIED | `DEBOUNCE_MS=500`, `.tmp` + rename writes, `flushAllSync` persists on quit. |
| `src/main/editmode-writer.ts` | EDITMODE parse + atomic merge write | ✓ VERIFIED | Marker parse, merge, `.tmp.editmode` + rename, explicit no-marker no-op. |
| `src/main/tweaks-bridge.ts` | 250ms debounce + ACP notice + renderer notice | ✓ VERIFIED | `DEBOUNCE_MS=250`, ACP notice prompt, and `tweaks:notice` push. |
| `src/main/export-detector.ts` | recursive pptx path detection | ✓ VERIFIED | Recursive scan over nested payload objects/arrays and `.pptx` absolute path regex. |
| `src/renderer/lib/keyboard.ts` | focus-aware shortcut routing | ✓ VERIFIED | Cmd/Ctrl+N, Cmd/Ctrl+B, Cmd/Ctrl+,, F, Esc, and viewer-gated arrows are all mapped. |
| `src/main/acp-manager.ts` | fresh-session entrypoint for open-existing | ✓ VERIFIED | `forceTeardownSessionForOpen` marks `terminalFailureSlugs` before kill, defers canonical cleanup to `handleExit`, and avoids premature `releaseSession` while child termination is in-flight. |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `Chat.tsx` | `TurnAssistant/TurnTool/TurnSystem/TurnUser` | turn-kind dispatch | WIRED | Switch dispatch remains for history + live entries. |
| `TurnAssistant.tsx` | `renderMarkdown` | sanitized HTML renderer | WIRED | `dangerouslySetInnerHTML` uses `renderMarkdown(turn.text)` with sanitized config. |
| `Composer Stop button` | `cancelTurn` in main | `chat:stop` IPC | WIRED | `chatStop` invoke in renderer and main handler wiring via `ipc.ts`/`index.ts`. |
| `TweaksToggle flow` | `tweaks:set-keys` main bridge | postMessage -> preload -> main | WIRED | Event forwarding and main write path present. |
| `acp-manager.ts` | `export:detected` | detector in completed tool updates | WIRED | Completed tool updates call `detectExportPath` and push event. |
| `Workspace open-existing` | fresh ACP session | `workspace:open-existing` | WIRED | Main handler calls `acquireFreshSessionForOpen`; teardown marks terminal intent pre-kill and `handleExit` owns canonical cleanup before the next handoff path. |
| `Chat artifact card` | `showItemInFolder` | `file:reveal` IPC | WIRED | Renderer call, preload bridge, IPC registration, and main reveal handler all exist. |
| `Cmd/Ctrl+B` | back-to-gallery navigation | keyboard dispatcher | WIRED | Shortcut now invokes `backToGallery` callback, not chat collapse. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| --- | --- | --- | --- | --- |
| `Chat.tsx` transcript persistence | `entriesBySlug/history` -> `transcriptWrite` payload | ACP chunk stream + transcript store state | Yes | ✓ FLOWING |
| Tweaks system notice row | `payload.edits` in `onTweaksNotice` | `tweaks-bridge.ts` after merged write | Yes | ✓ FLOWING |
| Export toast path | `absPath` in `onExportDetected` | `acp-manager.ts` detector on completed tool updates | Yes | ✓ FLOWING |
| Open-existing freshness | runtime/session entry lifecycle | `forceTeardownSessionForOpen` + `handleExit` + `session-store.releaseSession` | Yes | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Phase runtime spot-checks | Not run | Interactive Electron + ACP runtime required; static verification only in this pass | ? SKIP |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| `WORKSPACE-02` | `04-01` | Stream user/assistant/tool/artifact messages | ✓ SATISFIED | `Chat.tsx` turn reducer + turn-kind rendering for user/assistant/tool/system entries. |
| `CHAT-01` | `04-01, 04-07` | Markdown/tool cards/file artifact reveal links | ✓ SATISFIED | Markdown rendering and tool cards exist; non-deck artifact reveal routes `TurnTool.tsx` -> preload `fileReveal` -> main `shell.showItemInFolder` with absolute `output/` path-scope validation. |
| `CHAT-02` | `04-02` | Stop/interrupt in-flight work | ✓ SATISFIED | Stop button visibility by session state and `chat:stop` invoke path. |
| `CHAT-03` | `04-02` | Hover copy per message | ✓ SATISFIED | `CopyMessageButton` rendered for assistant/user messages. |
| `CHAT-04` | `04-02` | Auto-scroll + pause + jump pill | ✓ SATISFIED | Bottom proximity tracking + `JumpToLatestPill` restore action. |
| `ITERATE-01` | `04-02` | Conversational iteration without manual reload | ? NEEDS HUMAN | End-to-end runtime behavior (agent response + deck reload timing) requires interactive run. |
| `OPEN-01` | `04-03, 04-07` | Open existing starts fresh ACP session + handoff | ✓ SATISFIED | Open-existing calls `acquireFreshSessionForOpen`; forced teardown now marks terminal intent before kill and leaves cleanup to `handleExit`, preventing stale-session respawn/race before handoff. |
| `OPEN-02` | `04-03` | Persisted transcript shown on reopen | ✓ SATISFIED | Transcript read/hydrate plus divider and collapsed handoff row in chat. |
| `TWEAKS-01` | `04-04` | Tweaks disabled until available event | ✓ SATISFIED | UI remains disabled until availability signal; no eager enable path found. |
| `TWEAKS-02` | `04-04` | Toggle on sends activate event | ✓ SATISFIED | Toggle posts `__activate_edit_mode`. |
| `TWEAKS-03` | `04-04` | Toggle off sends deactivate event | ✓ SATISFIED | Toggle posts `__deactivate_edit_mode`. |
| `TWEAKS-04` | `04-04` | Merge edits, persist, and notify ACP | ✓ SATISFIED | Debounced write path, merge writer, and ACP notice send are wired. |
| `TWEAKS-05` | `04-04` | Decks without bridge remain disabled but usable | ? NEEDS HUMAN | Disabled-state UX continuity with live iteration needs interactive confirmation. |
| `EXPORT-01` | `04-05` | Export button delegates via synthetic prompt | ✓ SATISFIED | `ExportButton.tsx` sends exact synthetic export prompt via ACP send path. |
| `EXPORT-02` | `04-05` | Success toast + reveal in file manager | ✓ SATISFIED | `export:detected` push, toast render, and reveal invoke are fully wired. |
| `KBD-01` | `04-06, 04-07` | Core shortcuts (incl Cmd/Ctrl+B behavior) | ✓ SATISFIED | Cmd/Ctrl+B now routes to gallery; arrows remain viewer-focus gated. |

Orphaned phase requirements in `REQUIREMENTS.md`: **none** (all Phase 4 IDs are claimed by Phase 4 plans).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| --- | --- | --- | --- | --- |
| — | — | No stale TODO/stub/trust-boundary anti-patterns observed in refreshed Phase 04 sampled files. | ℹ️ Info | Previous `fileReveal` path-validation warning is resolved by absolute-path + `output/` scope guard checks. |

### Human Verification Required

1. **End-to-end conversational iteration latency**

**Test:** Create/open a deck, send an edit prompt, and observe viewer update timing without manual reload.  
**Expected:** Viewer reflects resulting deck changes automatically within ~1s after agent write completion.  
**Why human:** Requires live ACP runtime + renderer timing validation.

2. **Tweaks-disabled fallback usability**

**Test:** Open a deck without edit-mode bridge support and attempt normal chat iteration.  
**Expected:** Tweaks stays disabled while chat iteration remains fully usable.  
**Why human:** UX continuity and interaction feel cannot be proven statically.

### Gaps Summary

All must-have code-level blockers are closed. `OPEN-01` now satisfies freshness teardown ordering, and prior closures for `KBD-01` and `CHAT-01` remain satisfied. Remaining items are human-run runtime/UX checks.

---

_Verified: 2026-04-28T17:44:42Z_  
_Verifier: Claude (gsd-verifier)_
