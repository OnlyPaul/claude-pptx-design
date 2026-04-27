---
plan: 02-09
phase: 02-transport-backbone
title: SC#2 + SC#5 deterministic harness
gap_closure: true
key_files:
  created: []
  modified:
    - src/renderer/App.tsx
commits:
  - "feat(02-09): add SC#2 + SC#5 deterministic harness buttons (PHASE-2-STUB)"
checks:
  typecheck: pass
  lint: pass (1 pre-existing INFO in http-server.ts, unrelated)
---

## Self-Check: PASSED

Two new PHASE-2-STUB debug buttons added to `SessionTestSection`, gated by `import.meta.env.DEV`:

1. **`Force crash-loop (2 kills <30s)`** — sequentially fires `sessionKillDebug(slug)` twice with a 1500 ms `setTimeout` gap. Both invocations log via `appendSystem` so the operator can correlate the resulting `acp:error code='crash-loop'` payload in the ACP log pane. SC#2 secondary branch is now reproducible without operator timing precision.

2. **`Release on next tool_call`** — registers a one-shot `window.electronAPI.onAcpChunk` listener via the existing Pattern B helper. When a chunk arrives with `payload.slug === slug && payload.kind === 'tool_call'`, the listener unsubscribes itself and immediately invokes `sessionRelease(slug)`. The "armed" → "fired on tool_call" log pair confirms the release was issued mid-tool-call. SC#5 mid-tool-call branch is now reproducible.

Both helpers compose existing `electronAPI` methods — no new IPC channels, no new types, no new agent surface. Removed in Phase 3 (SHELL-02) with the rest of PHASE-2-STUB. Comment markers in source preserve the removal contract.

## Acceptance evidence

Awaiting operator re-run of UAT items 2 + 5 with the new buttons. After confirmation, `02-HUMAN-UAT.md` items 2 and 5 move from `partial` to `pass` and the phase advances to `update_roadmap`.
