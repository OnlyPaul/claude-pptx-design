---
phase: 04
fixed_at: 2026-04-28T17:30:05Z
review_path: .planning/phases/04-streaming-tweaks-open-export/04-REVIEW.md
iteration: 1
findings_in_scope: 2
fixed: 2
skipped: 0
status: all_fixed
---

# Phase 04: Code Review Fix Report

**Fixed at:** 2026-04-28T17:30:05Z
**Source review:** `.planning/phases/04-streaming-tweaks-open-export/04-REVIEW.md`
**Iteration:** 1

**Summary:**
- Findings in scope: 2
- Fixed: 2
- Skipped: 0

## Fixed Issues

### CR-01: Fresh-session teardown can trigger unintended ACP respawn

**Files modified:** `src/main/acp-manager.ts`
**Commit:** `4c3125b`
**Applied fix:** Marked forced open-existing teardown as intentional before kill by adding the slug to `terminalFailureSlugs`, and deferred `releaseSession`/terminal-failure cleanup ownership to `handleExit` to prevent crash-retry respawn races.

### WR-01: Generic file reveal IPC accepts unvalidated renderer path

**Files modified:** `src/main/index.ts`
**Commit:** `ebb0075`
**Applied fix:** Hardened `fileReveal` to require an absolute path rooted under `${repoRoot}/output/` before invoking `shell.showItemInFolder`.

---

_Fixed: 2026-04-28T17:30:05Z_  
_Fixer: Claude (gsd-code-fixer)_  
_Iteration: 1_
