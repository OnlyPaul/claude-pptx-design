---
status: partial
phase: 02-transport-backbone
source: [02-VERIFICATION.md]
started: 2026-04-27T00:00:00Z
updated: 2026-04-27T00:00:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. SC#1 send-and-stream — operator clicks Acquire then Send in the ACP test section
expected: Stream chunks appear in the scrolling log; the 'turn complete @ HH:MM:SS' line renders when session/prompt resolves (sourced from the lastTurnEndBySlug observable Plan 04 emits as kind='stream-end')
result: [pending]

### 2. SC#2 kill-and-respawn — Acquire a session, click Send, then Force kill (debug) mid-stream
expected: acp:crash banner appears once with attempt=1, willRetry=true; a follow-up Send to the same slug succeeds (after a fresh Acquire if needed); a SECOND force-kill within 30 s emits acp:error with code='crash-loop'
result: [pending]

### 3. SC#3 12-file burst → 1 reload — write 12 files into output/<slug>/ inside an 800ms window via shell loop
expected: Exactly one '[viewer:reload]' system entry / one iframe src cache-bust within ~1.1 s of the last file write
result: [pending]

### 4. SC#4 slide-index restore — pick slide N in the picker, trigger a reload (touch a watched file), confirm iframe lands on slide N
expected: After reload, deck-stage.js receives postMessage { type: 'goto', index: N } and shows slide N; the picker number-input still reads N
result: [pending]

### 5. SC#5 no kill mid-tool-call — Acquire, send a message that triggers a tool call, then click Release session while a tool is in flight
expected: ACP child remains alive until tool completes; ActivityState transitions through TTL_PENDING → IDLE → SHUTTING_DOWN → KILLED only after isIdle() returns true; main.log shows '[acp:<slug>] TTL expired - wantsShutdown=true (waiting for idle)' followed by the eventual graceful close
result: [pending]

## Summary

total: 5
passed: 0
issues: 0
pending: 5
skipped: 0
blocked: 0

## Gaps
