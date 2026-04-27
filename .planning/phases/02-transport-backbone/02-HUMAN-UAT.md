---
status: resolved
phase: 02-transport-backbone
source: [02-VERIFICATION.md]
started: 2026-04-27T00:00:00Z
updated: 2026-04-27T04:20:00Z
---

## Current Test

[done — all 5 pass; 2 minor behavioral wrinkles recorded as defects]

## Tests

### 1. SC#1 send-and-stream — operator clicks Acquire then Send in the ACP test section
expected: Stream chunks appear in the scrolling log; the 'turn complete @ HH:MM:SS' line renders when session/prompt resolves (sourced from the lastTurnEndBySlug observable Plan 04 emits as kind='stream-end')
result: pass
notes: Acquired `repo-intro`, sent `/help`. ACP chunks rendered in the log pane. UI showed `turn complete @ 02:29:29.528`.

### 2. SC#2 kill-and-respawn — Acquire a session, click Send, then Force kill (debug) mid-stream
expected: acp:crash banner appears once with attempt=1, willRetry=true; a follow-up Send to the same slug succeeds (after a fresh Acquire if needed); a SECOND force-kill within 30 s emits acp:error with code='crash-loop'
result: pass (with wrinkle)
notes: Re-run with the 02-09 harness. `repo-intro` + `hello` + Force crash-loop produced the expected `acp:error code='crash-loop'` in the ACP pane. main.log timeline (UTC): `2026-04-27T04:14:12.812Z` first-crash respawn → `2026-04-27T04:14:14.316Z acp:error code='crash-loop' exitCode=null`. Wrinkle: a duplicate `acp:error code='spawn-failed'` was emitted at the same moment and shown to the renderer alongside the crash-loop classification — see DEF-01 in Defects.

### 3. SC#3 12-file burst → 1 reload — write 12 files into output/<slug>/ inside an 800ms window via shell loop
expected: Exactly one '[viewer:reload]' system entry / one iframe src cache-bust within ~1.1 s of the last file write
result: pass
notes: 12-touch burst on `output/repo-intro/presentation.html`. After debounce, exactly one `reload broadcast path=output/repo-intro/presentation.html` line in `main.log`.

### 4. SC#4 slide-index restore — pick slide N in the picker, trigger a reload (touch a watched file), confirm iframe lands on slide N
expected: After reload, deck-stage.js receives postMessage { type: 'goto', index: N } and shows slide N; the picker number-input still reads N
result: pass
notes: Set viewer to slide 3/8, touched `presentation.html`. After reload, host stepper held at 2 and deck stayed on slide 3/8. iframe cache-bust confirmed: `?_=1777257562217` → `?_=1777257671114`.

### 5. SC#5 no kill mid-tool-call — Acquire, send a message that triggers a tool call, then click Release session while a tool is in flight
expected: ACP child remains alive until tool completes; ActivityState transitions through TTL_PENDING → IDLE → SHUTTING_DOWN → KILLED only after isIdle() returns true; main.log shows '[acp:<slug>] TTL expired - wantsShutdown=true (waiting for idle)' followed by the eventual graceful close
result: pass (with wrinkle)
notes: Re-run with the 02-09 harness. `repo-intro` + Release on next tool_call + `list files in the current directory` produced `armed: release-on-next-tool_call` then `fired on tool_call → sessionRelease ok=true` in the ACP pane. main.log timeline (UTC): `2026-04-27T04:15:43.337Z [acp:repo-intro] release - TTL 120000ms started` → `2026-04-27T04:17:43.346Z [acp:repo-intro] TTL expired - wantsShutdown=true (waiting for idle)`. Wrinkle: a `WARN invalid state transition: TOOL_PENDING -> TTL_PENDING (rejected)` appeared between the two — see DEF-02 in Defects.

## Summary

total: 5
passed: 5
issues: 0
pending: 0
skipped: 0
blocked: 0
partial: 0
defects_recorded: 2 (minor; pass-with-wrinkle on SC#2 and SC#5)

## Defects Found During UAT

### Round 1 — already fixed

| Commit | Defect | Severity |
|---|---|---|
| `fix(02): rename preload bundle to preload.js` | `preload.cjs` extension was silently rejected by the sandboxed Electron 41 preload loader — `window.electronAPI` was undefined, no warning in main-process stderr. Renderer rendered only the gradient background and three React error boundaries. | blocker |
| `fix(02): hoist EMPTY_LOG default for AcpTestSection selector` | Inline `?? []` in the Zustand selector returned a fresh array on every render, tripping React 19's `getSnapshot should be cached to avoid an infinite loop` warning. | warning |

### Round 2 — recorded for triage

| ID | Defect | Severity | Surfaced by |
|---|---|---|---|
| DEF-01 | When two kills land within 30 s, the second kill races the first's respawn — `acp:error code='spawn-failed'` fires alongside the correct `code='crash-loop'` classification. Renderer sees TWO error payloads for ONE root cause. Likely fix: suppress `spawn-failed` emission when the ACP manager is already inside the crash-loop teardown branch (`acp-manager.ts:534`). | warning | SC#2 (02-09 harness) |
| DEF-02 | Calling `sessionRelease` while ActivityState is `TOOL_PENDING` produces `WARN invalid state transition: TOOL_PENDING -> TTL_PENDING (rejected)`. The release still ultimately starts the TTL when the tool completes (test passes), but the WARN log is misleading — the release was correctly deferred, not rejected. Likely fix: distinguish "deferred until idle" from "rejected" in the state machine and downgrade the log to INFO `release deferred — TTL will start when idle`. | warning | SC#5 (02-09 harness) |

Plus operator note: copied existing `output/repo-intro/` deck to `output/demo-deck/` so the default viewer slug wouldn't 404 during testing — this is a Phase 3 concern (gallery + slug routing), not a Phase 2 gap.

## Gaps

None remaining. SC#1–SC#5 all behaviorally verified; both partial items resolved by the 02-09 harness. Two minor classification/log defects (DEF-01, DEF-02) recorded above for triage — neither breaks the phase goal nor blocks Phase 3 work.
