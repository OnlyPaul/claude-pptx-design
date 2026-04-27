---
status: partial
phase: 02-transport-backbone
source: [02-VERIFICATION.md]
started: 2026-04-27T00:00:00Z
updated: 2026-04-27T02:50:00Z
---

## Current Test

[done — 3 pass, 2 partial; see Gaps for routing decision]

## Tests

### 1. SC#1 send-and-stream — operator clicks Acquire then Send in the ACP test section
expected: Stream chunks appear in the scrolling log; the 'turn complete @ HH:MM:SS' line renders when session/prompt resolves (sourced from the lastTurnEndBySlug observable Plan 04 emits as kind='stream-end')
result: pass
notes: Acquired `repo-intro`, sent `/help`. ACP chunks rendered in the log pane. UI showed `turn complete @ 02:29:29.528`.

### 2. SC#2 kill-and-respawn — Acquire a session, click Send, then Force kill (debug) mid-stream
expected: acp:crash banner appears once with attempt=1, willRetry=true; a follow-up Send to the same slug succeeds (after a fresh Acquire if needed); a SECOND force-kill within 30 s emits acp:error with code='crash-loop'
result: partial
notes: First-kill path verified repeatedly — `killSessionForDebug` invoked, child `exit code=null signal=SIGKILL`, `crash detected - respawning (1 of 1, no auto-replay)`, followed by clean `session/new ok`. Crash-loop branch (second kill within 30 s window) NOT exercised — operator timing kept landing outside the retry window. Code path exists per 02-04-SUMMARY.md and verifier programmatic checks.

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
result: partial
notes: TTL graceful path log-verified — `release - TTL 120000ms started at 02:44:10.720` → `TTL expired - wantsShutdown=true (waiting for idle)` at `02:46:10.721`. Could NOT prove the release was issued WHILE a tool was in flight — by the time Release registered, the turn had already completed. Mid-tool-call timing not exercised.

## Summary

total: 5
passed: 3
issues: 0
pending: 0
skipped: 0
blocked: 0
partial: 2

## Defects Found During UAT (already fixed)

| Commit | Defect | Severity |
|---|---|---|
| `fix(02): rename preload bundle to preload.js` | `preload.cjs` extension was silently rejected by the sandboxed Electron 41 preload loader — `window.electronAPI` was undefined, no warning in main-process stderr. Renderer rendered only the gradient background and three React error boundaries. | blocker |
| `fix(02): hoist EMPTY_LOG default for AcpTestSection selector` | Inline `?? []` in the Zustand selector returned a fresh array on every render, tripping React 19's `getSnapshot should be cached to avoid an infinite loop` warning. | warning |

Plus operator note: copied existing `output/repo-intro/` deck to `output/demo-deck/` so the default viewer slug wouldn't 404 during testing — this is a Phase 3 concern (gallery + slug routing), not a Phase 2 gap.

## Gaps

- **SC#2 crash-loop branch** — second-kill-within-30s path is implemented (verified programmatically) but not behaviorally exercised. Operator timing made it impractical to hand-test.
- **SC#5 mid-tool-call release** — TTL deferred-teardown path is implemented and the graceful-shutdown half is log-verified, but the "release-while-tool-in-flight" precondition could not be reliably reproduced by hand.

Operator's recommendation: a tiny scripted harness in the stub UI — one button to fire two kills within 30 s after respawn (SC#2 crash-loop), and one button to issue Release immediately after the next `tool_call` chunk (SC#5 mid-tool-call). Removes timing from operator hands without violating Phase 1 D-no-tests (this is a debug helper, not a test scaffolding).
