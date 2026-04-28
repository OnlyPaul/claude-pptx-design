---
phase: 04-streaming-tweaks-open-export
reviewed: 2026-04-28T17:27:49Z
depth: standard
files_reviewed: 7
files_reviewed_list:
  - src/main/acp-manager.ts
  - src/main/index.ts
  - src/main/ipc.ts
  - src/preload/index.ts
  - src/renderer/lib/keyboard.ts
  - src/renderer/components/workspace/WorkspaceView.tsx
  - src/renderer/components/workspace/turns/TurnTool.tsx
findings:
  critical: 1
  warning: 1
  info: 0
  total: 2
status: issues_found
---

# Phase 04 Code Review Report

**Reviewed:** 2026-04-28T17:27:49Z  
**Depth:** standard  
**Files Reviewed:** 7  
**Status:** issues_found

## Summary

Review scope was limited to plan `04-07` implementation commits (`a591133`, `599614b`, `a9e641d`) and their touched source files. The phase closes the three contract gaps, but one teardown race in the new fresh-session path can cause unintended ACP respawn, and the new generic file reveal IPC lacks path hardening.

## Critical Issues

### CR-01: Fresh-session teardown can trigger unintended ACP respawn

**File:** `src/main/acp-manager.ts:864-869`  
**Classification:** BLOCKER  
**Issue:** `forceTeardownSessionForOpen()` removes runtime/session state before the child `exit` callback is guaranteed to run. If `handleExit()` fires after this early cleanup, it sees no session entry (`entry` undefined), treats the exit as a crash (`wasGracefulRequest` false), and can execute the retry branch that calls `spawnAndInitialize(...)`. This violates OPEN-01 freshness semantics and can create a phantom replacement session during open-existing.  
**Fix:**
```ts
// Mark this slug as an intentional terminal teardown before killing.
terminalFailureSlugs.add(slug);

// Do not release the session store entry here; let handleExit own final cleanup
// so it can observe wantsShutdown=true and short-circuit crash retry.
// releaseSession(slug) should run from the terminalFailureSlugs branch in handleExit.
```

## Warnings

### WR-01: Generic file reveal IPC accepts unvalidated renderer path

**File:** `src/main/index.ts:377-383`  
**Classification:** WARNING  
**Issue:** The new `fileReveal(absPath)` handler only checks non-empty string and directly calls `shell.showItemInFolder(absPath)`. Any renderer-provided path (including relative or unexpected locations) is accepted, which broadens IPC trust unnecessarily for a user-controlled input channel.  
**Fix:**
```ts
import path from 'node:path';

fileReveal: async (absPath: string) => {
  if (typeof absPath !== 'string' || !path.isAbsolute(absPath)) return { ok: false };
  if (!absPath.startsWith(path.join(repoRoot, 'output') + path.sep)) return { ok: false };
  shell.showItemInFolder(absPath);
  return { ok: true };
},
```

---

_Reviewed: 2026-04-28T17:27:49Z_  
_Reviewer: Claude (gsd-code-reviewer)_  
_Depth: standard_
