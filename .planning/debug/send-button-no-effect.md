---
status: investigating
trigger: "Seems like sending message doesn't work. I already hit the send button, but nothing happened."
created: 2026-04-29
updated: 2026-04-29
---

## Symptoms

- **Expected:** After typing a follow-up (e.g. "create light mode tweak") and clicking Send, the prompt is submitted, composer clears or shows progress, and chat/stream updates.
- **Actual:** User reports nothing happens after Send. Screenshot (ABOUT-THIS-APP / `about-this-app`): chat area still shows placeholder empty state; input still contains the prompt; **Stop** is visible; Send control appears dimmed/disabled.
- **Errors:** Not reported (check renderer + main logs).
- **Timeline / worked before:** Unknown.
- **Reproduction:** Open existing deck workspace (`about-this-app`), type follow-up in composer, click Send.

## Current Focus

- **hypothesis:** The id-mismatch fix solved one hang mode, but UX can still look like a dead send because `acp:send` waited for full turn completion and composer allowed submit while a turn was already active (`Stop` visible). That combination leaves no immediate chat feedback and can appear unresponsive.
- **next_action:** apply non-blocking `sendPrompt` IPC response + composer guard (`canStop`) and re-verify by reproducing in `about-this-app`.

## Evidence

- timestamp: 2026-04-29 — Read `Composer.tsx` `submit()`: sets `isSending` before `sessionAcquire` + `acpSend`; `finally` always clears `isSending`. Persistently dimmed Send + text left in field implies `acpSend` IPC never settled (hung promise), not a missing `finally`.
- timestamp: 2026-04-29 — Read `acp-manager.ts` `handleFrame`: JSON-RPC responses resolve `rt.pending` via `rt.pending.get(frame.id)`. Outbound `request()` registers with numeric `id` from `nextId++`. `JSON.parse` on ACP stdout can yield `id` as string; `Map` keys `5` and `"5"` are distinct → response never matches pending → `session/prompt` promise never resolves → `sendPrompt` / `acpSend` hang → matches UI symptom (Stop can remain from session state while composer waits forever).
- timestamp: 2026-04-29 — Fix: normalize pending map keys with `rpcPendingKey(id) => String(id)` in both `request()` and `handleFrame()`; log WARN when a response id has no pending entry (was silent drop).
- timestamp: 2026-04-29 — User retest still reported "no response". Terminal output showed no new ACP error lines, suggesting a UX/control-flow issue remained despite the protocol id fix.
- timestamp: 2026-04-29 — Applied follow-up fix in `acp-manager.ts`: `sendPrompt()` now returns `{ ok: true }` immediately after dispatching `session/prompt` (fire-and-monitor), and handles completion/failure asynchronously to keep session status transitions + `stream-end`.
- timestamp: 2026-04-29 — Applied follow-up fix in `Composer.tsx`: block submit while `canStop` is true and show explicit guidance (`Agent is still running...`) so "send while active turn" no longer appears as a no-op.

## Eliminated

- Renderer forgetting `finally` — `Composer.tsx` uses `try/finally` with `setIsSending(false)`.
- `sessionAcquire` slow on warm path — warm reuse returns immediately `{ ok: true }`; hang must be after acquire on `acpSend` / `sendPrompt`.

## Resolution

- **root_cause:** Mixed issue: (1) JSON-RPC id type mismatch could hang `session/prompt`; and (2) even when dispatch succeeded, UI waited on turn completion and allowed submit during active turns, which can present as "send did nothing".
- **fix:** (a) normalized JSON-RPC pending ids; (b) made `sendPrompt` non-blocking at IPC boundary while preserving async turn-end bookkeeping; (c) disabled submit when `canStop` is active and surfaced explicit guidance in composer.
- **verify:** Restart app, open `about-this-app`, type follow-up, click Send. Expect: no dead button state, clear feedback if turn already active, and chat starts updating when chunks arrive. If still broken, inspect app log at `app.getPath('logs')/main.log` for `session/prompt failed` and `no matching pending request`.
