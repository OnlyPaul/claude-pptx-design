---
phase: 04-streaming-tweaks-open-export
verified: 2026-04-28T16:52:28Z
status: gaps_found
score: 7/10 must-haves verified
overrides_applied: 0
gaps:
  - truth: "Open existing deck always starts a fresh ACP session before sending handoff"
    status: failed
    reason: "Open-existing path reuses warm/live sessions instead of enforcing a new session."
    artifacts:
      - path: "src/main/index.ts"
        issue: "openExisting calls acquireAcpSession(slug), which is warm-reuse capable."
      - path: "src/main/acp-manager.ts"
        issue: "acquireAcpSession explicitly reuses existing sessions in IDLE/STREAMING/TOOL_PENDING/TTL_PENDING states."
    missing:
      - "Add a force-fresh open-existing path that tears down existing runtime/session for slug before acquire."
      - "Guarantee handoff is sent only after the newly created session is ready."
  - truth: "KBD-01 shortcut contract includes Cmd/Ctrl+B behavior from requirements"
    status: failed
    reason: "Implementation binds Cmd/Ctrl+B to chat collapse, not back-to-gallery as documented in REQUIREMENTS.md."
    artifacts:
      - path: "src/renderer/lib/keyboard.ts"
        issue: "Cmd/Ctrl+B calls toggleChatCollapsed when input is not focused."
      - path: "src/renderer/components/workspace/WorkspaceView.tsx"
        issue: "Shortcut callback for Cmd/Ctrl+B toggles workspace chatCollapsed state."
    missing:
      - "Align behavior with requirement text (Cmd/Ctrl+B back-to-gallery) or update requirement contract with accepted override."
  - truth: "CHAT-01 file artifact links route through main to reveal files in OS manager"
    status: failed
    reason: "Chat tool cards do not invoke reveal IPC for non-deck file artifacts; non-deck branch is an explicit no-op."
    artifacts:
      - path: "src/renderer/components/workspace/turns/TurnTool.tsx"
        issue: "Non-deck path branch returns without reveal action."
      - path: "src/preload/index.ts"
        issue: "Only export-specific reveal API is wired to toast flow, not generic chat artifact reveal."
    missing:
      - "Wire chat artifact click -> renderer IPC -> main reveal handler for non-deck files."
      - "Preserve D-120 single-source-of-truth for export toast while still supporting generic artifact reveal per CHAT-01."
---

# Phase 4: Streaming + Iteration + Tweaks + Open Existing + Export + Keyboard Verification Report

**Phase Goal:** Complete the v1 feature set for streaming iteration, tweaks, open-existing continuity, export, and keyboard controls.
**Verified:** 2026-04-28T16:52:28Z
**Status:** gaps_found
**Re-verification:** No - initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Assistant messages render markdown and tool calls render structured cards | ✓ VERIFIED | `src/renderer/components/workspace/turns/TurnAssistant.tsx` uses `renderMarkdown(...)`; `src/renderer/components/workspace/turns/TurnTool.tsx` dispatches to per-tool cards. |
| 2 | Stop button appears for active runs and sends cancellation while preserving partial context | ✓ VERIFIED | `src/renderer/components/workspace/Composer.tsx` gates Stop by `STREAMING/TOOL_PENDING` and calls `chatStop`; `TurnAssistant`/`TurnTool` render `Stopped` when cancellation is requested. |
| 3 | Auto-scroll pause/resume, jump pill, and message/code copy affordances exist | ✓ VERIFIED | `src/renderer/components/workspace/Chat.tsx` uses bottom-proximity threshold and `JumpToLatestPill`; copy is implemented in `CopyMessageButton.tsx` and fence-copy delegate in `TurnAssistant.tsx`. |
| 4 | Tweaks bridge writes merged EDITMODE and notifies agent/chat | ✓ VERIFIED | `src/main/tweaks-bridge.ts` debounces to `writeMergedEditmode(...)`, sends `sendPrompt('user updated tweaks; re-read deck')`, and pushes `tweaks:notice`. |
| 5 | Open-existing always starts a fresh ACP session before handoff | ✗ FAILED | `src/main/index.ts` open-existing path calls `acquireAcpSession(slug)`; `src/main/acp-manager.ts` may warm-reuse existing sessions. |
| 6 | Reopen renders persisted transcript + divider + collapsed handoff row | ✓ VERIFIED | `src/renderer/components/workspace/Chat.tsx` hydrates transcript, renders `New session` divider, and prepends collapsed `Reopened deck` system row. |
| 7 | Export flow surfaces trigger, detection, toast, and reveal wiring | ✓ VERIFIED | `ExportButton.tsx` sends D-119 synthetic message; `acp-manager.ts` emits `export:detected`; `ExportToast.tsx` calls `exportReveal`; `src/main/index.ts` calls `shell.showItemInFolder`. |
| 8 | Keyboard contract matches documented KBD-01 behavior | ✗ FAILED | REQUIREMENTS says Cmd/Ctrl+B = back to gallery; implementation maps Cmd/Ctrl+B to chat collapse in `keyboard.ts` + `WorkspaceView.tsx`. |
| 9 | Chat artifact links reveal files through main process | ✗ FAILED | `TurnTool.tsx` non-deck branch intentionally no-ops; no generic chat artifact reveal path to main exists. |
| 10 | Arrow key slide navigation is viewer-focus gated | ✓ VERIFIED | `keyboard.ts` applies `isViewerFocused(...)` guard before handling `ArrowLeft`/`ArrowRight`. |

**Score:** 7/10 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `src/renderer/lib/markdown.ts` | markdown-it sanitizer + fence copy metadata | ✓ VERIFIED | `html:false`, `data-copy-text`, and fenced renderer override present. |
| `src/renderer/components/workspace/turns/TurnTool.tsx` | tool card dispatch + card interactions | ⚠️ ORPHANED PARTIAL | Deck-jump wired; non-deck artifact reveal path absent for CHAT-01 behavior. |
| `src/main/transcript-store.ts` | 500ms debounced atomic transcript writes + flush | ✓ VERIFIED | `DEBOUNCE_MS=500`, write tmp+rename, `flushAllSync` on quit path. |
| `src/main/editmode-writer.ts` | EDITMODE parse + atomic merge write | ✓ VERIFIED | marker parse, merge, `.tmp.editmode` + rename, no-marker no-op. |
| `src/main/tweaks-bridge.ts` | 250ms debounce + ACP notice + renderer notice | ✓ VERIFIED | `DEBOUNCE_MS=250`, `sendPrompt(...)`, `tweaks:notice` push. |
| `src/main/export-detector.ts` | recursive pptx path detection | ✓ VERIFIED | recursive scanner with `.pptx` regex extraction. |
| `src/renderer/lib/keyboard.ts` | focus-aware shortcut routing | ⚠️ ORPHANED PARTIAL | Shortcut map exists but Cmd/Ctrl+B behavior diverges from requirement contract. |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `Chat.tsx` | `TurnAssistant/TurnTool/TurnSystem/TurnUser` | turn-kind dispatcher | WIRED | Switch dispatch present for history + current entries. |
| `TurnAssistant.tsx` | `renderMarkdown` | sanitized HTML renderer | WIRED | `dangerouslySetInnerHTML` uses `renderMarkdown(turn.text)`. |
| `Composer Stop button` | `cancelTurn` in main | `chat:stop` IPC | WIRED | `chatStop` invoke in renderer and handler wiring in `ipc.ts`/`index.ts`. |
| `TweaksToggle.tsx` | `tweaks:set-keys` | postMessage -> preload IPC | WIRED | Origin-pinned listener forwards `__edit_mode_set_keys`. |
| `acp-manager.ts` | `export:detected` | detectExportPath in tool completion | WIRED | Completed `tool_call_update` runs detector and pushes event. |
| `Workspace open-existing` | fresh ACP session | `workspace:open-existing` | NOT_WIRED | Handler uses warm-reuse-capable `acquireAcpSession`; freshness not enforced. |
| `Chat artifact card` | `showItemInFolder` | renderer->main reveal IPC | NOT_WIRED | Non-deck branch in `TurnTool.tsx` is no-op. |
| `Cmd/Ctrl+B` | back-to-gallery navigation | keyboard dispatcher | NOT_WIRED | Keybinding routes to `toggleChatCollapsed`, not gallery navigation. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| --- | --- | --- | --- | --- |
| `Chat.tsx` transcript persistence | `entriesBySlug` -> `transcriptWrite` payload | ACP chunk stream + transcript history store | Yes | ✓ FLOWING |
| Tweaks system notice row | `payload.edits` in `onTweaksNotice` | `tweaks-bridge.ts` after merged write | Yes | ✓ FLOWING |
| Export toast path | `absPath` | `acp-manager.ts` detector on completed tool updates | Yes | ✓ FLOWING |
| Open-existing session handoff freshness | session runtime choice | `acquireAcpSession` reuse logic | No (freshness not guaranteed) | ✗ DISCONNECTED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Phase runtime spot-checks | Not run | Requires interactive Electron UI + ACP runtime; verifier did static wiring checks only | ? SKIP |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| `WORKSPACE-02` | `04-01` | Stream user/assistant/tool/artifact messages | ✓ SATISFIED | Turn reducer and turn-kind render dispatch in `Chat.tsx`. |
| `CHAT-01` | `04-01` | Markdown/tool cards/file artifact reveal links | ✗ BLOCKED | Markdown + cards exist; generic file reveal from chat artifacts is not wired. |
| `CHAT-02` | `04-02` | Stop/interrupt in-flight work | ✓ SATISFIED | Stop button visibility + `chat:stop` IPC path + cancel state badges. |
| `CHAT-03` | `04-02` | Hover copy per message | ✓ SATISFIED | `CopyMessageButton` mounted in user and assistant turns. |
| `CHAT-04` | `04-02` | Auto-scroll + pause + jump pill | ✓ SATISFIED | Scroll proximity state + `JumpToLatestPill` in `Chat.tsx`. |
| `ITERATE-01` | `04-02` | Conversational iteration without manual reload | ? NEEDS HUMAN | Requires end-to-end UI run against real ACP session/deck writes. |
| `OPEN-01` | `04-03` | Open existing starts fresh ACP session + handoff | ✗ BLOCKED | Open-existing does not force fresh runtime; warm reuse path remains possible. |
| `OPEN-02` | `04-03` | Persisted transcript shown on reopen | ✓ SATISFIED | Transcript read/hydrate + divider + system row wiring present. |
| `TWEAKS-01` | `04-04` | Tweaks disabled until available event | ✓ SATISFIED | `TweaksToggle` disabled until `__edit_mode_available`. |
| `TWEAKS-02` | `04-04` | Toggle on sends activate event | ✓ SATISFIED | Posts `__activate_edit_mode` with origin pin. |
| `TWEAKS-03` | `04-04` | Toggle off sends deactivate event | ✓ SATISFIED | Posts `__deactivate_edit_mode`. |
| `TWEAKS-04` | `04-04` | Merge edits, persist, and notify ACP | ✓ SATISFIED | `writeMergedEditmode` + debounce + `sendPrompt` notice. |
| `TWEAKS-05` | `04-04` | Decks without bridge remain disabled but usable | ? NEEDS HUMAN | Disabled logic exists; interaction continuity needs UI validation. |
| `EXPORT-01` | `04-05` | Export button delegates via synthetic prompt | ✓ SATISFIED | Verbatim export message in `ExportButton.tsx`. |
| `EXPORT-02` | `04-05` | Success toast + reveal in file manager | ✓ SATISFIED | Export detected push + `ExportToast` + main `shell.showItemInFolder`. |
| `KBD-01` | `04-06` | Core shortcuts (incl Cmd/Ctrl+B behavior) | ✗ BLOCKED | Cmd/Ctrl+B behavior differs from documented requirement contract. |

Orphaned phase requirements in `REQUIREMENTS.md`: **none** (all Phase 4 IDs are claimed by at least one plan).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| --- | --- | --- | --- | --- |
| None | - | - | - | No TODO/FIXME/placeholder stubs were found in phase-owned implementation files. |

### Gaps Summary

Phase 4 delivers most of the implementation surface (streaming chat, tweaks, transcript persistence, export flow), but three contract-level items remain unmet:
- Open-existing does not guarantee a fresh ACP session.
- Keyboard shortcut mapping diverges from documented `KBD-01` semantics (`Cmd/Ctrl+B`).
- Chat artifact reveal-to-OS flow required by `CHAT-01` is not wired for non-deck artifacts.

These are blocker-level because they affect explicit requirement contracts, not cosmetic behavior.

---

_Verified: 2026-04-28T16:52:28Z_
_Verifier: Claude (gsd-verifier)_
