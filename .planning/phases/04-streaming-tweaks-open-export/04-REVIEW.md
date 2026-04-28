---
phase: 04-streaming-tweaks-open-export
reviewed: 2026-04-28T16:48:29Z
depth: standard
files_reviewed: 11
files_reviewed_list:
  - src/renderer/components/chrome/Titlebar.tsx
  - src/renderer/components/workspace/Splitter.tsx
  - src/renderer/components/workspace/Viewer.tsx
  - src/renderer/components/workspace/WorkspaceView.tsx
  - src/renderer/lib/keyboard.ts
  - src/renderer/store/viewer-store.ts
  - src/renderer/store/workspace-store.ts
  - src/main/acp-manager.ts
  - src/main/index.ts
  - src/main/ipc.ts
  - src/preload/index.ts
findings:
  critical: 0
  warning: 3
  info: 0
  total: 3
status: issues_found
---

# Phase 04 Code Review Report

**Reviewed:** 2026-04-28T16:48:29Z  
**Depth:** standard  
**Files Reviewed:** 11  
**Status:** issues_found (advisory, non-blocking)

## Summary

Review focused on phase 04 source changes with emphasis on 04-06 commits (`95107f5`, `30afe02`). No ship-blocking security issues were found, but there are correctness/robustness risks in keyboard focus gating and ACP deferral logging lifecycle, plus no automated test coverage for the new behaviors.

## Warnings

### WR-01: Arrow-navigation hotkeys can fire from non-viewer iframes

**Classification:** WARNING  
**File:** `src/renderer/lib/keyboard.ts:16`  
**Issue:** `isViewerFocused()` returns `true` for any focused `IFRAME`, even when that iframe is not inside the viewer pane. This can route `ArrowLeft/ArrowRight` deck navigation while focus is in unrelated embedded content.  
**Fix:**
```ts
if (active.tagName === 'IFRAME') {
  return viewerEl.contains(active);
}
```

### WR-02: Deferral-log dedup state is not cleared on all teardown paths

**Classification:** WARNING  
**File:** `src/main/acp-manager.ts:125-126`  
**Issue:** `loggedDeferralBySlug` is only cleared when the idle-shutdown branch completes. On crash/auth/terminal teardown paths, entries can remain, suppressing future deferral logs for that slug and creating stale process-level state.  
**Fix:** Clear `loggedDeferralBySlug` in all terminal exit/cleanup branches (e.g., in `handleExit()` before each `return` after session teardown decisions).

### WR-03: No automated tests for newly added keyboard/fullscreen/error-dedup behavior

**Classification:** WARNING  
**File:** `src/renderer/lib/keyboard.ts:31-79`  
**Issue:** New user-input routing (`Cmd/Ctrl+B`, arrow navigation gating, fullscreen shortcuts) and ACP error dedup logic were added without test coverage; regressions here are likely to slip through manual checks.  
**Fix:** Add targeted tests for:
- `isViewerFocused()` focus matrix (viewer element, external iframe, input focus)
- shortcut dispatcher behavior (`Esc`, `f`, `Cmd/Ctrl+B`, arrows)
- `classifyAndEmitError()` dedup behavior for same-code and related-code pairs within/outside dedup window

---

_Reviewed: 2026-04-28T16:48:29Z_  
_Reviewer: Claude (gsd-code-reviewer)_  
_Depth: standard_
