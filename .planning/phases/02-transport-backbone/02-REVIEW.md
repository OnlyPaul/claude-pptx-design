---
phase: 02-transport-backbone
reviewed: 2026-04-27T00:00:00Z
depth: standard
files_reviewed: 16
files_reviewed_list:
  - src/main/acp-bridge.ts
  - src/main/acp-manager.ts
  - src/main/activity-state.ts
  - src/main/file-watcher.ts
  - src/main/http-server.ts
  - src/main/index.ts
  - src/main/ipc.ts
  - src/main/log-sink.ts
  - src/main/session-store.ts
  - src/main/single-instance.ts
  - src/preload/index.ts
  - src/renderer/App.tsx
  - src/renderer/store/acp-store.ts
  - src/renderer/store/viewer-store.ts
  - vite.main.config.ts
  - package.json
findings:
  blocker: 4
  warning: 11
  total: 15
status: issues_found
---

# Phase 2: Code Review Report

**Reviewed:** 2026-04-27
**Depth:** standard
**Files Reviewed:** 16
**Status:** issues_found

## Summary

The Phase 2 transport backbone is well structured: contextIsolation/sandbox are on, the preload exposes only typed wrappers (no `ipcRenderer` leak), the path-traversal guard is correctly anchored, message-event origin checks are present, and the single-instance lock is acquired synchronously before any side-effects. However, the ACP lifecycle handling has several real correctness defects:

- `handleExit` does not honor the "owner replaced this runtime" case (BL-01) and will spuriously respawn an orphaned child after `acquireAcpSession` cleans up a non-reusable entry.
- `handleExit` does not stop the per-slug file watcher on terminal failure paths (auth/crash-loop/spawn-failed), so the watcher leaks after the session entry is gone (BL-02).
- The TTL teardown path closes stdin then sends SIGTERM after 2 s, but never escalates to SIGKILL — contradicting the documented stdin→SIGTERM→SIGKILL ordering (BL-03).
- Renderer-bound IPC types silently drop the `reason` field that the main process returns from `sessionAcquire` (BL-04), so the renderer can never distinguish `busy` / `shutting-down` / `invalid-slug` despite the comment claiming it can.

A handful of secondary issues — `crashTimesBySlug` slow leak, redundant double-transition in `noteChunk`, broad WS broadcast scope, suspicious major-version pins in `package.json` — are filed as warnings.

No hardcoded secrets, no `eval`/`exec`, no `nodeIntegration`, no missing origin checks. `shell:false`, `windowsHide:true`, `detached:false` on the spawn are all correct.

## Blockers

### BL-01: Orphaned child exit causes spurious respawn after acquire-replace

**File:** `src/main/acp-manager.ts:130-139` and `src/main/acp-manager.ts:488-553`
**Issue:** When `acquireAcpSession` finds an existing session in a non-reusable state (`SHUTTING_DOWN`/`KILLED`/`SPAWNING`), it deletes the entries and returns `{ ok: false, reason: 'shutting-down' }`:

```ts
if (!REUSABLE_STATES.includes(current as ReusableState)) {
  releaseSession(slug);
  runtimes.delete(slug);
  ...
  return { ok: false, reason: 'shutting-down' };
}
```

The bridge's `child.on('exit', ...)` handler is still attached and will fire later. When it does, `handleExit` runs with `getSession(rt.slug)` returning `undefined`. The code at lines 497-501 only handles the `entry.activity.state === 'SHUTTING_DOWN'` case when entry exists:

```ts
const entry = getSession(rt.slug);
const wasGracefulRequest = entry?.activity.wantsShutdown === true;
if (entry?.activity.state === 'SHUTTING_DOWN') {
  transition(entry.activity, 'KILLED');
}
```

With `entry === undefined`, `wasGracefulRequest` is `false`, neither `terminalFailureSlugs` nor the `AUTH_FAIL_PATTERN` branch is taken, so we fall through to line 527-552: a crash event is pushed to the renderer and **`spawnAndInitialize` is called to respawn the orphaned slug**. This re-creates a session for a slug that the user did not re-acquire, leaks the bridge child, and racily trips the `liveSessionCount() >= MAX_LIVE_SESSIONS` gate against a future legitimate acquire.

**Fix:** Detect the orphaned case (entry deleted before exit) and short-circuit before the crash/respawn logic. One option:

```ts
function handleExit(rt, code, signal) {
  void logLine('INFO', `[acp:${rt.slug}]`, `child exit code=${code} signal=${signal}`);
  if (rt.heartbeatTimer) clearInterval(rt.heartbeatTimer);
  rejectPending(rt, new Error(`acp child exited code=${code} signal=${signal}`));

  const entry = getSession(rt.slug);

  // If the runtime registry no longer points at THIS rt (or the entry has
  // been cleared), this is an orphaned exit from a session we already
  // disowned via acquireAcpSession's non-reusable-state cleanup. Do not
  // respawn or emit a crash event.
  if (!entry || runtimes.get(rt.slug) !== rt) {
    void stopWatcher(rt.slug);
    return;
  }
  // ... existing logic
}
```

---

### BL-02: File watcher leaks on terminal-failure exit paths

**File:** `src/main/acp-manager.ts:506-538` and `src/main/index.ts:157-163`
**Issue:** `index.ts` starts the per-slug file watcher on `sessionAcquire` success:

```ts
sessionAcquire: async (slug) => {
  const result = await acquireAcpSession(slug, getMainWebContents);
  if (result.ok) startWatcher(slug);
  ...
}
```

But `handleExit`'s terminal branches — `terminalFailureSlugs` (timeout / spawn-failed), `AUTH_FAIL_PATTERN` (auth-not-configured), and `crash-loop` (>=2 crashes within 30 s) — call `runtimes.delete(rt.slug)` and `releaseSession(rt.slug)` without ever invoking `stopWatcher(slug)`. The watcher is only stopped from the `onTtlExpired` clean-shutdown branch and `stopAllWatchers()` at app quit.

After an auth-failure crash, the chokidar watcher continues to fire `viewer:reload` IPC events indefinitely, and the handle is a `Map` entry that no `acquireAcpSession` call will ever clean (because `if (watchers.has(slug)) return;`). The next acquire for the same slug silently reuses the orphaned watcher (which is wired to broadcast through `depsRef` set at boot, so it still works) — but the previous chokidar instance is never closed and its file handles leak across the app lifetime.

**Fix:** Stop the watcher in every terminal-exit branch, e.g. add `void stopWatcher(rt.slug);` at lines 509, 517, and 538, and consider centralizing it in a `terminateSession(rt.slug)` helper that wraps `runtimes.delete` + `releaseSession` + `stopWatcher` + `crashTimesBySlug.delete`.

---

### BL-03: TTL teardown never escalates SIGTERM to SIGKILL

**File:** `src/main/acp-manager.ts:602-611`
**Issue:** The shutdown poller follows the documented "stdin → SIGTERM" path but stops there:

```ts
rt.bridge.closeStdin();
await stopWatcher(slug);
setTimeout(() => {
  try {
    if (rt.bridge.child.exitCode === null && rt.bridge.child.signalCode === null) {
      rt.bridge.child.kill('SIGTERM');
    }
  } catch { /* ignore */ }
}, GRACEFUL_CLOSE_MS);
```

A child that ignores SIGTERM (common when the agent is in a stuck native call) is never escalated to SIGKILL on the per-session teardown path. The Phase 1 `terminateRegisteredChildren` handles SIGKILL only at app `before-quit`, so a stuck child after a TTL release lingers until the app exits — defeating the SESSION-02 idle-aware shutdown contract that this code claims to implement (review prompt explicitly mentions "stdin-close-then-SIGTERM-then-SIGKILL ordering").

**Fix:** Schedule a second `setTimeout` after another grace window that issues SIGKILL if `child.exitCode === null && child.signalCode === null`. Example:

```ts
setTimeout(() => {
  if (rt.bridge.child.exitCode === null && rt.bridge.child.signalCode === null) {
    try { rt.bridge.child.kill('SIGTERM'); } catch { /* ignore */ }
    setTimeout(() => {
      if (rt.bridge.child.exitCode === null && rt.bridge.child.signalCode === null) {
        try { rt.bridge.child.kill('SIGKILL'); } catch { /* ignore */ }
      }
    }, GRACEFUL_CLOSE_MS);
  }
}, GRACEFUL_CLOSE_MS);
```

---

### BL-04: `reason` field is dropped at the typed-IPC boundary

**File:** `src/main/ipc.ts:48-50`, `src/preload/index.ts:70-71`, `src/main/index.ts:157-163`
**Issue:** `acp-manager.acquireAcpSession` returns `{ ok: false, reason: 'invalid-slug' | 'shutting-down' | 'busy' | 'spawn-failed' }`. `index.ts` carefully forwards this with `return result.ok ? { ok: true } : { ok: false, reason: result.reason };` and the comment at lines 161-163 explicitly says "Fix W5: forward the optional reason so the renderer can distinguish 'busy', 'shutting-down', 'invalid-slug', 'spawn-failed'."

But the typed IPC contract truncates this:

```ts
// src/main/ipc.ts:48
sessionAcquire?: (slug: string) => Promise<{ ok: boolean }>;
```

```ts
// src/preload/index.ts:70-71
sessionAcquire: (slug: string) =>
  ipcRenderer.invoke('session:acquire', slug) as Promise<{ ok: boolean }>,
```

The wire payload still carries the `reason` (Electron IPC serializes the whole object), but the preload's `as Promise<{ ok: boolean }>` cast hides it from every renderer-side TypeScript caller. `App.tsx:42` reads `r.ok` only — the documented `reason` UX cannot be implemented as long as the type lies. This is exactly the kind of "string-literal channel" / typed-surface defect the review prompt called out.

**Fix:** Change both signatures to `Promise<{ ok: boolean; reason?: 'invalid-slug' | 'shutting-down' | 'busy' | 'spawn-failed' }>` and update `IpcDeps.sessionAcquire` accordingly. Use a shared `AcquireReason` union type imported by both sides to keep them in lockstep.

## Warnings

### WR-01: `crashTimesBySlug` leaks on the normal TTL-shutdown path

**File:** `src/main/acp-manager.ts:570-614`
**Issue:** `onTtlExpired` calls `releaseSession(slug)` (transitively in `handleExit`) but never deletes the slug's entry from `crashTimesBySlug`. The Map grows unboundedly across the lifetime of the app for a long-running user who acquires/releases many slugs. Crash counters are scoped per slug and a stale entry won't cause a false crash-loop trigger because the `recent.filter(t => Date.now() - t < RETRY_WINDOW_MS)` filter discards old entries on next access — but the Map itself is never cleaned.

**Fix:** Add `crashTimesBySlug.delete(rt.slug);` to the `wasGracefulRequest` branch (~line 522), and centralize cleanup in a `terminateSession` helper as suggested in BL-02.

---

### WR-02: `noteChunk` from SPAWNING immediately walks SPAWNING → IDLE → STREAMING

**File:** `src/main/activity-state.ts:85-92`
**Issue:**

```ts
if (s.state === 'SPAWNING' || s.state === 'IDLE') {
  transition(s, s.state === 'SPAWNING' ? 'IDLE' : 'STREAMING');
  if (s.state === 'IDLE') transition(s, 'STREAMING');
}
```

When a `session/update` arrives before `session/new` resolves (the documented case in `session-store.ts:35-38` for `available_commands_update`), `s.state === 'SPAWNING'` is true. The first transition lands at IDLE, then the second `if (s.state === 'IDLE')` is now true and immediately transitions to STREAMING. Then `spawnAndInitialize` line 372 forces another `transition(activity, 'IDLE')`. The state machine churns SPAWNING → IDLE → STREAMING → IDLE during boot for a benign notification — making downstream reasoning about "what state were we in when X happened" unreliable. Likely an unintended cascade.

**Fix:** Either pin the SPAWNING-case landing state explicitly:

```ts
if (s.state === 'SPAWNING') {
  transition(s, 'IDLE');
  return; // do not immediately walk to STREAMING - init code will manage
}
if (s.state === 'IDLE') {
  transition(s, 'STREAMING');
}
```

—or document the cascade as intended.

---

### WR-03: WS broadcast is global; iframe receives reloads for unrelated slugs

**File:** `src/main/http-server.ts:148-159`, `src/main/file-watcher.ts:90-110`
**Issue:** `broadcast(msg)` sends to every connected `/__live` client without filtering by slug. When a future Phase 3 supports two open decks in two iframes, both iframes will receive `{ type: 'reload', slug: 'A', ... }` and the deck-stage.js (out of review scope) must filter client-side. The renderer's `App.tsx:133-137` does filter the IPC channel, but the WS channel has no such guard. With `MAX_LIVE_SESSIONS = 1` today this is latent, but the design seam is fragile.

**Fix:** Either (a) accept it and document that broadcast scope == app scope until v2, or (b) gate WS connections to a slug via a query param (`/__live?slug=foo`) and store `slug` on the WebSocket so `broadcast` can filter. Option (b) avoids future surprises.

---

### WR-04: `flushQueue` drains after every enqueue; bounded-queue drop policy is effectively dead code

**File:** `src/main/acp-manager.ts:445-464`
**Issue:** Each `enqueueChunk` is followed immediately by `flushQueue(rt, entry, rt.getMainWebContents)`, which `drain`s the entire queue into `pushToRenderer`. Steady-state queue depth is ≤ 1, so the drop-oldest-non-essential policy in `BoundedQueue` (D-30) never engages in practice. The 200-line queue + classification machinery is largely ornamental until back-pressure is actually applied to the IPC channel (which Electron does not surface synchronously). At minimum, the WARN log at line 451 will essentially never fire.

**Fix:** Either (a) document explicitly that the queue is structural for a future back-pressure strategy and fine that it is currently a no-op; or (b) remove the drop accounting and use a plain array push + drain to avoid misleading reviewers about the back-pressure story.

---

### WR-05: Heartbeat timer can become a stale closure across crash respawn

**File:** `src/main/acp-manager.ts:374-382`, `src/main/acp-manager.ts:494`
**Issue:** The `setInterval` callback closes over the local `rt` and `activity`. On a graceful crash respawn (line 549), the new `spawnAndInitialize` creates a new `rt` and new `heartbeatTimer`. `handleExit` line 494 clears the OLD interval — good. But if `handleExit` ever fails to run (e.g., synchronous throw above the `clearInterval` line, or the bridge swallowing the `'exit'` event somehow), the old interval keeps firing and observing a `STREAMING` state on a dead rt. The current code is defensive enough, but the closure pattern is brittle.

**Fix:** Capture `slug` and look up the live `rt` via `runtimes.get(slug)` inside the interval body. Bail if `runtimes.get(slug) !== self` (where `self` is the captured rt at definition time).

---

### WR-06: Path-traversal guard does not surround `path.resolve` in try/catch

**File:** `src/main/http-server.ts:57-66`
**Issue:** `path.resolve(outputRoot, '.' + req.path)` can throw `ERR_INVALID_ARG_VALUE` for paths containing NUL bytes (`\0`, available via percent-encoded `%00` after Express decodes the URL). An exception in middleware bubbles to Express's default error handler, returning a 500 with a stack trace in dev (and an opaque 500 in production). Not exploitable for traversal — Express decodes `%00` to a null character, and `path.resolve` throws before the comparison runs — but it is an avoidable error path that the WARN log doesn't capture.

**Fix:** Wrap in try/catch and return 400:

```ts
let requested: string;
try {
  requested = path.resolve(outputRoot, '.' + req.path);
} catch {
  res.status(400).type('text/plain').send('bad request');
  return;
}
```

---

### WR-07: React list key collisions on chunked log entries

**File:** `src/renderer/App.tsx:91-100`
**Issue:**

```tsx
log.map((e) => (
  <div key={`${e.ts}-${e.kind}-${e.text.slice(0, 12)}`}>
```

Two events arriving in the same millisecond with identical kind and matching first 12 chars (highly likely for `agent_message_chunk` payloads beginning with `{"sessionUpdate"`) collide on the React key, triggering the duplicate-key warning and reconciliation glitches.

**Fix:** Add a monotonic counter to `LogEntry` and use it as the key, or `${e.ts}-${i}` from the `map` index (acceptable since the list is append-only-with-tail-eviction and never re-sorted).

---

### WR-08: `package.json` pins fictional/unreleased major versions

**File:** `package.json:43-53`
**Issue:** The dev-deps include `typescript: "^6.0.0"`, `vite: "^8.0.0"`, `electron: "^41.0.0"`, and `@biomejs/biome: "^2.0.0"`. As of the review date none of these majors exist on npm (current TS is 5.x, Vite is 6.x, Electron is 33.x, Biome is 1.x). `pnpm install` will either fail outright or silently resolve to a beta/RC release with unpredictable behavior. Either these are intentional "we will pin to whatever lands" placeholders that need a comment explaining the pre-release strategy, or they're typos.

**Fix:** If pinning to current stable, drop to the actual major numbers. If intentionally targeting upcoming releases, add a comment at the top of `package.json` (or in CONTRIBUTING) explaining the version-pinning policy and which prereleases are acceptable.

---

### WR-09: `acpSend` does not validate `slug` before dispatch

**File:** `src/main/acp-manager.ts:191-220`, `src/main/ipc.ts:66-69`
**Issue:** `sendPrompt(slug, msg)` uses `slug` only as a `Map.get` key without checking `isValidSlug`. A renderer (or compromised preload) could pass an arbitrary string and probe the map. Today this only gates "is there a runtime?" but the same untrusted-string is later interpolated into log messages (`[acp:${slug}]`) and into IPC push payloads, making the log line vulnerable to log-injection (newlines in slug → forged log lines) and the renderer payload taking on attacker-controlled `slug` values that downstream code may trust.

**Fix:** Validate slug at every IPC entrypoint that takes one, mirroring `acquireAcpSession`'s `isValidSlug` check. The cheapest version is to gate inside the `registerIpc` handlers in `ipc.ts:66-81`.

---

### WR-10: Spawn watchdog does not cover `session/new`

**File:** `src/main/acp-manager.ts:264-385`
**Issue:** The watchdog timer is cleared at line 360 — immediately after `await request(rt, 'initialize', ...)` — so a hang during `session/new` (line 365) is not bounded by `SPAWN_WATCHDOG_MS`. If the ACP child receives `initialize`, replies, then never responds to `session/new`, the `acquireAcpSession` Promise hangs indefinitely and the IPC handler that awaits it never resolves, leaking an Electron IPC handle.

**Fix:** Move the watchdog clear after the `session/new` await, or arm a second watchdog around the `session/new` call. A simple fix is to keep the `settled` flag set to false until line 384.

---

### WR-11: `closeStdin` in `shutdownAllAcpSessions` ignores active TOOL_PENDING work

**File:** `src/main/acp-manager.ts:242-246`, `src/main/index.ts:217-229`
**Issue:** `app.before-quit` calls `shutdownAllAcpSessions()` which closes stdin on every live session, including those currently in `TOOL_PENDING` (a write tool mid-burst). The Phase 2 plan's "never-kill-active-work" invariant is documented as TTL-bound — but on the actual quit path the agent's mid-tool write is interrupted, defeating SESSION-02's spirit. `terminateRegisteredChildren` then SIGTERMs the survivor.

This may be intentional (user-initiated quit overrides idle gating), but the comment block at `index.ts:212-216` claims the ordering is the SESSION-02-compliant graceful path. If quit-time waiting-on-idle is out of scope, that should be stated; if not, this is a missed invariant.

**Fix:** Either (a) add a comment explicitly noting that `before-quit` does NOT honor the activity-state idle gate (and document the rationale in CLAUDE/STATE), or (b) wait for `isIdle()` on each session up to a bounded budget (e.g., 5 s) before closing stdin.

---

_Reviewed: 2026-04-27_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
