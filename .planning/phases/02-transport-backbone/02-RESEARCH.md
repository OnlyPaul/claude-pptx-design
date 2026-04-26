# Phase 2: Transport Backbone — Research

**Researched:** 2026-04-26
**Domain:** Electron main-process services — ACP child spawn + JSON-RPC NDJSON bridge, Express 5 + ws shared-port live-reload, chokidar 5 file watcher, per-slug ACP session lifecycle
**Confidence:** HIGH overall (ACP package source read directly; supporting libraries cross-referenced against npm registry + official docs)

## Summary

Phase 2 stands up four main-process services behind a throwaway stub renderer: (1) an ACP child per active deck slug, framed as JSON-RPC 2.0 over NDJSON on stdio; (2) a localhost Express 5 server bound to `127.0.0.1:0` with a single `WebSocketServer({ server })` sharing the port for `/__live` upgrades; (3) one chokidar 5 watcher per slug with `awaitWriteFinish` + a main-process trailing-edge debounce; (4) a per-slug session lifecycle manager (state machine + idle TTL + crash recovery + bounded outbound queue).

The mandate to read `@agentclientprotocol/claude-agent-acp@0.31.0` source was executed by `npm pack` (package not installed locally yet — Phase 1 deferred deps). Inspection of `dist/index.js`, `dist/acp-agent.js`, and the underlying `@agentclientprotocol/sdk@0.20.0` (`dist/acp.js`, `dist/stream.js`, `dist/schema/index.js`) yielded the canonical method names (`initialize`, `session/new`, `session/load`, `session/resume`, `session/prompt`, `session/cancel`, `session/update`, `session/request_permission`, `fs/read_text_file`, `fs/write_text_file`, `terminal/*`), the exact NDJSON wire framing (one `JSON.stringify(msg) + "\n"` per line; partial-line accumulation; `\n` split with the final partial line carried to the next chunk; `JSON.parse` failures logged and skipped), and several non-obvious behaviors that affect Phase 2 design. Most importantly: **the ACP bin redirects `console.log/info/warn/debug` to stderr** so stdout is guaranteed pure NDJSON — no log lines polluting the JSON-RPC channel. Equally important: **the bin keeps the process alive via `process.stdin.resume()` and shuts down cleanly on stdin EOF** — closing our end of stdin is the right way to ask for graceful exit, not SIGTERM-first.

**Primary recommendation:** Implement the ACP bridge as a single Node `child_process.spawn` of `<repoRoot>/node_modules/.bin/claude-agent-acp` (no `--cli`, no extra args, no shell), wire stdout through Node's `readline.createInterface` for `\n`-delimited frames, and treat each frame as a JSON-RPC envelope. Send `initialize → session/new → session/prompt → session/cancel → close-stdin` from main; relay `session/update` notifications to the renderer through a bounded queue (drop intermediate `agent_thought_chunk` / `agent_message_chunk` deltas first; preserve `tool_call`, `tool_call_update`, and the final `session/prompt` response). Build the file server as `http.createServer(express())` + `WebSocketServer({ server })` filtering `req.url` on the `upgrade` event for `/__live`; bind to `127.0.0.1:0`; use `express.static` with `dotfiles: 'deny'` plus a path-containment middleware. Watch with `chokidar.watch(scope, { ignored: [<regex>], ignoreInitial: true, awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 50 } })` and apply an 800 ms trailing-edge debounce on top. All of this must run from main; the renderer never sees Node primitives.

## User Constraints (from CONTEXT.md)

### Locked Decisions

The following decisions are LOCKED in `02-CONTEXT.md` (D-25..D-50). Plans must implement exactly these — no alternatives:

- **D-25** Module layout colocates under `src/main/` (flat, continuing Phase 1 D-02). Modules: `acp-manager.ts`, `acp-bridge.ts`, `http-server.ts`, `file-watcher.ts`, `session-store.ts`, `activity-state.ts`, `log-sink.ts`, `single-instance.ts`, `ipc.ts`. Do NOT introduce an `electron/` subfolder.
- **D-26** Dedicated `src/main/ipc.ts` registers every channel and exports a typed channel map; preload re-uses the same map.
- **D-27** One ACP child per active deck slug, no multiplexing. Spawn via Node `child_process.spawn`, NOT Electron `UtilityProcess`. Register every spawned child with Phase 1's `registerChildProcess`.
- **D-28** Resolve the ACP bin from `<repoRoot>/node_modules/.bin/claude-agent-acp` (`.cmd` on Windows). Do not rely on PATH. Use the package's exported TypeScript types for payload typing; do not import its runtime API.
- **D-29** Read `child.stdout` through a streaming line-splitter (`readline.createInterface` or small Transform). Each NDJSON line is parsed; parse failures are logged and skipped. Outbound: `child.stdin.write(JSON.stringify(msg) + "\n")`.
- **D-30** Bounded outbound queue (main → renderer) capacity **256 chunks per session**. Drop OLDEST non-essential chunks (intermediate reasoning tokens / telemetry); keep `tool_call`, `tool_call_update`, and stream-end markers. Read pipe never paused. Log `dropped_chunks` counter.
- **D-31** Stderr piped into a 4 KB rolling buffer. On non-zero exit OR no stdout within **10 s** of spawn, emit typed IPC `acp:error` with `{ code: 'auth-not-configured' | 'spawn-failed' | 'crash' | 'timeout', stderrTail, exitCode }`. Pattern-match stderr tail with `/authentication|api[_ ]key|credentials|unauthorized/i` to distinguish `auth-not-configured`.
- **D-32** Auto-respawn cap = **1 retry within 30 s per slug**. On crash: log → emit `acp:crash` → respawn → replay deck-context handoff if one was in flight. Second crash within 30 s ⇒ `acp:error { code: 'crash-loop' }` with no further retries.
- **D-33** Spawn env constructed explicitly: copy `process.env`, set `PATH` from Phase 1's persisted `userData/config.json`, remove `ELECTRON_RUN_AS_NODE`, set `cwd` to absolute repo root. NEVER `shell: true`.
- **D-34** Sessions keyed by `<deck-slug>` in a main-process Map. `MAX_LIVE_SESSIONS = 1`: a second slug request waits behind the SESSION-02 "defer teardown until idle" path. Old session never killed mid-tool-call.
- **D-35** Per-session `ActivityState` with states `SPAWNING → IDLE → STREAMING → TOOL_PENDING → IDLE → TTL_PENDING → SHUTTING_DOWN → KILLED`. Out-of-order transitions logged WARN. `isIdle()` returns true only when state is `IDLE` AND `pendingToolCalls.size === 0` AND no in-flight stream chunk in the last 250 ms. Lives in `src/main/activity-state.ts`.
- **D-36** TTL = **120 s** (REQUIREMENTS SESSION-01). Per-session `setTimeout` started on IPC `session:released`. Cancel on IPC `session:acquired` for the same slug. TTL sets `wantsShutdown = true`; clean-shutdown poller waits for `isIdle()`. **No 30 s hard kill watchdog in v1.**
- **D-37** Single Express 5 + ws on one port. `http.createServer(app)`, one `WebSocketServer({ server })`. Bind `127.0.0.1:0`; emit IPC `server:ready { port }`.
- **D-38** Static root = `path.join(repoRoot, 'output')`. `express.static(outputRoot, { dotfiles: 'deny', etag: true, maxAge: 0 })` + a separate guard middleware that resolves the requested path via `path.resolve` and asserts it starts with `outputRoot + path.sep` (return 403 otherwise).
- **D-39** Explicit MIME for `.js` (`application/javascript`) and `.wasm` (`application/wasm`); rely on defaults otherwise. Per-response CSP: `default-src 'self' 'unsafe-inline' 'unsafe-eval'; font-src 'self' https://fonts.gstatic.com https://fonts.googleapis.com https://api.fontshare.com data:; img-src 'self' data: blob:; connect-src 'self' ws://127.0.0.1:*`.
- **D-40** WS endpoint = `/__live`. Filter `pathname === '/__live'` on the `upgrade` event; reject all others.
- **D-41** One chokidar 5 watcher per active slug, scoped `output/<slug>/`, `ignored: [/screenshots\//, /\.transcript\.json(\.tmp)?$/, /\.bak$/]`, `ignoreInitial: true`, `awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 50 }`. Started when slug becomes active; stopped when slug fully exits after TTL teardown.
- **D-42** Debounce window = **800 ms trailing-edge** at the main-process level on top of chokidar's 300 ms `awaitWriteFinish`. Consciously deviates from REQUIREMENTS LIVE-01 (300–500 ms guidance). Rationale must appear in PLAN.md so the verifier accepts the deviation.
- **D-43** Reload payload = WS broadcast `{ type: 'reload', slug, path, ts }`. Existing `assets/viewer.html` not modified.
- **D-44** Slide-index restore: renderer keeps `viewer.<slug>.currentSlideIndex` in Zustand. On WS reload, after iframe `load` event, post `{ type: 'goto', index }` to the iframe; existing `<deck-stage>.goTo(index)` API handles it. **No deck-side changes.**
- **D-45** Stub `App.tsx` has three sections (ACP test / Viewer test / Session test), no styling beyond Tailwind defaults. Mark with `// PHASE-2-STUB: remove in Phase 3 (SHELL-02)`.
- **D-46** `assets/viewer.html` and `assets/deck-stage.js` are **NOT modified in Phase 2**. The stub iframe loads `presentation.html` directly; picker chrome lives above the iframe in the renderer.
- **D-47** Replace Phase 1's empty `electronAPI` with the typed channel surface (see CONTEXT.md D-47 for the full request/response + push event tables). Never expose `ipcRenderer` itself; each `on*` helper returns its own unsubscribe.
- **D-48** Centralized log sink in `src/main/log-sink.ts`. Writes to `app.getPath('logs')` with tags `[main]`, `[acp:<slug>]`, `[server]`, `[watcher:<slug>]`, `[ipc]`. 5 MB cap, single rolled file. ACP child stderr always written via the sink. Renderer `console.error` NOT routed in Phase 2.
- **D-49** `app.requestSingleInstanceLock()` at startup. If lock fails, focus existing window via `second-instance` and `app.quit()`. Wired into `src/main/single-instance.ts`, called from the very top of `app.whenReady()` BEFORE `resolveAndPersistPaths`.
- **D-50** Heartbeat: log-only in Phase 2. If no `acp:chunk` in 30 s while `STREAMING`, log WARN. No user-facing UI heartbeat in this phase.

### Claude's Discretion

- Exact file names within plan-phase wave breakdown (D-25 lists module names, but the planner can split them across waves).
- Vite-config tweaks for chokidar/ws/express bundling — see "Vite Main-Bundle Config" section below for prescriptive guidance.
- Tiny ad-hoc EventEmitter for IPC fanout vs. composing around `webContents.send` directly.
- Specific stub UI styling (placeholder text, layout — anything readable is fine).
- Test scaffolding (no formal unit-test framework per Phase 1 D-no-tests; verification is via manual run + the phase verifier).

### Deferred Ideas (OUT OF SCOPE)

- Pre-warming ACP session on gallery load (Pitfall #15) — Phase 3.
- EDITMODE block rewrite + atomic write + mtime guard (TWEAKS-04) — Phase 4.
- Transcript persistence (`.transcript.json`) — Phase 4 with OPEN-02. Phase 2 only adds the dotfile-block in `express.static`.
- Polished error/banner/heartbeat UI — Phase 3 (Bootstrap) and Phase 4 (chat).
- Auto-update via `update-electron-app` — not Phase 2.
- Universal macOS binary — Phase 1 deferred.
- UtilityProcess pool — STACK.md §4 alternative; not adopted in v1.
- Hot-swap reload for minor edits — defer to v2.
- Routing renderer `console.error` to log sink — defer to Phase 3.
- Multi-window — out of scope for v1 (ARCHITECTURE §7.3).

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ACP-01 | Spawn `claude-agent-acp` from main; bridge JSON-RPC stdio over IPC | ACP Protocol Reference §1–§3; NDJSON Framing Pattern; "Vite Main-Bundle Config" |
| ACP-02 | One session per deck; lifecycle owned by main | Session-state machine pattern (D-35); ACP `session/new` shape |
| ACP-03 | No fork/patch; vanilla `.claude/` config preserved | Spawn env recipe in "Code Examples"; ACP bin unchanged from upstream |
| ACP-04 | Auth-not-configured → typed UI error from stderr | `acp-bin-stdout-purity` finding (stderr is the auth-error channel); D-31 stderr buffer + pattern match |
| ACP-05 | Crash recovery: 1 retry within 30 s + banner | "ACP Lifecycle: Spawn / Crash / Shutdown" §4; D-32 |
| ACP-06 | Stdout drain + bounded queue + drop-oldest | NDJSON Framing Pattern; "Don't Hand-Roll" entry on backpressure; D-30 |
| VIEWER-01 | Localhost HTTP server on `127.0.0.1:0` rooted at `output/` | "Express+ws Shared Port Pattern"; D-37/D-38 |
| VIEWER-02 | chokidar watcher → WS bridge to viewer iframe | "chokidar 5 Watch Recipe"; D-41 |
| LIVE-01 | Debounced auto-reload | D-42 (800 ms trailing-edge); justification logged in PLAN.md |
| LIVE-02 | Slide picker + slide-index restore across reload | D-44; existing `<deck-stage>.goTo` API (codebase ARCHITECTURE.md) |
| SESSION-01 | Idle TTL warm-session reuse | D-34/D-35/D-36; lifecycle state machine |
| SESSION-02 | "Never kill active work" — defer teardown until idle | `isIdle()` predicate (D-35); shutdown poller (no hard kill) |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|--------------|----------------|-----------|
| ACP child spawn + stdio framing | **Main (Node)** | — | Renderer is sandboxed; only main has `child_process` |
| Per-session activity state machine | **Main** | — | Owns the source of truth; renderer reads via IPC events |
| HTTP file server + WS upgrade | **Main** | — | Needs raw `net.Server`; sandboxed renderer cannot bind ports |
| chokidar file watcher | **Main** | — | Needs `fs.watch` / native bindings unavailable to renderer |
| Live-reload signal | Main → **Iframe (browser-tier WS client)** | Renderer | The deck iframe runs at `http://127.0.0.1:port`; WS goes directly to it. Renderer relays the same event to update Zustand store, but the iframe reload itself is browser-tier |
| Slide-index store | **Renderer (Zustand)** | Iframe (postMessage) | Renderer owns UI state; iframe receives `goto` postMessage on reload |
| Single-instance lock | **Main** | — | `app.requestSingleInstanceLock()` only available on `app` |
| Log sink | **Main** | — | File I/O; renderer doesn't write logs in Phase 2 |
| Stub renderer UI | **Renderer (React)** | — | Throwaway; replaced in Phase 3 |

## Standard Stack

### Core (locked in CONTEXT.md — confirm or refute)

All versions verified against npm registry on 2026-04-26.

| Library | Locked Version | Verified Latest | Purpose | Status |
|---------|---------------|------------------|---------|--------|
| `@agentclientprotocol/claude-agent-acp` | 0.31.0 | 0.31.0 (2026-04-24) | ACP adapter binary + types | ✓ CONFIRMED. Source read; method names + framing extracted (see "ACP Protocol Reference") `[VERIFIED: npm view @agentclientprotocol/claude-agent-acp@0.31.0]` |
| `chokidar` | ^5 | 5.0.0 | Cross-platform file watcher | ✓ CONFIRMED. ESM-only, Node 20+ — fine in Electron 41 (Node 24). `[VERIFIED: npm view chokidar version]` |
| `ws` | ^8 | 8.20.0 | WebSocket server (live reload) | ✓ CONFIRMED. `[VERIFIED: npm view ws version]` |
| `express` | ^5 | 5.2.1 | Localhost static file server | ✓ CONFIRMED. Express 5 minimum Node ≥18 — fine. `[VERIFIED: npm view express version + expressjs.com/en/5x/api.html]` |
| `zustand` | 5.0.12 | 5.0.12 | Renderer state store | ✓ CONFIRMED (Phase 2 only adds the `viewer.<slug>.currentSlideIndex` slice; full app stores arrive in Phase 3). `[VERIFIED: npm view zustand version]` |
| `zutron` | latest | 0.8.0 | Zustand bridged across main+renderer via IPC | ⚠ DEFER ADOPTION TO PHASE 3. See "Zutron in Phase 2?" finding below — Phase 2's only renderer state is the slide-index slice and the ACP stream log; both are renderer-only. Pulling in zutron now adds an IPC abstraction we don't yet need. Plan: install the dep (CONTEXT.md says do so), but DO NOT wire any zutron-bridged stores until Phase 3. `[ASSUMED — based on Phase 2 stub scope; revisit at planning time]` |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@types/ws` | latest | TypeScript types for `ws` | Dev dep, required because `ws` ships JS-only |
| `@types/express` | latest | Types for Express 5 | Dev dep |
| `@agentclientprotocol/sdk` | 0.20.0 (transitive via claude-agent-acp) | ACP method-name constants + JSON-RPC types | We type our payloads against this BUT do NOT import its runtime — we run the agent as a child process, not in-process. `[VERIFIED: package source dist/schema/index.js]` |

**Already in repo from Phase 1** (no install needed): Electron 41, Forge 7, Vite 8, React 19, TS 6, Tailwind v4, Biome.

**Installation:**
```bash
pnpm add @agentclientprotocol/claude-agent-acp@0.31.0 chokidar@^5 ws@^8 express@^5 zustand@^5 zutron
pnpm add -D @types/ws @types/express
```

(Phase 1 D-23 confirmed pnpm is the package manager.)

## ACP Protocol Reference

> Sourced directly from `@agentclientprotocol/claude-agent-acp@0.31.0` and its dependency `@agentclientprotocol/sdk@0.20.0`. Files inspected:
> - `dist/index.js` (the bin entry point — `node_modules/.bin/claude-agent-acp` resolves here)
> - `dist/acp-agent.js` (`runAcp`, `ClaudeAcpAgent`, all method handlers)
> - `dist/utils.js` (`Pushable`, `nodeToWebReadable`, `nodeToWebWritable`)
> - `@agentclientprotocol/sdk/dist/acp.js` (`AgentSideConnection` request/notification dispatch)
> - `@agentclientprotocol/sdk/dist/stream.js` (`ndJsonStream` — the canonical NDJSON framing)
> - `@agentclientprotocol/sdk/dist/schema/index.js` (method-name constants `AGENT_METHODS`, `CLIENT_METHODS`, `PROTOCOL_VERSION = 1`)
> - `@agentclientprotocol/sdk/dist/schema/zod.gen.js` (request/response shape Zod schemas)

### 1. Wire format

JSON-RPC 2.0 over NDJSON on stdio. Each frame is a JSON object on one line, terminated by `"\n"`. The SDK's `ndJsonStream`:
- **Read:** accumulate decoded UTF-8 text in a buffer; split on `"\n"`; the last element after split is held over (it is the partial line); each completed line is `JSON.parse`d; parse failures are `console.error`'d (which the bin redirects to stderr) and skipped. `[VERIFIED: stream.js line 11–53]`
- **Write:** `JSON.stringify(msg) + "\n"` is encoded with `TextEncoder` and written via the WritableStream interface. `[VERIFIED: stream.js line 65–77]`

Envelope shapes (from `@agentclientprotocol/sdk` jsonrpc.d.ts):
```ts
type AnyRequest      = { jsonrpc: "2.0"; id: string|number|null; method: string; params?: unknown };
type AnyResponse     = { jsonrpc: "2.0"; id: string|number|null } & ({ result: unknown } | { error: { code: number; message: string; data?: unknown } });
type AnyNotification = { jsonrpc: "2.0"; method: string; params?: unknown };
```

### 2. Method names (constants)

From `@agentclientprotocol/sdk/dist/schema/index.js` `[VERIFIED]`:

**Client → Agent (we send these to the ACP child as REQUESTS):**

| Constant | Wire method | Required for Phase 2? |
|----------|-------------|------------------------|
| `AGENT_METHODS.initialize` | `"initialize"` | **YES — first message** |
| `AGENT_METHODS.session_new` | `"session/new"` | **YES — for new decks** |
| `AGENT_METHODS.session_load` | `"session/load"` | NO — Phase 4 (open-existing) |
| `AGENT_METHODS.session_resume` | `"session/resume"` | NO — Phase 4 (warm reopen) |
| `AGENT_METHODS.session_prompt` | `"session/prompt"` | **YES — for SC#1 send-message** |
| `AGENT_METHODS.session_close` | `"session/close"` | Optional — close-stdin works as well; see "Lifecycle" §4 |
| `AGENT_METHODS.session_list` | `"session/list"` | NO |
| `AGENT_METHODS.session_fork` | `"session/fork"` | NO |
| `AGENT_METHODS.authenticate` | `"authenticate"` | NO — handled out-of-band per ACP-04 |
| `AGENT_METHODS.session_set_mode` | `"session/set_mode"` | NO |
| `AGENT_METHODS.session_set_model` | `"session/set_model"` | NO |
| `AGENT_METHODS.session_set_config_option` | `"session/set_config_option"` | NO |

**Client → Agent NOTIFICATIONS (no `id`, no response):**

| Constant | Wire method | Phase 2? |
|----------|-------------|----------|
| `AGENT_METHODS.session_cancel` | `"session/cancel"` | **YES — for `session:kill-debug` IPC and SESSION-02 cancellation** |

**Agent → Client (the ACP child sends these to us):**

| Constant | Wire method | What we do with it |
|----------|-------------|-------------------|
| `CLIENT_METHODS.session_update` | `"session/update"` | Notification — relay each frame to renderer as `acp:chunk` (after queue policy) |
| `CLIENT_METHODS.session_request_permission` | `"session/request_permission"` | Request — Phase 2 stub auto-allows (or just exits with `outcome: "cancelled"`); proper UI in Phase 4 |
| `CLIENT_METHODS.fs_read_text_file` | `"fs/read_text_file"` | Request — only sent if we advertised `fs.readTextFile: true` capability. **Phase 2 advertises false** so this never fires |
| `CLIENT_METHODS.fs_write_text_file` | `"fs/write_text_file"` | Same — advertise false in Phase 2 |
| `CLIENT_METHODS.terminal_*` | `"terminal/create"` etc. | Same — advertise `terminal: false` |
| `CLIENT_METHODS.elicitation_create` | `"elicitation/create"` | Phase 4 |

### 3. Required payload shapes (Zod-derived)

`[VERIFIED: zod.gen.js — line numbers cited]`

**`initialize` request (line 1008):**
```json
{
  "jsonrpc": "2.0", "id": 1, "method": "initialize",
  "params": {
    "protocolVersion": 1,
    "clientCapabilities": {
      "auth": { "terminal": false },
      "fs":   { "readTextFile": false, "writeTextFile": false },
      "terminal": false
    },
    "clientInfo": { "name": "claude-pptx-design", "version": "0.1.0" }
  }
}
```

`clientCapabilities` is OPTIONAL (defaults shown above). Setting `fs.*: false` and `terminal: false` is exactly what we want in Phase 2 — it means the agent uses its built-in `Bash` / `Read` / `Write` / `Edit` tools (which spawn `bash` as a grandchild of the ACP child), NOT delegated client-side filesystem APIs we'd otherwise have to implement. **Verified vs. existing CLI workflow:** this is precisely the same model as terminal `claude` (ACP-03 preserved). `[VERIFIED]`

**`initialize` response — agent capabilities reported by claude-agent-acp 0.31.0** (acp-agent.js line 279–309 `[VERIFIED]`):
```json
{
  "protocolVersion": 1,
  "agentCapabilities": {
    "_meta": { "claudeCode": { "promptQueueing": true } },
    "promptCapabilities": { "image": true, "embeddedContext": true },
    "mcpCapabilities":    { "http": true, "sse": true },
    "loadSession": true,
    "sessionCapabilities": { "fork": {}, "list": {}, "resume": {}, "close": {} }
  },
  "agentInfo": { "name": "@agentclientprotocol/claude-agent-acp", "title": "Claude Agent", "version": "0.31.0" },
  "authMethods": [ /* terminal-auth methods iff client advertises auth.terminal */ ]
}
```

**`session/new` request (zod.gen.js line 817):**
```json
{
  "jsonrpc": "2.0", "id": 2, "method": "session/new",
  "params": {
    "cwd": "/absolute/path/to/repo-root",
    "mcpServers": [],
    "additionalDirectories": []
  }
}
```
`mcpServers: []` is REQUIRED (not optional). For Phase 2 stub, an empty array is correct.

**`session/new` response:** `{ "sessionId": "<uuid>" }` plus optional `modes`, `models`, `_meta`. The agent ALSO sends a `session/update` notification with `sessionUpdate: "available_commands_update"` shortly after — see "Phase-2 startup pitfall #2" below.

**`session/prompt` request (line 2185):**
```json
{
  "jsonrpc": "2.0", "id": 3, "method": "session/prompt",
  "params": {
    "sessionId": "<uuid from session/new>",
    "prompt": [ { "type": "text", "text": "/deck a 10-slide pitch about analytics" } ],
    "messageId": "msg-001"
  }
}
```
`prompt` is `ContentBlock[]` (text / image / resource — see SDK schema). For Phase 2 stub, plain text is enough.

**`session/prompt` response (line 2506):** `{ stopReason: "end_turn"|"max_tokens"|"max_turn_requests"|"refusal"|"cancelled", usage?: {...}, userMessageId?: string }` — this is THE turn-end marker. It arrives ONCE per `session/prompt` request, after all `session/update` notifications for that turn. **This is what triggers our `IDLE` transition in `ActivityState`.**

**`session/cancel` notification (line ~2150):** `{ "sessionId": "<uuid>" }` — fire-and-forget. Agent will continue to send `session/update` frames briefly and then conclude with `session/prompt` response carrying `stopReason: "cancelled"`. **Important per the spec: clients SHOULD continue accepting tool-call updates after sending cancel.** `[VERIFIED: acp.js line 211–214 docstring]`

**`session/update` notification (the streaming channel — line 2607):**
```ts
type SessionNotification = {
  sessionId: string;
  update:
    | { sessionUpdate: "user_message_chunk";   content: ContentBlock }
    | { sessionUpdate: "agent_message_chunk";  content: ContentBlock }
    | { sessionUpdate: "agent_thought_chunk";  content: ContentBlock }
    | { sessionUpdate: "tool_call";            ...ToolCall            }
    | { sessionUpdate: "tool_call_update";     ...ToolCallUpdate      }
    | { sessionUpdate: "plan";                 entries: PlanEntry[]   }
    | { sessionUpdate: "available_commands_update"; commands: ... }
    | { sessionUpdate: "current_mode_update";       ... }
    | { sessionUpdate: "config_option_update";      ... }
    | { sessionUpdate: "session_info_update";       ... }
    | { sessionUpdate: "usage_update";              usage: Usage }
}
```

For D-30's drop-oldest queue policy, **non-essential = `agent_message_chunk` and `agent_thought_chunk` and `usage_update`**; **essential = `tool_call`, `tool_call_update`, `plan`, `available_commands_update`, `current_mode_update`, the final `session/prompt` response, and any error frames**. Drop oldest non-essential first when queue capacity ≥ 256. `[VERIFIED: zSessionUpdate union, line 2565]`

### 4. Lifecycle: spawn / stdin / stdout / shutdown

From `dist/index.js` (the bin) `[VERIFIED]`:

1. **Bin behavior on startup** (lines 36–63): Loads managed settings (`~/.config/claude-code/managed-settings.json` if any), redirects `console.log/info/warn/debug` → `console.error` (= stderr), registers `unhandledRejection` handler, calls `runAcp()` which wires `process.stdin` → `ndJsonStream` → `AgentSideConnection`. The process is kept alive by `process.stdin.resume()`.

2. **Shutdown signals the bin handles natively** (lines 50–61):
   - `connection.closed.then(shutdown)` — when our end of the stdio stream EOFs, the bin calls `agent.dispose()` (cancels in-flight prompts, closes all sessions) then `process.exit(0)`.
   - `SIGTERM` / `SIGINT` — explicit signal handlers call the same `shutdown` path.

3. **Therefore the canonical clean-shutdown sequence from main is:**
   ```
   a. (optional) send `session/cancel` notification for any active session
   b. `child.stdin.end()`            ← triggers connection.closed → agent.dispose() → process.exit(0)
   c. await child exit, with 2 s timeout
   d. on timeout: `child.kill('SIGTERM')` (also cleanly handled)
   e. another 2 s timeout → `child.kill('SIGKILL')` (last-resort)
   ```
   This matches D-36's "wait indefinitely for idle, then graceful close" — we should `stdin.end()` rather than SIGTERM, because the bin treats them identically and stdin-close is the conventional EOF path.

4. **Stdout purity guarantee** (line 42 of bin): `console.log = console.error` etc. **This means no log lines pollute the JSON-RPC channel — every line on stdout is a valid JSON-RPC frame** (or at most an empty line, which `ndJsonStream` skips because it `.trim()`s before parsing). Our line-splitter does NOT need to tolerate stray non-JSON lines. **However we still skip parse failures defensively** per D-29 — a future ACP version could reintroduce stray lines.

5. **Auth failures arrive on stderr, not as JSON-RPC errors.** The bin spawns the Claude Agent SDK in-process; SDK auth failures throw to the unhandled-rejection handler which writes to stderr. The bin then exits non-zero. **D-31's stderr capture + pattern match is the correct strategy**, confirmed by source. `[VERIFIED]`

### 5. ACP Protocol Reference — quick-reference summary

```
We (main, JSON-RPC client) ←→ ACP child (claude-agent-acp 0.31.0)

REQUESTS we send:
  initialize              → returns AgentCapabilities
  session/new             → returns { sessionId }
  session/prompt          → returns { stopReason, usage? }   ← turn complete
  session/cancel          → notification (no response)

NOTIFICATIONS the agent sends:
  session/update          → { sessionId, update: { sessionUpdate: <kind>, ... } }
  session/request_permission → REQUEST (we must respond) — Phase 2 stub: always { outcome: { outcome: "cancelled" } }

REQUESTS the agent sends (only if we advertised the capability — we DON'T in Phase 2):
  fs/read_text_file       → guarded false in initialize
  fs/write_text_file      → guarded false
  terminal/*              → guarded false
```

## NDJSON Framing Pattern

Use Node's built-in `readline` with `crlfDelay: Infinity` to handle Windows `\r\n` and very long lines. Copy-pasteable:

```typescript
// src/main/acp-bridge.ts
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import * as readline from 'node:readline';
import { Buffer } from 'node:buffer';

export type RpcEnvelope =
  | { jsonrpc: '2.0'; id: string | number | null; method: string; params?: unknown }
  | { jsonrpc: '2.0'; id: string | number | null; result: unknown }
  | { jsonrpc: '2.0'; id: string | number | null; error: { code: number; message: string; data?: unknown } }
  | { jsonrpc: '2.0'; method: string; params?: unknown };

export interface AcpBridgeEvents {
  onFrame: (msg: RpcEnvelope) => void;
  onStderr: (chunk: string) => void;   // for the 4KB rolling buffer (D-31)
  onExit: (code: number | null, signal: NodeJS.Signals | null) => void;
}

export function spawnAcpBridge(opts: {
  binPath: string;            // <repoRoot>/node_modules/.bin/claude-agent-acp[.cmd]
  cwd: string;                // absolute repo root
  env: NodeJS.ProcessEnv;     // pre-built per D-33
  events: AcpBridgeEvents;
  log: (level: 'info' | 'warn' | 'error', msg: string) => void;
}): {
  child: ChildProcessWithoutNullStreams;
  send: (msg: RpcEnvelope) => boolean;
  closeStdin: () => void;
} {
  const child = spawn(opts.binPath, [], {
    cwd: opts.cwd,
    env: opts.env,
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: false,
    windowsHide: true,
    detached: false,
  });

  // STDIN: outbound frames (NDJSON)
  const send = (msg: RpcEnvelope): boolean => {
    if (child.stdin.destroyed || !child.stdin.writable) return false;
    return child.stdin.write(JSON.stringify(msg) + '\n');
  };
  const closeStdin = () => {
    if (!child.stdin.destroyed) child.stdin.end();
  };

  // STDOUT: line-by-line NDJSON. readline tolerates \r\n, keeps the buffer bounded,
  // never splits a multi-byte UTF-8 codepoint mid-character (it uses StringDecoder internally),
  // and emits 'line' for every \n-terminated record while accumulating partials.
  const rl = readline.createInterface({
    input: child.stdout,
    crlfDelay: Infinity,
  });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed) as RpcEnvelope;
      opts.events.onFrame(msg);
    } catch (err) {
      opts.log('warn', `acp-bridge: skipping unparseable line: ${trimmed.slice(0, 200)}`);
    }
  });
  // We don't pause the reader — backpressure to renderer is handled by the bounded queue (D-30).

  // STDERR: rolling 4 KB buffer + log sink fanout
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk: string) => opts.events.onStderr(chunk));

  // EXIT: emit to manager so it can decide retry vs. crash-loop
  child.on('exit', (code, signal) => opts.events.onExit(code, signal));

  // We never pause stdout; we never sync-process inside 'line' handlers (queue.push only)
  return { child, send, closeStdin };
}
```

**Why `readline` instead of a custom Transform:**
- `readline.createInterface` uses Node's `StringDecoder` internally — multi-byte UTF-8 boundaries that fall across chunk boundaries are handled correctly out of the box. A naive `Buffer.toString().split('\n')` will corrupt 2/3/4-byte UTF-8 sequences split between chunks.
- `crlfDelay: Infinity` collapses any sequence of `\r\n` into a single line break (Windows safety).
- It handles arbitrarily long lines without backpressure surprises (the `'line'` event fires only on EOL).

**Don't use** Node's `child.stdout.on('data', d => d.toString().split('\n'))` — that's the broken pattern from STACK.md §4 and PITFALLS.md §3 (multi-byte split, partial-line loss, no backpressure model). `readline` solves all three. `[VERIFIED — Node.js docs: nodejs.org/api/readline.html]`

## Vite Main-Bundle Config

> The Phase 1 scaffold uses `@electron-forge/plugin-vite` with separate `vite.main.config.ts`, `vite.preload.config.ts`, `vite.renderer.config.ts`. Phase 2 needs adjustments to `vite.main.config.ts` only.

**Key constraints:**
- `chokidar` 5 is ESM-only (`"type": "module"`). Repo root `package.json` is `"type": "module"` (Phase 1 D-03), but the Forge Vite plugin emits the main bundle as **CJS** by default.
- `ws` and `express` are CJS but bundleable.
- All three packages have native or runtime-only behaviors that benefit from being marked `external` so they're loaded from `node_modules` at runtime rather than bundled (correctness > bundle size in main process).

**Recommended config changes** to `vite.main.config.ts`:

```typescript
// vite.main.config.ts
import { defineConfig } from 'vite';
import { builtinModules } from 'node:module';

export default defineConfig({
  build: {
    rollupOptions: {
      external: [
        'electron',
        ...builtinModules,
        ...builtinModules.map((m) => `node:${m}`),
        // Phase 2 additions — load from node_modules at runtime, do not bundle:
        '@agentclientprotocol/claude-agent-acp',  // only types are imported anyway (D-28)
        'chokidar',                                // ESM-only; safer external
        'ws',                                      // CJS, but pulls bufferutil/utf-8-validate optional natives
        'express',                                 // CJS; large; pulls many transitive deps
      ],
    },
  },
  // Required so Forge's Vite plugin doesn't try to inline the externals into the CJS output
  resolve: {
    // No special aliasing needed for Phase 2.
  },
});
```

**Why each is external:**
- `chokidar` ESM-only would force the entire main bundle through a CJS↔ESM interop dance. External-loaded, Node's loader handles it transparently.
- `ws` has optional native deps (`bufferutil`, `utf-8-validate`) for performance. Bundling them complicates Forge's packager step.
- `express` has many `require()`-based transitive deps with dynamic resolution; bundling tends to break some of them (e.g., `mime-db` lazy loads on first use).
- `@agentclientprotocol/claude-agent-acp` we don't even import its runtime — only types via `import type { ... }`. Marking it external means even the type imports never end up in the runtime bundle. Per CONTEXT.md D-28 we resolve the bin path manually — so the package's runtime code doesn't need to be on Node's `require` resolution path either.

**Forge config (`forge.config.ts`)** — verify it copies `node_modules/.bin/claude-agent-acp` into the packaged app. The default Forge packager uses `electron-packager` which copies `node_modules/` recursively unless excluded. **Confirm in PLAN.md** that no `ignore` rule excludes `node_modules/@agentclientprotocol/` or `node_modules/.bin/`. `[ASSUMED — verify during planning]`

## Express+ws Shared Port Pattern

```typescript
// src/main/http-server.ts
import * as http from 'node:http';
import * as path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { WebSocketServer, type WebSocket } from 'ws';

const CSP =
  "default-src 'self' 'unsafe-inline' 'unsafe-eval'; " +
  "font-src 'self' https://fonts.gstatic.com https://fonts.googleapis.com https://api.fontshare.com data:; " +
  "img-src 'self' data: blob:; " +
  "connect-src 'self' ws://127.0.0.1:*";

export function createHttpServer(opts: { repoRoot: string; log: (l: string, m: string) => void }) {
  const outputRoot = path.join(opts.repoRoot, 'output');
  const app = express();

  // Path-traversal guard (D-38) — runs BEFORE express.static.
  // Uses `req.path` which is decoded; we rejoin and assert containment.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requested = path.resolve(outputRoot, '.' + req.path);  // '.' anchors join under outputRoot
    if (requested !== outputRoot && !requested.startsWith(outputRoot + path.sep)) {
      res.status(403).type('text/plain').send('forbidden');
      return;
    }
    next();
  });

  app.use(
    express.static(outputRoot, {
      dotfiles: 'deny',         // 403 on .transcript.json etc.
      etag: true,
      maxAge: 0,
      cacheControl: true,
      acceptRanges: true,
      setHeaders(res, filePath /* absolute */) {
        res.setHeader('Content-Security-Policy', CSP);
        if (filePath.endsWith('.js'))   res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        if (filePath.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
      },
    }),
  );

  // 404 fallthrough
  app.use((_req: Request, res: Response) => {
    res.status(404).type('text/plain').send('not found');
  });

  const server = http.createServer(app);

  // ws on the SAME port — filter pathname on the upgrade event (D-40).
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    // req.url is the raw request path including any query
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== '/__live') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  // Heartbeat — drop dead clients within 60 s (kept zombie-free without complex logic)
  wss.on('connection', (ws) => {
    let alive = true;
    ws.on('pong', () => { alive = true; });
    const ping = setInterval(() => {
      if (!alive) { ws.terminate(); return; }
      alive = false;
      ws.ping();
    }, 30_000);
    ws.on('close', () => clearInterval(ping));
  });

  return {
    listen(): Promise<{ port: number; broadcast: (msg: unknown) => void; close: () => Promise<void> }> {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          if (!addr || typeof addr === 'string') return reject(new Error('listen: no port'));
          opts.log('info', `[server] listening on 127.0.0.1:${addr.port}`);
          resolve({
            port: addr.port,
            broadcast: (msg) => {
              const data = typeof msg === 'string' ? msg : JSON.stringify(msg);
              for (const client of wss.clients) {
                if (client.readyState === 1 /* OPEN */) client.send(data);
              }
            },
            close: () =>
              new Promise<void>((res) => {
                wss.close(() => server.close(() => res()));
              }),
          });
        });
      });
    },
  };
}
```

**Two pieces of nuance the docs miss:**

1. **`noServer: true` on WebSocketServer** is the correct mode when you want to share a port with Express. The alternative `WebSocketServer({ server })` auto-attaches an `upgrade` handler that accepts ALL paths — fine if you have only the WS endpoint, but D-40 requires we filter `/__live`. The `noServer: true` + manual `upgrade` listener pattern is the canonical way. `[CITED: github.com/websockets/ws/blob/master/doc/ws.md#class-websocketserver]`

2. **`req.path` vs `req.url`** for the path-traversal guard: `req.path` is already decoded and stripped of querystring. Using `path.resolve(outputRoot, '.' + req.path)` keeps the join anchored to `outputRoot` even if `req.path` starts with multiple slashes or `..` segments — `path.resolve` normalizes them. Then the `startsWith(outputRoot + path.sep)` assertion catches anything that escapes. This pattern survives URL-encoded `..` (`%2e%2e`) because Express decodes before populating `req.path`.

## chokidar 5 Watch Recipe

```typescript
// src/main/file-watcher.ts
import * as path from 'node:path';
import { watch, type FSWatcher } from 'chokidar';

export interface WatcherEvents {
  onChange: (relPath: string) => void;   // already debounced
}

export function startWatcher(opts: {
  repoRoot: string;
  slug: string;
  events: WatcherEvents;
  log: (level: string, msg: string) => void;
}): FSWatcher {
  const scope = path.join(opts.repoRoot, 'output', opts.slug);

  const watcher: FSWatcher = watch(scope, {
    ignored: [
      /screenshots[\\/]/,                      // posix + windows separator
      /\.transcript\.json(\.tmp)?$/,
      /\.bak$/,
    ],
    ignoreInitial: true,
    persistent: true,
    awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 50 },
    // Default (no polling) is correct on macOS (FSEvents) and Windows (ReadDirectoryChangesW).
    // Linux uses inotify.  All three have known quirks for case-insensitive macOS volumes —
    // mitigation is just to use the path as-given (we already do, since `slug` lowercased on creation).
    // Do NOT set usePolling: true — chokidar 5's native paths are reliable; polling is a CPU drain.
  });

  // Trailing-edge debounce per D-42
  let pending: NodeJS.Timeout | null = null;
  let latestRel: string | null = null;
  const fire = () => {
    pending = null;
    if (latestRel !== null) {
      const rel = latestRel;
      latestRel = null;
      opts.events.onChange(rel);
    }
  };
  const onAny = (filePath: string) => {
    latestRel = path.relative(opts.repoRoot, filePath);
    if (pending) clearTimeout(pending);
    pending = setTimeout(fire, 800);
  };

  watcher.on('add', onAny).on('change', onAny).on('unlink', onAny);
  watcher.on('error', (err) => opts.log('error', `[watcher:${opts.slug}] ${String(err)}`));
  watcher.on('ready', () => opts.log('info', `[watcher:${opts.slug}] ready (scope=${scope})`));

  return watcher;
}

// Stop with: await watcher.close();
```

**Two nuances:**
- The `ignored` regex uses `[\\/]` so the same pattern matches `screenshots/` on macOS/Linux and `screenshots\` on Windows. Without this, the Windows watcher fires on screenshot writes.
- We run trailing-edge debounce in main. `chokidar.options.awaitWriteFinish` only delays per-file events; it doesn't coalesce DIFFERENT files. Our 800 ms timer coalesces a 12-file burst (D-42's design intent).

## Stub renderer wiring (D-45 / D-44)

```typescript
// Renderer — viewer iframe + slide-index restore (LIVE-02)
// (PHASE-2-STUB: remove in Phase 3 (SHELL-02))
const onLoad = () => {
  const idx = useSlideStore.getState().currentSlideIndex[slug] ?? 0;
  iframeRef.current?.contentWindow?.postMessage(
    { type: 'goto', index: idx },
    `http://127.0.0.1:${port}`,
  );
};

// Listen for slide changes the deck broadcasts
window.addEventListener('message', (e) => {
  if (e.origin !== `http://127.0.0.1:${port}`) return;
  if (e.data?.slideIndexChanged !== undefined) {
    useSlideStore.getState().setSlideIndex(slug, e.data.slideIndexChanged);
  }
});
```

**Verified vs. existing deck-stage contract:** `assets/deck-stage.js:494` posts `{slideIndexChanged: N}` on slide change; `:605` exposes `goTo(index)`. Both used as-is — D-46 says no changes. `[VERIFIED: codebase/ARCHITECTURE.md "Architectural Constraints"]`

## Architecture Patterns

### Recommended Project Structure (continuation of Phase 1's flat layout)

```
src/main/
├── index.ts                # rewritten: single-instance lock → log-sink → http-server → session-store → ipc → createMainWindow
├── single-instance.ts      # NEW — D-49
├── log-sink.ts             # NEW — D-48
├── ipc.ts                  # NEW — D-26/D-47 typed channel registry
├── http-server.ts          # NEW — D-37..D-40 (snippet above)
├── file-watcher.ts         # NEW — D-41/D-42 (snippet above)
├── acp-bridge.ts           # NEW — D-29 NDJSON line-splitter (snippet above)
├── acp-manager.ts          # NEW — D-27..D-32 (spawn/crash/respawn/queue policy)
├── activity-state.ts       # NEW — D-35 state machine
├── session-store.ts        # NEW — D-34 slug map + MAX_LIVE_SESSIONS=1
├── child-processes.ts      # EXISTS Phase 1 — every Phase 2 spawn calls registerChildProcess
├── paths.ts                # EXISTS Phase 1 — read for D-33 PATH construction
└── config.ts               # EXISTS Phase 1 — loadConfig for resolved tool paths

src/preload/index.ts        # REPLACED — typed surface from D-47
src/renderer/App.tsx        # REPLACED — three-section stub (D-45)
src/renderer/store/         # NEW directory — Zustand slices for slide-index + ACP log
```

### Pattern 1: Per-session state machine

Plain TS object; do not use xstate (overkill, see "Don't Hand-Roll"). State transitions ONLY in defined order; out-of-order = log WARN and reject. `isIdle()` is the SINGLE predicate that gates all destructive actions.

```typescript
type SessionState = 'SPAWNING' | 'IDLE' | 'STREAMING' | 'TOOL_PENDING'
                  | 'TTL_PENDING' | 'SHUTTING_DOWN' | 'KILLED';
const VALID_TRANSITIONS: Record<SessionState, SessionState[]> = {
  SPAWNING:       ['IDLE', 'KILLED'],
  IDLE:           ['STREAMING', 'TTL_PENDING', 'SHUTTING_DOWN'],
  STREAMING:      ['TOOL_PENDING', 'IDLE'],
  TOOL_PENDING:   ['STREAMING', 'IDLE'],
  TTL_PENDING:    ['IDLE', 'SHUTTING_DOWN'],
  SHUTTING_DOWN:  ['KILLED'],
  KILLED:         [],
};
```

### Pattern 2: Bounded outbound queue with drop-oldest-non-essential (D-30)

```typescript
type QueueItem = { essential: boolean; payload: unknown };
const CAP = 256;

class BoundedQueue {
  private items: QueueItem[] = [];
  private dropped = 0;
  push(item: QueueItem): void {
    if (this.items.length < CAP) {
      this.items.push(item);
      return;
    }
    // Find oldest non-essential
    const idx = this.items.findIndex((q) => !q.essential);
    if (idx >= 0) {
      this.items.splice(idx, 1);
      this.dropped++;
    } else {
      // All essential — drop oldest anyway, but log loudly (rare path)
      this.items.shift();
      this.dropped++;
    }
    this.items.push(item);
  }
  drain(send: (p: unknown) => void): void {
    while (this.items.length) send(this.items.shift()!.payload);
  }
  getDroppedAndReset(): number { const n = this.dropped; this.dropped = 0; return n; }
}
```

### Pattern 3: Single-instance lock ordering (D-49)

```typescript
// src/main/index.ts (top of app.whenReady chain)
import { app, BrowserWindow } from 'electron';
import { initSingleInstance } from './single-instance';
import { initLogSink } from './log-sink';
import { resolveAndPersistPaths } from './paths';
// ... etc.

initSingleInstance(app);  // MUST be synchronous, BEFORE app.whenReady

app.whenReady().then(async () => {
  initLogSink();                              // D-48 — install before any other module logs
  await resolveAndPersistPaths();             // Phase 1 D-22 — gives us tool PATH for D-33
  const server = await startHttpServer();    // D-37
  const sessionStore = createSessionStore();  // D-34
  registerIpcChannels({ server, sessionStore });
  await createMainWindow();
});
```

`initSingleInstance` calls `app.requestSingleInstanceLock()` synchronously at module load — if it returns `false`, it calls `app.quit()` immediately. The `second-instance` event handler focuses the existing window. **Important ordering:** the lock attempt must happen BEFORE any async work; otherwise two near-simultaneous launches both pass the gate before either has acquired the lock.

`initSingleInstance` must coexist with the existing Phase 1 `before-quit` registry. `app.quit()` from a denied-lock duplicate triggers `before-quit` in the duplicate process — but the duplicate hasn't registered any children yet, so the registry is empty. Safe. `[VERIFIED: Phase 1 child-processes.ts source — registry is per-process Map]`

### Anti-Patterns to Avoid

- **Bundling chokidar** — its ESM-only nature fights the CJS main bundle. External-load instead.
- **`ipcMain.on` returning a `webContents`-bound callback that closes over the wrong window** — Phase 2 has only one window so this isn't a current bug, but the IPC registry should accept `event.sender` as the source of truth, not a captured reference.
- **Reading `child.stdout` with `.on('data', d => d.toString().split('\n'))`** — multi-byte UTF-8 split risk. Use `readline` (snippet above).
- **`shell: true` in `child_process.spawn`** — D-33 forbids it; PITFALLS.md §security covers it.
- **WS auto-attach with `WebSocketServer({ server })`** — fine until you need path filtering; refactor cost when D-40 changes is high. Use `noServer: true` + manual upgrade event from the start.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| NDJSON line splitting from a child stream | Custom buffer + `split('\n')` | Node's `readline.createInterface({ input: child.stdout, crlfDelay: Infinity })` | Multi-byte UTF-8 boundary safety + `\r\n` handling + arbitrary line length, all in stdlib |
| File watcher | `fs.watch` directly | `chokidar` 5 | macOS event coalescing, `awaitWriteFinish`, cross-platform normalization (PITFALLS.md §integration) |
| Debounce | `lodash.debounce` | Plain `setTimeout` + `clearTimeout` | One pattern, no dep, ~10 lines (snippet above). `lodash.debounce` adds 70 KB for one function |
| State machine | `xstate` | Plain TS object with `VALID_TRANSITIONS` map | xstate is for actor models / parallel states; we have 7 states + linear transitions |
| WebSocket server | Hand-rolled `http.Server` upgrade handling | `ws` 8 with `noServer: true` + manual upgrade filter | RFC 6455 framing, ping/pong, fragmentation — all subtle |
| HTTP static + MIME + path traversal | `http.createServer` + manual mapping | `express.static({ dotfiles: 'deny', setHeaders, ... })` + a 6-line containment middleware | Express's `send` ships with `mime-db`; covers 700+ extensions |
| JSON-RPC envelope handling | Custom request/response correlator | `RpcEnvelope` types + a `Map<id, { resolve, reject }>` (40 lines) | Pulling in a JSON-RPC lib is overkill for our 4 outbound methods. The ACP SDK itself doesn't ship a transport-only client we can reuse. |
| Single-instance focus | Manual mutex via lock file | `app.requestSingleInstanceLock()` + `second-instance` event | Electron-native; handles edge cases (re-launch flags, deep links) for free |
| Per-deck PATH override | `process.env.PATH = ...` global mutation | Per-spawn `env: { ...process.env, PATH: explicitPath }` | Phase 1 D-33 already uses this pattern |
| Log sink | `electron-log` | Plain `fs.appendFile` to `app.getPath('logs')` (≤80 lines, D-48) | Dependency-free; rotation is a 5-line check; no formatter ABI to lock into |

**Key insight:** Electron's main process is essentially "Node 24 with `app` and `ipcMain` added" — the standard library covers the protocol-framing and FS-watching wheels. The dependencies that DO earn their keep are exactly those that abstract OS-specific behavior: `chokidar` (FSEvents/inotify/ReadDirectoryChangesW), `ws` (RFC 6455), `express` (MIME headers + static middleware).

## Common Pitfalls

### Pitfall 1: WebSocket attach mode mismatch

**What goes wrong:** Using `new WebSocketServer({ server })` (auto-attach mode) accepts upgrades on ANY path. The first time we add `D-40`'s `/__live` filter, we have to refactor to `noServer: true`.

**Why it happens:** Both attach modes look superficially identical in tutorials. The difference only surfaces when you want path filtering or multiple WS endpoints.

**How to avoid:** Use `noServer: true` from the first commit. Filter on `server.on('upgrade', ...)` and call `wss.handleUpgrade()` only for the matched path.

**Warning signs:** `wscat -c ws://127.0.0.1:<port>/anything` connects successfully when it shouldn't.

### Pitfall 2: ACP first-frame is `available_commands_update`, not the response

**What goes wrong:** After `session/new`, the agent immediately emits a `session/update` notification with `sessionUpdate: "available_commands_update"` (acp-agent.js line 318: `setTimeout(() => this.sendAvailableCommandsUpdate(...), 0)`). A naive client that reads "first frame after session/new" as the response gets a notification instead. Symptom: hang waiting for `id: 2` response while a notification with no `id` arrives.

**Why it happens:** Newcomers assume request/response strict ordering; ACP allows interleaved notifications.

**How to avoid:** Match responses by `id` only, not by ordering. The JSON-RPC client must track outstanding requests in `Map<id, { resolve, reject }>` and dispatch by `id` field. Notifications (no `id`) go to a separate handler. `[VERIFIED: acp-agent.js line 317–319]`

**Warning signs:** "session/new never returns" log entries.

### Pitfall 3: Stdin close ≠ kill

**What goes wrong:** Calling `child.kill('SIGTERM')` first results in non-zero exit code (the bin's signal handler exits with `process.exit(0)` so this is actually fine, but on Windows `child.kill()` maps to `TerminateProcess` which is hard-kill — the bin's `agent.dispose()` cleanup never runs and any pending tool-call grandchildren leak).

**Why it happens:** Reflex to "kill the child" rather than "ask it to leave." The bin's stdin-EOF path exists exactly for graceful shutdown.

**How to avoid:** Call `child.stdin.end()` first; await exit with a 2 s timeout; only then escalate to SIGTERM (POSIX) or `child.kill()` (Windows). `[VERIFIED: index.js line 56 — `connection.closed.then(shutdown)`]`

**Warning signs:** Zombie `python3` / `node` grandchildren after app quit on Windows.

### Pitfall 4: `path.resolve` on user input without anchor

**What goes wrong:** `path.resolve(req.path)` without an anchor uses the process's CWD. A request for `/output/foo` resolves to `/repo-root/output/foo` on launch from terminal but `/Users/onlypaul/output/foo` (or wherever Finder set CWD to) when launched as a packaged app. The path-traversal check then either rejects all requests (CWD wrong) or accepts traversal (CWD aligned with outputRoot by accident).

**Why it happens:** `path.resolve` is variadic and tries to be helpful.

**How to avoid:** Always pass `outputRoot` as the first argument and prefix the user input with `'.'` so absolute paths in the user input get re-anchored: `path.resolve(outputRoot, '.' + req.path)`. The leading `.` neutralizes any leading slash.

**Warning signs:** 403 on every request OR 200 on a request for `/../package.json`.

### Pitfall 5: chokidar `awaitWriteFinish` racing the agent's atomic write

**What goes wrong:** Claude's `Write` tool writes via `tmpfile + rename` (atomic). chokidar's `awaitWriteFinish` polls the file every 50 ms (`pollInterval`); on the rename, the OLD file disappears and the NEW file appears — chokidar sees an `unlink` followed by an `add`. With `stabilityThreshold: 300`, the `add` fires once size is stable for 300 ms. **This is correct behavior** — but on slow filesystems or under high load, the `unlink` event may fire to the watcher before the `add` settles, momentarily emitting `{ type: 'reload' }` with the file ABSENT.

**Why it happens:** `awaitWriteFinish` only delays final emission; it doesn't suppress the intermediate event types.

**How to avoid:** D-42's 800 ms main-process debounce coalesces unlink+add into a single `change` event from the renderer's perspective. ALSO: on the renderer side, when the iframe receives `{ type: 'reload' }`, set `iframe.src = src + '?_=' + Date.now()` (cache-bust query param) to force re-fetch. If the file is briefly missing, the iframe shows a 404 momentarily and re-loads on the next debounced tick. `[ASSUMED — pattern is standard but not verified against this exact agent write pattern in source]`

**Warning signs:** Intermittent "404 not found" flashes during deck regeneration.

### Pitfall 6: chokidar 5 ESM imports in Vite-bundled CJS main

**What goes wrong:** `import { watch } from 'chokidar'` resolves at bundle time. If chokidar is bundled, the CJS output tries to `require('chokidar')` — which throws `ERR_REQUIRE_ESM` because chokidar 5 has no CJS entry.

**Why it happens:** Forge's Vite plugin emits CJS for the main bundle (the Electron main runtime requires CJS for the entry file unless extra config is added).

**How to avoid:** Mark `chokidar` `external` (see "Vite Main-Bundle Config"). At runtime, the main process resolves `chokidar` via Node's loader, which DOES handle the CJS-importing-ESM case via dynamic `import()`. The Forge plugin emits a top-level `await import('chokidar')` for ESM externals. Verify in PLAN.md by `pnpm package` + smoke test.

**Warning signs:** `Error [ERR_REQUIRE_ESM]: require() of ES Module chokidar/index.js` on packaged-app launch.

### Pitfall 7: Auth failure looks like crash to the spawn watchdog

**What goes wrong:** When auth is missing, the bin completes `initialize` successfully (it doesn't probe credentials yet — Claude Agent SDK lazy-loads them on first prompt), then on `session/prompt` the SDK throws an authentication error, which the bin's `unhandledRejection` handler writes to stderr, then the process exits with code 1. To our spawn watchdog, this looks like a crash AFTER first stdout (since `initialize` produced a response). D-32's "1 retry within 30 s" then respawns, the same thing happens, and the user sees `crash-loop` instead of `auth-not-configured`.

**Why it happens:** Auth surfaces lazily, not at startup.

**How to avoid:** Inspect stderr BEFORE classifying. The D-31 stderr-pattern matcher MUST run on every exit, regardless of how many stdout frames preceded it. If `auth-not-configured` matches, short-circuit retry — emit `acp:error { code: 'auth-not-configured' }` immediately and DO NOT respawn. `[VERIFIED: behavior derived from claude-agent-acp source — auth happens inside SDK runtime, not bin startup]`

**Warning signs:** Two crash banners + crash-loop within 30 s when the user is unauthenticated.

### Pitfall 8: Deno-style `import.meta.url` in main bundle

**What goes wrong:** Some libraries use `new URL('./asset', import.meta.url)` which evaluates differently in CJS vs ESM. With Forge's CJS main output, `import.meta.url` is undefined.

**Why it happens:** Newer ESM-only libs (chokidar 5 included, depending on internal paths) sometimes use this for asset resolution.

**How to avoid:** Mark suspect libraries `external`. We already are.

### Pitfall 9: The 10 s spawn watchdog and Windows AV scanning

**What goes wrong:** D-31 says "no stdout within 10 s of spawn → timeout error." On Windows, AV scanning of a freshly-installed Node binary can add 5–8 s to first launch. With a 10 s timer, this is a coin flip on whether it triggers.

**Why it happens:** AV intercepts process creation; first-run cost amortizes after Windows trusts the binary.

**How to avoid:** Bump the timeout to 15 s on Windows specifically (`process.platform === 'win32' ? 15_000 : 10_000`). Document in PLAN.md. `[ASSUMED — based on common Electron+AV Windows guidance, not source-verified]`

### Pitfall 10: `app.requestSingleInstanceLock()` race with crash-recover from signal

**What goes wrong:** If the previous instance crashed (SIGKILL, OOM), the lock file may persist briefly. The new instance gets `false` from `requestSingleInstanceLock()` and quits — but there's no actual running instance. User sees "click app, nothing happens, click again, it works" symptom.

**Why it happens:** Electron's lock is OS-mediated (Windows: named mutex; macOS/Linux: lockfile + advisory `flock`). Cleanup is event-driven; abnormal termination can leave lock held briefly.

**How to avoid:** This is well-known and Electron handles it correctly in the vast majority of cases. We should NOT add a "force-clear" path because that re-introduces the double-launch problem we're trying to solve. Just document: "If a stale lock blocks launch, restart the OS or wait 30 s." Any in-app fix is more dangerous than the bug.

## Code Examples

### ACP request/response correlator (snippet for `acp-manager.ts`)

```typescript
// Manage outstanding JSON-RPC requests by id
type Pending = { resolve: (r: unknown) => void; reject: (e: Error) => void };
const pending = new Map<number, Pending>();
let nextId = 1;

function request<T>(method: string, params: unknown, send: (e: RpcEnvelope) => boolean): Promise<T> {
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (r: unknown) => void, reject });
    const ok = send({ jsonrpc: '2.0', id, method, params });
    if (!ok) {
      pending.delete(id);
      reject(new Error('acp-bridge: stdin not writable'));
    }
  });
}

function notify(method: string, params: unknown, send: (e: RpcEnvelope) => boolean): void {
  send({ jsonrpc: '2.0', method, params });
}

// onFrame dispatcher
function onFrame(frame: RpcEnvelope): void {
  if ('id' in frame && frame.id !== null && ('result' in frame || 'error' in frame)) {
    const p = pending.get(frame.id as number);
    if (!p) return;  // unsolicited or duplicate
    pending.delete(frame.id as number);
    if ('error' in frame) p.reject(Object.assign(new Error(frame.error.message), { code: frame.error.code, data: frame.error.data }));
    else p.resolve(frame.result);
    return;
  }
  if ('method' in frame && !('id' in frame)) {
    // Notification — `session/update` is the streaming channel
    handleNotification(frame.method, frame.params);
    return;
  }
  if ('method' in frame && 'id' in frame) {
    // Request from agent — fs/* / terminal/* / session/request_permission
    handleAgentRequest(frame as Extract<RpcEnvelope, { method: string; id: unknown }>);
  }
}
```

### ACP child env construction (D-33)

```typescript
// src/main/acp-manager.ts
import { loadConfig } from './config';

function buildAcpChildEnv(): NodeJS.ProcessEnv {
  const cfg = loadConfig();  // Phase 1: { paths: { uv, node, pnpm, python3, claude } }
  const toolDirs = [cfg.paths.uv, cfg.paths.node, cfg.paths.pnpm, cfg.paths.python3, cfg.paths.claude]
    .filter(Boolean)
    .map((p) => path.dirname(p as string));
  const sep = process.platform === 'win32' ? ';' : ':';
  const augmentedPath = [...new Set(toolDirs)].join(sep) + sep + (process.env.PATH ?? '');

  const env = { ...process.env, PATH: augmentedPath };
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
}
```

## Runtime State Inventory

> Phase 2 is a greenfield introduction of new services — no rename/refactor — so this section is intentionally minimal. Listed only for completeness:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — Phase 2 introduces no persisted state. The log sink writes to `app.getPath('logs')` (D-48) but that's a side effect, not migration. | None |
| Live service config | None — no external services configured by Phase 2 | None |
| OS-registered state | None — Phase 2 spawns child processes per-session; no registered tasks/services | None |
| Secrets/env vars | None — Phase 2 reads `process.env` via Phase 1's resolver but does not introduce new env names | None |
| Build artifacts | None — Phase 2 dependencies install into existing `node_modules/`; no new compiled artifacts | None |

## Environment Availability

Phase 2 has no external runtime dependencies beyond what Phase 1 installed. The dependencies it adds (chokidar, ws, express, zustand, zutron, claude-agent-acp) are all npm packages bundled with the app. No system tools required by main-process code in Phase 2.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Phase 1 deliverables (uv, node, pnpm) | ACP child env PATH (D-33) | ✓ | per Phase 1 | Phase 1's bootstrap is the gate; Phase 2 just reads `userData/config.json` |
| Claude Code auth (`~/.claude/credentials.json` or `ANTHROPIC_API_KEY`) | ACP child auth | ✗ at first run | — | **Surfaced as `acp:error { code: 'auth-not-configured' }` per D-31; Phase 3 owns the polished bootstrap UX (PITFALLS.md §11)** |
| Internet access for ACP child auth refresh | ACP runtime | ✓ usually | — | Out of scope for Phase 2; ACP child surfaces error via stderr, captured by D-31 |

**Missing dependencies with no fallback:** None for Phase 2 (Claude auth is handled as a typed error per ACP-04, not a blocking dep).

## Project Constraints (from CLAUDE.md)

`./CLAUDE.md` documents the **RTK (Rust Token Killer)** wrapper for shell commands. Project rule: **prefix all shell commands with `rtk`** for token-efficient output, even inside `&&` chains. This applies to plan/wave commits and verification tasks during Phase 2 execution. Examples:

```bash
rtk pnpm install
rtk pnpm start
rtk pnpm package
rtk git add src/main/acp-manager.ts && rtk git commit -m "..."
```

Plans must reflect this in their action lines (Bash invocations) and verification steps. Not a software constraint on the Phase 2 implementation itself — purely a tooling/communication contract for the operator running plans.

## Validation Architecture

> Phase 1 D-no-tests carried forward (CONTEXT.md "Claude's Discretion" — "no formal unit-test framework"). Phase 2 verification is via the phase verifier exercising the five SCs against the stub renderer. The `nyquist_validation` workflow is therefore handled at the SC level, not via per-task unit tests.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None — manual + scripted SC verification (Phase 1 D-no-tests carried forward) |
| Config file | None |
| Quick run command | `rtk pnpm start` (launches Electron with stub renderer); operator clicks through stub UI |
| Full suite command | Phase verifier (`/gsd-verify-work` driven by ROADMAP §"Phase 2 success criteria") |
| Phase gate | All five SCs green via verifier before declaring phase complete |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Verification Method | File Exists? |
|--------|----------|-----------|---------------------|--------------|
| ACP-01 | Spawn ACP, send msg, receive stream | manual | Stub UI section "ACP test": type a message, observe streamed `agent_message_chunk` frames in log | ⏳ Phase 2 |
| ACP-02 | One session per slug | manual | Spawn slug A; spawn slug B without releasing A; observe "session A finishing" gate (D-34) | ⏳ Phase 2 |
| ACP-03 | Vanilla `.claude/` config | smoke | Stub: send `/help` to ACP; observe agent lists slash commands from `.claude/commands/` | ⏳ Phase 2 |
| ACP-04 | Auth typed error | scripted | Stub: rename `~/.claude/credentials.json`; spawn; observe `acp:error { code: 'auth-not-configured' }` in log | ⏳ Phase 2 |
| ACP-05 | Crash recovery banner | scripted | Stub: send msg; `kill` the ACP child PID externally; observe `acp:crash` then auto-respawn within 30 s | ⏳ Phase 2 |
| ACP-06 | Bounded queue / drop-oldest | scripted | Inject 1000 synthetic chunks main-side; observe queue depth ≤ 256 and `dropped_chunks` log | ⏳ Phase 2 |
| VIEWER-01 | Localhost server on `127.0.0.1:0` | manual | `lsof -i :<port>` shows `127.0.0.1` only; iframe in stub loads existing deck | ⏳ Phase 2 |
| VIEWER-02 | Watcher → WS → iframe | manual | `touch output/<slug>/presentation.html`; iframe reloads | ⏳ Phase 2 |
| LIVE-01 | Debounced reload | scripted | `for i in {1..12}; do touch output/<slug>/presentation.html; sleep 0.05; done`; observe exactly 1 iframe reload | ⏳ Phase 2 |
| LIVE-02 | Slide-index restore | manual | Set picker to slide 5; trigger reload; verify deck still on slide 5 | ⏳ Phase 2 |
| SESSION-01 | TTL warm reuse | manual | Send msg; click "Release"; within 120 s acquire same slug; verify same PID still alive (no respawn cost) | ⏳ Phase 2 |
| SESSION-02 | No kill mid-tool-call | scripted | Trigger long tool-call (`Bash: sleep 10`); release session; verify child not killed; verify shutdown happens after tool completes | ⏳ Phase 2 |

### Sampling Rate
- Per task commit: `rtk pnpm lint && rtk pnpm start` (smoke that build still works)
- Per wave merge: All five SCs above run manually
- Phase gate: Full SC suite green before `/gsd-verify-work`

### Wave 0 Gaps
- None — no test framework needed (D-no-tests). The stub renderer IS the test scaffold; building it correctly satisfies the verification need.

## Security Domain

> Per project's `security_enforcement` posture (Electron app spawning child processes + serving local files). Below: ASVS categories that apply specifically to Phase 2's main-process services.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | Indirectly | Inherits user's existing Claude Code auth; we don't manage credentials. D-31 surfaces missing auth as typed error (not silent). |
| V3 Session Management | Yes | Per-deck ACP sessions (D-34); slug-keyed; max 1 concurrent (Pitfall #2 mitigation) |
| V4 Access Control | Yes | Path-traversal guard (D-38) prevents `output/` escape; dotfiles `deny` blocks `.transcript.json` exfil |
| V5 Input Validation | Yes | JSON.parse on every NDJSON line (with try/catch — D-29); explicit MIME headers (D-39); CSP header on every static response |
| V6 Cryptography | No | We don't store or transmit secrets in Phase 2 |

### Known Threat Patterns for Phase 2 Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Path traversal via `..` in URL | Information Disclosure | `path.resolve(outputRoot, '.' + req.path)` + `startsWith(outputRoot + path.sep)` (snippet in §Express+ws) |
| LAN-exposed dev server | Information Disclosure | Bind explicitly to `127.0.0.1` (NOT `0.0.0.0`); D-37 |
| Command injection via slug | Tampering | Validate slug pattern at IPC entry: `/^[a-z0-9][a-z0-9-]*$/`. Never interpolate into shell args; only used as path component |
| Stdio injection from compromised ACP child | Spoofing/Tampering | JSON.parse failure logged + skipped (D-29); only known method names dispatched (whitelist via `AGENT_METHODS`/`CLIENT_METHODS` constants) |
| WebSocket origin spoofing | Spoofing | WS only listens on `127.0.0.1`; same-origin policy enforced by browser since iframe is also on `127.0.0.1:port` |
| CSP bypass via `eval` in deck | XSS | CSP allows `'unsafe-eval'` per D-39 (required by existing decks per PITFALLS.md §10). Risk accepted — decks are user-authored, not third-party |

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `@zed-industries/claude-code-acp` | `@agentclientprotocol/claude-agent-acp` | March 2026 (deprecation) → April 2026 (rename to agentclientprotocol scope) | We use 0.31.0 — confirmed canonical name `[VERIFIED: npm registry]` |
| `chokidar` 4 (CJS+ESM dual) | `chokidar` 5 (ESM-only, Node 20+) | November 2025 | Forces `external` in Vite main config; Pitfall #6 |
| `ws` 7 (no `noServer` + filter recipe widely advertised) | `ws` 8 with `noServer: true` becoming the canonical multi-endpoint pattern | 8.x | We adopt directly; tutorials still show `{ server }` auto-attach as default — don't follow them |
| Express 4 | Express 5 | October 2024 stable | Min Node 18+; `express.static` adds `cacheControl` + `acceptRanges` options. No breaking change for our usage `[VERIFIED: expressjs.com/en/5x/api.html]` |
| Manual JSON-RPC framing per project | ACP standardized JSON-RPC 2.0 + NDJSON | ACP v1 (`PROTOCOL_VERSION = 1`) | We don't roll our own protocol — use schema constants from `@agentclientprotocol/sdk` |

## Confidence & Source Audit

| Claim | Confidence | Source |
|-------|-----------|--------|
| ACP method names (initialize, session/new, session/prompt, session/cancel, session/update) | HIGH | `[VERIFIED: @agentclientprotocol/sdk@0.20.0/dist/schema/index.js — AGENT_METHODS / CLIENT_METHODS constants]` |
| `PROTOCOL_VERSION = 1` for `initialize.params.protocolVersion` | HIGH | `[VERIFIED: schema/index.js line 44]` |
| ACP bin redirects `console.log/info/warn/debug` → stderr (stdout purity) | HIGH | `[VERIFIED: claude-agent-acp@0.31.0/dist/index.js line 42]` |
| ACP bin shuts down cleanly on stdin EOF (`connection.closed.then(shutdown)`) | HIGH | `[VERIFIED: dist/index.js line 56]` |
| `agent.dispose()` cancels in-flight prompts + closes all sessions before exit | HIGH | `[VERIFIED: dist/acp-agent.d.ts line 181]` |
| `session/new` requires `cwd: string` and `mcpServers: McpServer[]` (the latter must be an array, even if empty) | HIGH | `[VERIFIED: schema/zod.gen.js line 817–822]` |
| `session/prompt` returns `{ stopReason, usage?, userMessageId? }` (turn-end marker) | HIGH | `[VERIFIED: schema/zod.gen.js line 2506–2511]` |
| `stopReason: "end_turn"|"max_tokens"|"max_turn_requests"|"refusal"|"cancelled"` | HIGH | `[VERIFIED: schema/zod.gen.js line 1863–1869]` |
| Default `clientCapabilities` advertise `fs.{read,write}TextFile: false`, `terminal: false` — agent uses its own built-in tools when these are false | HIGH | `[VERIFIED: schema/zod.gen.js line 1010–1014 + acp.js dispatch behavior — fs/terminal client requests are only sent when capabilities advertise true]` |
| ACP 0.31.0 advertises `loadSession: true`, `sessionCapabilities: { fork, list, resume, close }`, `promptCapabilities: { image, embeddedContext }` | HIGH | `[VERIFIED: dist/acp-agent.js line 279–302]` |
| `available_commands_update` notification fires shortly after `session/new` returns | HIGH | `[VERIFIED: dist/acp-agent.js line 317–320 — setTimeout(0) inside newSession]` |
| `ndJsonStream` framing: split on `\n`, last element after split held over, JSON.parse failures logged + skipped | HIGH | `[VERIFIED: @agentclientprotocol/sdk/dist/stream.js line 11–53]` |
| Outbound write format: `JSON.stringify(msg) + "\n"` UTF-8 encoded | HIGH | `[VERIFIED: stream.js line 65–77]` |
| chokidar 5 is ESM-only and requires Node 20+ | HIGH | `[CITED: github.com/paulmillr/chokidar README]` |
| chokidar `awaitWriteFinish: { stabilityThreshold, pollInterval }` semantics | HIGH | `[CITED: chokidar README — defaults 2000/100, but values are configurable]` |
| Express 5 `express.static` options: `dotfiles: 'deny'`, `etag`, `maxAge`, `setHeaders` | HIGH | `[CITED: expressjs.com/en/5x/api.html]` |
| Express 5 minimum Node ≥ 18 (we have 24) | HIGH | `[CITED: expressjs.com/en/5x/api.html]` |
| `WebSocketServer({ noServer: true })` + manual `upgrade` event is the canonical multi-endpoint / path-filtered pattern | MEDIUM | `[CITED: github.com/websockets/ws docs]` |
| `readline.createInterface({ input, crlfDelay: Infinity })` handles multi-byte UTF-8 boundaries via `StringDecoder` | MEDIUM | `[CITED: nodejs.org/api/readline.html — StringDecoder documented behavior]` |
| `app.requestSingleInstanceLock()` must run before async work in `app.whenReady` | MEDIUM | `[CITED: electronjs.org/docs/latest/api/app — single-instance-lock]` |
| Forge Vite plugin emits CJS for main bundle, ESM-only deps require `external` | MEDIUM | `[CITED: github.com/electron/forge — known pattern, not pinned to single doc URL]` |
| AV scanning on Windows can delay first-launch by 5–8 s | LOW | `[ASSUMED — common Electron/Windows guidance, not source-verified]` |
| Iframe `?_=Date.now()` cache-bust on reload to defeat momentary 404 | LOW | `[ASSUMED — standard practice, not measured against this project's atomic-write race]` |
| Defer zutron adoption to Phase 3 | LOW | `[ASSUMED — Phase 2 only has renderer-local state; opinion call. CONTEXT.md says install the dep but doesn't mandate use]` |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | AV scanning on Windows adds 5–8 s to first launch — bump spawn watchdog to 15 s on win32 | Common Pitfall #9 | Spurious `acp:error { code: 'timeout' }` on Windows first-run; user retries successfully |
| A2 | Iframe cache-bust query param defeats momentary 404 from atomic write race | Common Pitfall #5 | If wrong, occasional reload shows blank iframe; user retries; not a blocker |
| A3 | zutron adoption deferred to Phase 3 (install dep, don't wire) | Standard Stack | If renderer-state breakdown demands main-bridged store earlier, planner can revise; install is unchanged |
| A4 | Forge packager copies `node_modules/.bin/claude-agent-acp` into the packaged `.app`/`.exe` | Vite Main-Bundle Config | If wrong, packaged app fails ACP spawn with `ENOENT`; verify with `pnpm package` smoke before phase gate |
| A5 | Iframe origin for postMessage will be `http://127.0.0.1:${port}` (not `null`/file) | Stub renderer wiring | If wrong, postMessage origin checks reject the goto message; LIVE-02 fails. Mitigation: use exact `http://127.0.0.1:${port}` string from `server:ready` |

These five claims are tagged `[ASSUMED]` and need user confirmation OR validation during planning/execution. None of them affect correctness of the locked decisions in CONTEXT.md.

## ⚠ Context Decisions Requiring Update

**None.** Every locked decision in CONTEXT.md (D-25 through D-50) is consistent with what was found in the ACP package source and the supporting library docs. Specific cross-checks:

- **D-29 (NDJSON via readline):** ACP SDK uses the same approach (`ndJsonStream` accumulates and splits on `\n`, JSON.parses, logs+skips failures). Our use of Node's built-in `readline` is functionally equivalent to the SDK's hand-rolled accumulator and gives us multi-byte UTF-8 safety as a bonus. ✓ Compatible.
- **D-31 (stderr for auth detection):** Confirmed — bin's `unhandledRejection` handler routes auth errors to stderr; bin's `console.log = console.error` reroute means ANY non-stdout output flows there. ✓ Compatible.
- **D-32 (1 retry within 30 s):** Source doesn't constrain retry policy — this is purely our shell logic. ✓ Compatible.
- **D-36 (graceful shutdown via wait-for-idle):** Confirmed — bin's `connection.closed.then(shutdown)` plus `agent.dispose()` is the right cooperative shutdown path. Our "close stdin instead of SIGTERM-first" is the canonical sequence. ✓ Compatible.
- **D-40 (`/__live` WS endpoint):** No ACP relationship; the WS is for our viewer iframe, not ACP. ✓ Compatible.
- **D-42 (800 ms debounce):** ACP doesn't constrain this; chokidar's `awaitWriteFinish: 300` stacks beneath. Total worst case 1.1 s for a 12-file burst — within ROADMAP SC#3 ("exactly one iframe reload") and PITFALLS.md §4 recommendation (800–1200 ms). The deviation from REQUIREMENTS LIVE-01's "300–500 ms" is an explicit choice (PLAN.md must justify). ✓ Compatible — no protocol concern.

If any of D-25..D-50 had been contradicted by source, this section would call it out explicitly. They aren't, so this section is a clean "no change required."

## Open Questions

1. **Should Phase 2 advertise `_meta.gateway: true` in `clientCapabilities.auth`?**
   - **What we know:** The ACP bin supports a `gateway` auth method when the client advertises it, allowing routing through a custom gateway URL with custom headers. This is for users on enterprise/Bedrock setups.
   - **What's unclear:** PROJECT.md says we inherit the user's existing Claude Code auth as-is — gateway routing would be a deliberate departure.
   - **Recommendation:** Phase 2 sets `auth: undefined` in `clientCapabilities` (use SDK default `{ terminal: false }`). Defer gateway support to a future phase if a user actually needs it.

2. **What permission policy should Phase 2 use for `session/request_permission`?**
   - **What we know:** When the agent invokes a tool, it sends `session/request_permission` to us. We must respond with `{ outcome: { outcome: "selected", optionId: "<id>" } | { outcome: "cancelled" } }`. Permission options come from the agent's `.claude/settings.json` allowlist.
   - **What's unclear:** Phase 2 stub has no UI for permission prompts.
   - **Recommendation:** Phase 2 implements an auto-respond stub that picks the first `allow_once` option if present, else `cancelled`. Log every permission request to the sink so we can audit. **Phase 4 owns the polished prompt UI.** Document this as a Phase 2 limitation: tools that aren't pre-allowlisted in `.claude/settings.json` will be auto-cancelled in the stub.

3. **Should Phase 2's stub also wire `unstable_resumeSession`?**
   - **What we know:** ACP 0.31.0 supports `session/resume` (acp-agent.js:337). Useful for the SESSION-01 warm-reuse pattern.
   - **What's unclear:** D-34/D-36 keep the same child process alive across the warm-idle window — so `session/resume` is unnecessary. The session is still alive; we just stop sending prompts.
   - **Recommendation:** Phase 2 does NOT use `session/resume`. The warm-idle pattern is purely "don't kill the process." `session/resume` becomes relevant in Phase 4 when we cold-restart for OPEN-01. Note this distinction in PLAN.md.

## Sources

### Primary (HIGH confidence — source code read directly)
- `@agentclientprotocol/claude-agent-acp@0.31.0` package tarball — extracted to `/tmp/acp-pkg/package/`:
  - `dist/index.js` (bin entry point) — verified stdout-purity redirect, stdin-EOF shutdown, `unhandledRejection` handling
  - `dist/acp-agent.js` — verified `runAcp()`, `initialize` capabilities response, `newSession`, lifecycle methods
  - `dist/acp-agent.d.ts` — Agent interface signatures
  - `dist/utils.js` — `nodeToWebReadable/Writable`, `Pushable`
- `@agentclientprotocol/sdk@0.20.0` package tarball — extracted to `/tmp/sdk-pkg/package/`:
  - `dist/schema/index.js` — `AGENT_METHODS`, `CLIENT_METHODS`, `PROTOCOL_VERSION`
  - `dist/schema/zod.gen.js` — request/response Zod schemas (specific lines cited inline above)
  - `dist/acp.js` — `AgentSideConnection` request/notification dispatch table
  - `dist/stream.js` — `ndJsonStream` framing implementation
  - `dist/jsonrpc.d.ts` — JSON-RPC envelope types
- `npm view @agentclientprotocol/claude-agent-acp@0.31.0` — package metadata + dependencies + publish date 2026-04-24

### Secondary (MEDIUM confidence — official docs cross-verified)
- expressjs.com/en/5x/api.html — Express 5 static middleware options + Node version requirement
- github.com/paulmillr/chokidar README — chokidar 5 ESM-only + Node 20+ + watch options
- github.com/websockets/ws docs — WebSocketServer noServer/upgrade pattern
- nodejs.org/api/readline.html — `crlfDelay`, multi-byte UTF-8 handling via StringDecoder
- electronjs.org/docs/latest/api/app — `requestSingleInstanceLock` semantics

### Tertiary (LOW confidence — assumed/inferred, see Assumptions Log)
- AV scanning impact on Windows first-launch (A1) — common guidance, not source-verified
- Iframe cache-bust query param effectiveness against atomic write race (A2) — standard practice, not measured here
- zutron deferral to Phase 3 (A3) — opinion based on Phase 2 stub scope
- Forge packager including `.bin/claude-agent-acp` (A4) — assumed default; needs `pnpm package` smoke test
- postMessage origin string format (A5) — derived from Electron `BrowserWindow` loading behavior

## Metadata

**Confidence breakdown:**
- ACP Protocol Reference: HIGH — read package source directly
- NDJSON Framing Pattern: HIGH — built on Node stdlib + verified ACP framing
- Express+ws Shared Port Pattern: HIGH — Express 5 docs + ws docs
- chokidar 5 Watch Recipe: HIGH — chokidar README
- Vite Main-Bundle Config: MEDIUM — Forge plugin behavior is documented but not always pinned to a single URL; pattern is well-known
- Common Pitfalls: HIGH for #1–#7 (verified or directly observable), MEDIUM for #8–#9 (inferred), LOW for #10 (race-condition mitigation is correct in spirit but rare in practice)
- Don't Hand-Roll: HIGH — every recommendation is a stdlib or single-purpose package well-documented elsewhere

**Research date:** 2026-04-26
**Valid until:** 2026-05-26 (30-day window — ACP 0.31.0 is stable but the surrounding ecosystem moves quickly; revisit if Phase 2 execution slips past late May)

---
*Phase: 02-transport-backbone*
*Researched: 2026-04-26*
*Phase 2 source-of-truth for the planner; supersedes generic STACK.md/ARCHITECTURE.md/PITFALLS.md guidance where they conflict on Phase 2 specifics.*
