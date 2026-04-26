# Phase 2: Transport Backbone - Context

**Gathered:** 2026-04-26 (auto mode — assumptions backed by ARCHITECTURE.md, PITFALLS.md, STACK.md)
**Status:** Ready for planning

<domain>
## Phase Boundary

All non-UI infrastructure for the deck workflow is in place and verifiable through a stub renderer. Concretely: spawn `@agentclientprotocol/claude-agent-acp` from main with a JSON-RPC NDJSON stdio bridge, run a localhost-only HTTP server bound to `127.0.0.1:0` rooted at `output/` with a WebSocket upgrade for live reload, watch each active deck's directory with chokidar (debounced), and own per-deck ACP session lifecycle (spawn / warm-idle TTL / clean shutdown / crash recovery) entirely in the main process.

The renderer in this phase is a **throwaway stub**: a minimal React surface exposing the IPC seams needed to satisfy the five success criteria (send-and-stream, kill-and-respawn, burst-write debounce, slide-index restore, never-kill-active-work). All gallery, chat, composer, viewer-chrome, Tweaks, transcript, and bootstrap UI land in Phases 3–4.

Out of scope for Phase 2:
- Bootstrap UI / dependency installer (Phase 3 — BOOT-01..05, BOOT-08)
- Gallery / new-deck composer / workspace shell (Phase 3)
- EDITMODE rewrite, Tweaks postMessage routing, transcript persistence, open-existing flow, export button, polished chat (Phase 4)
- Auto-update, single-tab security audit beyond Pitfall #9, multi-window
- Pre-warming sessions on gallery render (Pitfall #15 mitigation lives in Phase 3 once gallery exists)

</domain>

<decisions>
## Implementation Decisions

### Module layout in `src/main/`
- **D-25:** Phase 2 modules colocate under existing `src/main/` (continuing Phase 1's flat layout — D-02). Concretely: `src/main/acp-manager.ts`, `src/main/acp-bridge.ts`, `src/main/http-server.ts`, `src/main/file-watcher.ts`, `src/main/session-store.ts`, `src/main/activity-state.ts`, `src/main/log-sink.ts`, `src/main/single-instance.ts`, `src/main/ipc.ts`. **Do not** introduce an `electron/` subfolder as the architecture-research doc proposes — that contradicts the locked Phase 1 layout (D-02) and would force a Vite config rewrite.
- **D-26:** A dedicated `src/main/ipc.ts` registers every `ipcMain.handle` / `ipcMain.on` channel and exports the typed channel map. Preload re-uses the same map to keep the contract symmetrical (D-29).

### ACP child process (ACP-01 .. ACP-06)
- **D-27:** **One ACP child per active deck slug.** No multiplexing. Spawn via Node's `child_process.spawn` (not Electron `UtilityProcess`) — STACK.md §4 calls spawn "simpler and sufficient", and we already have the Phase 1 child-process registry to hook into. Register every spawned child with `registerChildProcess` so `before-quit` teardown is automatic.
- **D-28:** **Bin invocation strategy.** Resolve the ACP bin from `<repo-root>/node_modules/.bin/claude-agent-acp` (or `.cmd` on Windows) at spawn time — do not rely on `PATH`. `pnpm install` places the bin there deterministically. Use the `@agentclientprotocol/claude-agent-acp` package's exported TypeScript types to type the JSON-RPC payload shapes; do not import the package's runtime API.
- **D-29:** **JSON-RPC framing.** Read `child.stdout` continuously into a streaming line-splitter (`readline.createInterface({ input: child.stdout })` or a small custom Transform). Each NDJSON line is parsed; parse failures are logged and skipped (do not throw — partial lines mid-buffer must be tolerated). Write outbound messages with a single `child.stdin.write(JSON.stringify(msg) + '\n')`.
- **D-30:** **Stdout backpressure (ACP-06).** Maintain a bounded outbound queue from main → renderer of capacity **256** chunks per session. When full, drop the OLDEST non-essential chunks (intermediate reasoning tokens / telemetry) and keep tool-call results and stream-end markers. The read pipe is never paused — only the IPC fanout is throttled. Log a `dropped_chunks` counter to the log sink (D-37) every time the drop policy fires.
- **D-31:** **Stderr handling (ACP-04).** Pipe `child.stderr` into a 4 KB rolling buffer. On child exit with non-zero code OR no stdout received within **10 s** of spawn, emit a typed IPC event `acp:error` with `{ code: 'auth-not-configured' | 'spawn-failed' | 'crash' | 'timeout', stderrTail: string, exitCode: number | null }`. Pattern-match the stderr tail for known auth strings (`/authentication|api[_ ]key|credentials|unauthorized/i`) to distinguish `auth-not-configured` from `spawn-failed`. Stub renderer just renders the typed code; Phase 3 owns the polished error component.
- **D-32:** **Crash recovery (ACP-05).** Cap auto-respawn at **1 retry within 30 s per slug**. On crash: log to sink, emit IPC `acp:crash` (so stub renders a banner line), respawn the child, replay the most recent deck-context handoff message if one was in flight (otherwise just leave the session ready). Second crash within the 30 s window short-circuits to `acp:error { code: 'crash-loop' }` with no further retries.
- **D-33:** **Spawn env.** Construct the child's `env` explicitly: copy `process.env`, set `PATH` from the resolved tool paths in Phase 1's `userData/config.json` so `uv` / `node` / `pnpm` are reachable to the agent's Bash tool, remove `ELECTRON_RUN_AS_NODE` if present, set `cwd` to the absolute repo root so `.claude/` is discovered. Do NOT pass `shell: true`.

### Session lifecycle (ACP-02, SESSION-01, SESSION-02)
- **D-34:** **Session-key strategy.** Sessions are keyed by `<deck-slug>` in a main-process `Map`. `MAX_LIVE_SESSIONS = 1` (per Pitfall #2 recommendation): when a second slug is requested, the old session enters the SESSION-02 "defer teardown until idle" path — it is never killed mid-tool-call. The new session waits behind it. Stub renderer surfaces this as a "previous session finishing" line.
- **D-35:** **State machine.** Per-session `ActivityState` with explicit states `SPAWNING → IDLE → STREAMING → TOOL_PENDING → IDLE → TTL_PENDING → SHUTTING_DOWN → KILLED`. Transitions only in the defined direction; out-of-order transitions are logged at WARN. `isIdle()` returns true only when state is `IDLE` AND `pendingToolCalls.size === 0` AND no in-flight stream chunk has been seen in the last 250 ms. The state object lives in `src/main/activity-state.ts`.
- **D-36:** **TTL = 120 s** (matches REQUIREMENTS.md SESSION-01). Implemented as a per-session `setTimeout` started when the renderer reports "navigated away from this deck" via IPC `session:released`. On `session:acquired` for the same slug before TTL fires, cancel the timer and reuse the warm session. TTL does NOT call `child.kill()` directly — it sets `wantsShutdown = true` and the clean-shutdown poller (ARCHITECTURE.md §2.5) waits for `isIdle()` first. There is NO 30 s hard kill watchdog in v1; we wait indefinitely for idle (per the "never kill active work" guarantee). Phase 2's stub allows manual force-kill via a debug-only IPC for testing.

### Localhost HTTP file server (VIEWER-01)
- **D-37:** **Single Express 5 + ws on one port.** `http.createServer(app)` with Express handling static files; one `WebSocketServer({ server })` attached to the same HTTP server for upgrade handling. Bind to `127.0.0.1:0` so the OS assigns a port; read the bound port back from `server.address()` and emit IPC `server:ready` with `{ port }` to the renderer.
- **D-38:** **Static root.** `path.join(repoRoot, 'output')`. Use `express.static(outputRoot, { dotfiles: 'deny', etag: true, maxAge: 0 })` to refuse `.transcript.json` / `.transcript.json.tmp` / any `_*.json` etc. by default. Add a separate guard middleware that resolves the requested path with `path.resolve` and asserts the result starts with `outputRoot + path.sep` — return `403` otherwise (Pitfall #9 path traversal).
- **D-39:** **Explicit MIME headers.** Use `mime-db`-equivalent (Express's built-in `send` ships with `mime-db` already) and explicitly set `Content-Type: application/javascript` for `.js` and `application/wasm` for `.wasm`; rely on defaults for the rest. Set `Content-Security-Policy` per response: `default-src 'self' 'unsafe-inline' 'unsafe-eval'; font-src 'self' https://fonts.gstatic.com https://fonts.googleapis.com https://api.fontshare.com data:; img-src 'self' data: blob:; connect-src 'self' ws://127.0.0.1:*` (Pitfall #10).
- **D-40:** **WS endpoint path = `/__live`** (double-underscore prefix matches the deck-stage's `__edit_mode_*` convention so it stays out of any future deck-route conflict). Clients filter by `pathname === '/__live'` on `upgrade`; everything else is rejected.

### File watcher + live reload (VIEWER-02, LIVE-01)
- **D-41:** **One chokidar 5 watcher per active slug**, scope `output/<slug>/`, `ignored: [/screenshots\//, /\.transcript\.json(\.tmp)?$/, /\.bak$/]`, `ignoreInitial: true`, `awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 50 }`. The watcher is started when the slug becomes active and stopped when the slug fully exits (after TTL teardown).
- **D-42:** **Debounce window = 800 ms trailing-edge** at the main-process level on top of chokidar's 300 ms `awaitWriteFinish`. Total worst case for a 12-file burst: ~1.1 s reload latency, well within SC#3 ("exactly one iframe reload"). This consciously OVERRIDES LIVE-01's nominal "300–500 ms" window in favor of PITFALLS.md §4's 800 ms recommendation: the 300–500 ms range is documented in REQUIREMENTS.md as guidance, not a contract; reload-storm prevention is a stronger UX constraint than minimal reload latency. Document the 800 ms choice in PLAN.md so the verifier can't flag it as a requirements drift.
- **D-43:** **Reload payload.** WS broadcast `{ type: 'reload', slug, path, ts }`. The viewer iframe's tiny inlined client (`assets/viewer.html` already exists; Phase 2 does NOT modify it — see D-46) reads the slug it was loaded for and reloads via `location.reload()` only when the WS message slug matches.
- **D-44:** **Slide-index restore (LIVE-02).** Renderer keeps `viewer.<slug>.currentSlideIndex` in a Zustand store. The slide picker in the stub UI mutates the store; the iframe-mount component listens for the deck's `slidechange` postMessage and writes back to the store. On every WS reload, after the iframe's next `load` event, the renderer posts `{ type: 'goto', index }` to the iframe; the existing `<deck-stage>` `goTo(index)` API handles it. No deck-side changes required.

### Stub renderer (replaces D-07's empty branded surface for Phase 2 only)
- **D-45:** **Stub `App.tsx` has three sections, no styling beyond Tailwind defaults:**
  1. **ACP test:** slug input, message textarea, "Send" button, scrolling log of streamed chunks + crash banners + typed errors.
  2. **Viewer test:** slug input → renders an `<iframe src="http://127.0.0.1:${port}/${slug}/presentation.html">` once `server:ready` fires; below it, a number-input slide picker and current-index readout.
  3. **Session test:** "Release session" button (fires IPC `session:released` to start TTL), "Force kill (debug)" button (fires `session:kill` to test SC#5).
  
  This stub is **deleted in Phase 3** when SHELL-02 lands. Mark all three components with `// PHASE-2-STUB: remove in Phase 3 (SHELL-02)` so the Phase 3 planner finds them.
- **D-46:** **`assets/viewer.html` and `assets/deck-stage.js` are NOT modified in Phase 2.** The stub's iframe loads `presentation.html` directly from the localhost server; the picker/notes chrome lives in the renderer above the iframe (not inside `viewer.html`). This avoids touching load-bearing existing code (CLAUDE-CLI-04, CLAUDE-CLI-05) before Phase 4 needs to.

### Preload + IPC surface
- **D-47:** **Replace Phase 1's empty `electronAPI`** with the typed surface needed for the stub. Channels (request/response via `ipcRenderer.invoke`):
  - `acp:send` `(slug: string, msg: string) → Promise<{ ok: boolean }>`
  - `session:acquire` `(slug: string) → Promise<{ ok: boolean }>`
  - `session:release` `(slug: string) → Promise<{ ok: boolean }>`
  - `session:kill-debug` `(slug: string) → Promise<{ ok: boolean }>` (visible only when `process.env.NODE_ENV !== 'production'`)
  - `server:get-port` `() → Promise<number>`
  
  Push events (via `webContents.send` → `ipcRenderer.on`, returning unsubscribe functions per Pattern B in STACK.md §4):
  - `acp:chunk` `(payload: { slug, kind: 'text'|'tool-start'|'tool-result'|'stream-end', data: unknown })`
  - `acp:error` `(payload from D-31)`
  - `acp:crash` `(payload: { slug, attempt: 1|2, willRetry: boolean })`
  - `viewer:reload` `(payload: { slug, path, ts })` — relayed from WS so the renderer can update Zustand even without the iframe being mounted
  - `server:ready` `(payload: { port })`
  
  Never expose `ipcRenderer` itself. Each `on*` helper returns its own unsubscribe function (STACK.md §4 Pattern B).

### Logging + observability (Pitfall #14, foundational)
- **D-48:** **Ship the centralized log sink in Phase 2** — `src/main/log-sink.ts`, no extra dependency. Writes timestamped, level-prefixed, source-tagged lines via `fs.appendFile` to:
  - macOS: `~/Library/Logs/claude-pptx-design/main.log`
  - Windows: `%APPDATA%\claude-pptx-design\logs\main.log`
  - Linux: `~/.config/claude-pptx-design/logs/main.log` (using `app.getPath('logs')` resolves all three).
  
  Tags: `[main]`, `[acp:<slug>]`, `[server]`, `[watcher:<slug>]`, `[ipc]`. Rotation: 5 MB cap, single rolled file (`main.log.1`). Renderer `console.error` calls are NOT routed to the sink in Phase 2 (defer to Phase 3 polished UI work). ACP child stderr always written via the sink with `[acp:<slug>]` tag.

### Single-instance lock (Pitfall #9, foundational)
- **D-49:** **`app.requestSingleInstanceLock()` at startup.** If lock fails, focus existing window via the `second-instance` event and `app.quit()` the duplicate. Wired into `src/main/single-instance.ts`, called from the very top of `app.whenReady()` (before `resolveAndPersistPaths`).

### Heartbeat / cold-start (deferred but noted)
- **D-50:** **Heartbeat: log-only in Phase 2.** If no `acp:chunk` arrives within 30 s while `ActivityState === STREAMING`, log a WARN entry. No user-facing UI heartbeat in this phase — Phase 4 chat polish owns the "agent is still working…" indicator and double-submit prevention.

### Claude's Discretion
- Exact file names within the plan-phase wave breakdown (D-25 lists module names, but the planner can split them across waves).
- Vite-config tweaks needed to bundle Express / ws / chokidar into the main bundle (likely `optimizeDeps.exclude` or `external` for native bindings; planner researches and decides).
- Whether to use a tiny ad-hoc EventEmitter for IPC fanout or compose around `webContents.send` directly.
- Specific stub UI styling (placeholder text, layout — anything readable is fine).
- Test scaffolding for SC verification (no formal unit-test framework per Phase 1 D-no-tests; verification is via manual run + the phase verifier).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` §"Phase 2: Transport Backbone" — requirements, success criteria, plan-phase research note (the ACP source-reading callout is mandatory for the planner)
- `.planning/REQUIREMENTS.md` §"Agent Transport (ACP)" + §"Viewer Transport" + §"Live Reload UX" + §"Open Existing Deck + Session Continuity" — exact requirement wording for ACP-01..06, VIEWER-01..04, LIVE-01..02, SESSION-01..02
- `.planning/PROJECT.md` §Constraints + §"Key Decisions" — Electron over Tauri, vanilla Claude Code via ACP, fresh ACP session per deck, idle TTL, localhost HTTP server rationale
- `.planning/phases/01-foundation/01-CONTEXT.md` — Phase 1 D-04..D-06 (deps NOT installed in Phase 1; Phase 2 owns adding `@agentclientprotocol/claude-agent-acp`, `chokidar`, `ws`, `@types/ws`, `express`, `@types/express`, `zustand`, `zutron`); D-22 (`src/main/paths.ts` is the resolver Phase 2 imports)

### Stack pinning (versions are LOCKED — do not re-research)
- `.planning/research/STACK.md` §"Recommended Stack" — `@agentclientprotocol/claude-agent-acp` 0.31.0, chokidar 5.x, ws 8.x, express 5.x, zustand 5.0.12, zutron latest
- `.planning/research/STACK.md` §3 (Agent Transport) — package rename chain (CRITICAL: use `@agentclientprotocol/claude-agent-acp`, NOT the deprecated `@zed-industries/...`); JSON-RPC NDJSON framing details; recommended IPC pattern
- `.planning/research/STACK.md` §4 (IPC: contextBridge + ipcRenderer for Streaming) — Pattern A (request/response) + Pattern B (push streaming) with unsubscribe; security rules (informs D-47)
- `.planning/research/STACK.md` §5 (Local File Server + Live Reload) — Express + ws on same port; `127.0.0.1:0` binding; chokidar 5 ESM-only requirement
- `.planning/research/STACK.md` §6 (uv) — `resolveUvBin` pattern (already implemented in Phase 1's `src/main/paths.ts`; Phase 2 imports it for any `uv run` debugging surface)

### Architecture (the spine of this phase)
- `.planning/research/ARCHITECTURE.md` §1 (Process Topology) — system overview ASCII diagram + IPC boundary map + what runs where
- `.planning/research/ARCHITECTURE.md` §2 (ACP Session Lifecycle) — per-deck ownership, warm-idle TTL state diagram, active-work detection table, deck-context handoff message format (Phase 4 will implement OPEN-flow handoff; Phase 2 only needs the new-session path), clean-shutdown sequence
- `.planning/research/ARCHITECTURE.md` §4 (File Serving and Live Reload) — HTTP topology, watcher scope, debounce strategy (D-42 deviates: 800 ms instead of the doc's 500 ms — see decision rationale), WS-vs-SSE rationale
- `.planning/research/ARCHITECTURE.md` §10.1 (New Deck Creation data flow) — end-to-end flow Phase 2's stub will exercise
- `.planning/research/ARCHITECTURE.md` §11 (Edge Cases) — mid-edit reload, idle-TTL during active work, port collision (Phase 2 implements all three guards)

### Pitfalls relevant to Phase 2 (each has a Phase-2 mitigation in the decisions above)
- `.planning/research/PITFALLS.md` §1 (Zombie subprocesses) — Phase 1's `child-processes.ts` registry is the existing scaffold; Phase 2 spawns must call `registerChildProcess`
- `.planning/research/PITFALLS.md` §2 (ACP session leaks) — D-34/D-35 implement the slug-keyed map + state machine + `MAX_LIVE_SESSIONS = 1`
- `.planning/research/PITFALLS.md` §3 (stdio deadlock) — D-30 bounded queue + drop-oldest non-essential
- `.planning/research/PITFALLS.md` §4 (Reload storm) — D-42 800 ms debounce
- `.planning/research/PITFALLS.md` §6 (uv not in PATH) — Phase 1 D-22 `paths.ts` already addresses; D-33 inherits resolved PATH into ACP child env
- `.planning/research/PITFALLS.md` §9 (Path traversal + port collision) — D-38 path containment + D-37 port 0 + D-49 single-instance lock
- `.planning/research/PITFALLS.md` §10 (CSP / MIME types) — D-39 explicit headers
- `.planning/research/PITFALLS.md` §11 (ACP auth-not-configured) — D-31 stderr capture + typed error mapping
- `.planning/research/PITFALLS.md` §14 (No unified logging) — D-48 ship the log sink now
- `.planning/research/PITFALLS.md` §15 (Cold-start latency) — D-50 log-only in Phase 2; Phase 4 owns user-facing UI

### Existing codebase contracts (DO NOT BREAK)
- `.planning/codebase/ARCHITECTURE.md` §"Architectural Constraints" — `<deck-stage>` API (`goTo`, `next`, `prev`, `index`, `length`, `slidechange`) is load-bearing; D-44 uses `goTo(index)` and the `slidechange` event without modifying the deck file
- `assets/deck-stage.js` — the `<deck-stage>` Web Component that emits `slidechange` and exposes `goTo` (DO NOT modify in Phase 2)
- `assets/viewer.html` — viewer wrapper; NOT used by Phase 2's stub (D-46) and NOT modified

### Files this phase adds or rewrites
- `package.json` — add Phase 2 deps (D-04/D-05 in Phase 1 deferred them to here): `@agentclientprotocol/claude-agent-acp@0.31.0`, `chokidar@^5`, `ws@^8`, `express@^5`, `zustand@^5`, `zutron`; dev deps `@types/ws`, `@types/express`
- `src/main/index.ts` — extended: call single-instance lock first; init log sink; init HTTP server; init session manager; wire IPC channels (rewrites this file)
- `src/main/acp-manager.ts` (new) — D-27..D-36
- `src/main/acp-bridge.ts` (new) — D-29 NDJSON line-splitter + D-30 bounded queue
- `src/main/http-server.ts` (new) — D-37..D-40
- `src/main/file-watcher.ts` (new) — D-41..D-43
- `src/main/session-store.ts` (new) — D-34 slug map
- `src/main/activity-state.ts` (new) — D-35 state machine
- `src/main/log-sink.ts` (new) — D-48
- `src/main/single-instance.ts` (new) — D-49
- `src/main/ipc.ts` (new) — D-26/D-47 typed channel registry
- `src/preload/index.ts` — replace empty `electronAPI` with the typed surface from D-47
- `src/renderer/App.tsx` — replace empty branded surface with the three-section stub (D-45); marked `// PHASE-2-STUB`
- `src/renderer/store/` (new directory) — Zustand stores for `viewer.<slug>.currentSlideIndex` and `acp.<slug>.streamLog`

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable assets (from Phase 1 scaffold + existing repo)
- **`src/main/child-processes.ts`** — `registerChildProcess` + `terminateRegisteredChildren` (Pitfall #1 mitigation already wired into `before-quit`). Every Phase 2 spawn (ACP child, HTTP server is library-internal, file watchers internal) must call `registerChildProcess` for the ACP child explicitly.
- **`src/main/paths.ts`** — `resolveAndPersistPaths` already runs at `app.whenReady()`. Phase 2 uses the persisted `userData/config.json` to construct the ACP child's `PATH` env (D-33).
- **`src/main/config.ts`** — `loadConfig` / `saveConfig` for the Phase 1 schema (`{ paths: { uv, node, pnpm, python3, claude } }`). Phase 2 does not extend the schema; only reads it.
- **`src/main/index.ts`** — already wires `app.whenReady` and `before-quit`. Phase 2 inserts: single-instance lock at top, then log-sink init, then HTTP server start, then session-manager init, then IPC channel registration, BEFORE `createMainWindow()`.
- **`src/preload/index.ts`** — typed `electronAPI` placeholder (D-10) is the mounting point Phase 1 explicitly carved out for Phase 2 (D-29 in Phase 1 docs).
- **`src/renderer/App.tsx`** — empty branded surface to be replaced by the stub (D-45).
- **`assets/deck-stage.js`** — exposes `goTo(index)` and emits `slidechange` (verify by inspection). D-44's slide-index restore relies on these.
- **`output/`** directory — already gitignored. Stub renderer can manually point at any existing slug (e.g., the 2026-04-25-fall-bake demo deck if present) for SC#3/#4 verification.

### Established patterns
- **Phase 1 tsconfig split** (`tsconfig.main.json`, `tsconfig.preload.json`, `tsconfig.renderer.json`) — Phase 2 modules in `src/main/` are picked up automatically by `tsconfig.main.json`.
- **Forge `vite-typescript` template** — Phase 2 must verify chokidar (ESM-only), ws (CJS), and express are bundled correctly into the main process. Likely needs `vite.main.config.ts` adjustments (`build.rollupOptions.external` for `chokidar` if dynamic require fails). Planner researches.
- **Biome lints `src/**`** — every new Phase 2 file must pass `pnpm lint`. No special exclusions.
- **`"type": "module"` at repo root** — main-process bundle output is CJS via the Forge plugin; this works because the bundler unwraps ESM imports. Don't change `"type"` (Phase 1 D-03 — load-bearing for `.claude/hooks/`).
- **No unit tests** (Phase 1 D-no-tests carried forward) — Phase 2 verification is via the phase verifier exercising the five SCs against the stub renderer.

### Integration points
- **ACP child env PATH ← `userData/config.json`** — D-33; the link from Phase 1's path resolver to Phase 2's ACP spawn. Without this, GUI-launched ACP child cannot find `uv` for the Bash tool's `uv run python scripts/verify.py`.
- **IPC `acp:send` → main → ACP child stdin** — the round-trip Phase 2 SC#1 verifies.
- **WS upgrade on the same Express server** — single port shared between HTTP static and live-reload signaling (D-37).
- **Renderer Zustand store ← IPC `viewer:reload` event** — D-44; the picker reads/writes the same slice the WS event triggers re-syncing.
- **Stub `App.tsx` markers `// PHASE-2-STUB: remove in Phase 3 (SHELL-02)`** — Phase 3 planner reads CONTEXT.md and removes them as the SHELL-02 task.

</code_context>

<specifics>
## Specific Ideas

- **"Verifiable through a stub renderer" framing** (ROADMAP §Phase 2 "Why before UI"): every SC must be reproducible by an operator clicking buttons in the stub UI — no code-only test pathway. This drives the stub design in D-45 (each section maps directly to one or two SCs).
- **Debounce window deviation**: D-42 picks 800 ms over LIVE-01's nominal 300–500 ms because PITFALLS.md §4 makes a strong UX case for trailing-edge ≥800 ms. The plan-phase verifier might flag this as a requirements drift; pre-emptively justify in PLAN.md so the verifier accepts the deviation.
- **`MAX_LIVE_SESSIONS = 1` for v1** (Pitfall #2 explicit recommendation) — defers the real "deck switch with previous still finishing" UX to Phase 3 once gallery navigation exists. For Phase 2's stub, "switch slug" while old session is busy = "busy" toast.
- **Logging now, not later**: PITFALLS §14 calls this Foundational. Building it in Phase 2 means every subsequent phase has free observability; deferring means re-instrumenting all of Phase 2's code in Phase 3.

</specifics>

<deferred>
## Deferred Ideas

- **Pre-warming ACP session on gallery load** (Pitfall #15) — Phase 3, where the gallery exists. The hook (`session-store.ts`) is built in Phase 2; Phase 3 adds the pre-warm trigger.
- **EDITMODE block rewrite + atomic write + mtime guard** (TWEAKS-04, Pitfall #5/#13) — Phase 4. Phase 2 does NOT touch `presentation.html` from main.
- **Transcript persistence** (`output/<slug>/.transcript.json`, ARCHITECTURE §3) — Phase 4 with OPEN-02. Phase 2 does add the dotfile-block in `express.static` (D-38) so the file would be safe-by-default if it existed.
- **Polished error/banner/heartbeat UI** — Phase 3 (BootstrapView error UX) and Phase 4 (chat-pane streaming UX). Phase 2 emits the typed IPC events (D-31, D-32) so Phase 3/4 can consume them without re-plumbing.
- **Auto-update via `update-electron-app`** — carried over from Phase 1's deferred list; not relevant here.
- **Universal macOS binary** — Phase 1 deferred; not Phase 2's concern.
- **Pre-warming via UtilityProcess pool** — STACK.md §4 mentions UtilityProcess as an alternative to spawn. Not adopted in v1 (D-27); revisit if startup latency bites.
- **Hot-swap reload** for minor edits (Pitfall #4 alternative) — defer to v2; Phase 2 always does full iframe `location.reload()` per D-42/D-44.
- **Routing renderer `console.error` to log sink** — defer to Phase 3.
- **Multi-window** — out of scope for v1 per ARCHITECTURE §7.3.

</deferred>

---

*Phase: 02-transport-backbone*
*Context gathered: 2026-04-26 (auto mode)*
