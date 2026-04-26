# Architecture Research

**Domain:** Electron desktop app wrapping an existing CLI agent workflow (Claude Code via ACP)
**Researched:** 2026-04-26
**Confidence:** HIGH

---

## 1. Process Topology

### 1.1 System Overview

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  ELECTRON MAIN PROCESS  (Node.js, owns all long-lived resources)             │
│                                                                              │
│  ┌──────────────────┐   ┌─────────────────────┐   ┌───────────────────────┐ │
│  │  ACP Session     │   │  HTTP File Server   │   │  File Watcher         │ │
│  │  Manager         │   │  (localhost:RANDOM)  │   │  (chokidar)           │ │
│  │  ┌────────────┐  │   │  root: output/      │   │  scope: output/<slug>/│ │
│  │  │ ACP child  │  │   │  CORS: same-origin  │   │  → debounced events   │ │
│  │  │ (stdio     │  │   │  + WS upgrade path  │   └────────┬──────────────┘ │
│  │  │  JSON-RPC) │  │   └──────────┬──────────┘            │               │
│  │  └────────────┘  │              │                        │               │
│  └────────┬─────────┘              │                        │               │
│           │  IPC (ipcMain)         │ HTTP + WS              │ WS push        │
└───────────┼────────────────────────┼────────────────────────┼───────────────┘
            │ Electron IPC           │                        │
┌───────────┼────────────────────────┼────────────────────────┼───────────────┐
│  ELECTRON RENDERER  (Chromium, TypeScript + React + Vite)                   │
│           │                        │                        │               │
│  ┌────────▼──────────────────────┐ │                        │               │
│  │  React App Shell              │ │                        │               │
│  │  ┌──────────┐ ┌─────────────┐ │ │                        │               │
│  │  │  Chat    │ │  Viewer     │ │ │                        │               │
│  │  │  Pane    │ │  Pane       │ │ │                        │               │
│  │  │          │ │  ┌────────┐ │ │ │                        │               │
│  │  │ ACP msg  │ │  │ iframe │◄├─┼─┘    WS reload signal   │               │
│  │  │ renderer │ │  │ (deck) │ │ │◄──────────────────────────┘               │
│  │  │          │ │  └────────┘ │ │                                          │
│  │  └──────────┘ └─────────────┘ │                                          │
│  └───────────────────────────────┘                                          │
└──────────────────────────────────────────────────────────────────────────────┘
            │
┌───────────▼──────────────────────────────────────────────────────────────────┐
│  SUBPROCESSES  (spawned by main, not renderer)                               │
│                                                                              │
│  ┌────────────────────────┐   ┌────────────────────────────────────────────┐ │
│  │  @agentclientprotocol/ │   │  Python (uv run)                          │ │
│  │  claude-agent-acp       │   │  - scripts/verify.py (Playwright)         │ │
│  │  (one per active deck)  │   │  - scripts/export_pptx.mjs (Node child)   │ │
│  │  stdio JSON-RPC         │   │    invoked by ACP agent via Bash tool     │ │
│  └────────────────────────┘   └────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 IPC Boundary Map

| Resource | Owner | Cross-boundary protocol |
|---|---|---|
| ACP child process | Main | `ipcMain`/`ipcRenderer` (JSON, named channels) |
| HTTP server (port, origin) | Main | Main sends port number to renderer via `ipcMain` on startup |
| File watcher events | Main | WS push to iframe; optionally relayed through renderer via IPC |
| Transcript file read/write | Main | IPC call from renderer; main does FS I/O |
| EDITMODE block rewrite | Main | IPC call `tweaks:persist` from renderer after postMessage event |
| Bootstrap / doctor output | Main | Streaming IPC events `bootstrap:progress` → renderer progress UI |
| Python subprocess (uv run) | ACP child (Bash tool) | ACP child shells out; results come back through ACP tool output |

### 1.3 What Runs Where

**Renderer only:**
- React UI shell, chat pane, gallery view, workspace layout
- ACP message rendering (streaming text, tool call cards, artifact references)
- Tweaks postMessage bridge (listen/send to deck iframe via `iframe.contentWindow.postMessage`)
- WS client that receives file-change events and triggers iframe reload

**Main only:**
- ACP child process lifecycle (spawn, idle TTL, clean shutdown)
- HTTP server (express or built-in `http`) — static file serving + WS upgrade
- chokidar file watcher — one scope per active deck slug
- Transcript persistence (JSON read/write to disk)
- EDITMODE block rewrite on disk
- Bootstrap / doctor orchestration (spawn shell subprocesses, stream stdout)
- Port allocation (random port bound on `127.0.0.1` only)

**ACP child process:**
- Vanilla Claude Code binary (`@agentclientprotocol/claude-agent-acp`, bin: `claude-agent-acp` — formerly `@zed-industries/claude-code-acp`, deprecated/renamed March 2026)
- Inherits the repo's `.claude/` config, skills, permissions, subagents
- Shells out to `uv run python scripts/verify.py` and `uv run node scripts/export_pptx.mjs` via its Bash tool — these run as grandchildren of main

---

## 2. ACP Session Lifecycle

### 2.1 Per-Deck Session Ownership

One ACP session per active deck. Main process owns the session; the renderer never holds a reference to the process, only to the IPC channel.

```
Gallery action: "Open deck / Create new"
        │
        ▼
Main: is there an existing ACP session for this slug?
        │
     YES │ idle?              NO
        │  ├─ YES → cancel TTL timer, reuse session
        │  └─ NO  → session has active work; cannot switch yet
        │             (renderer shows "agent is busy" and waits)
        ▼
Main: spawn claude-agent-acp
  process.spawn('claude-agent-acp', [], {  // bin from @agentclientprotocol/claude-agent-acp
    cwd: <repo-root>,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env }  // inherit auth
  })
        │
        ▼
Main: send deck-context handoff message (§2.4)
        │
        ▼
Renderer: display persisted transcript (read-only replay)
          while streaming the live ACP session forward
```

### 2.2 Warm-Idle TTL Behavior

TTL = 120 seconds (recommended; configurable). Starts when the user navigates to gallery.

```
User clicks "Back to gallery"
        │
        ▼
Main: is session active? (§2.3 active-work detection)
        │
     ACTIVE          IDLE
        │              │
        │              ▼
        │        Main starts TTL timer (120s)
        │        Session stays alive (warm)
        │              │
        │        User pops back?  YES → cancel timer, resume
        │              │          NO → timer fires
        │              ▼
        │        Main: clean shutdown (§2.5)
        │
        ▼ (when work completes)
        [re-evaluate: is user still in gallery? start TTL]
```

The gallery view shows a "warm" indicator badge on the deck card if its session is still alive. Clicking it skips cold-start latency.

### 2.3 Active-Work Detection

A session is considered "active" if ANY of the following is true:

| Condition | Detection method |
|---|---|
| Streaming response in flight | ACP JSON-RPC stream not yet closed (track `isStreaming` flag set on first chunk, cleared on `stream_end` event) |
| Tool call in flight | ACP reported a tool call that has not yet returned a result (`pendingToolCalls.size > 0`) |
| Export running | `exportInFlight` flag set when user triggers export, cleared when ACP reports the export tool call completed |
| Verification running | Same pattern — `verifyInFlight` flag, set/cleared via ACP tool call lifecycle events |

Main maintains a per-session `ActivityState` object. Before any destructive action (TTL shutdown, user-initiated close), main checks `ActivityState.isIdle()`. If not idle, it defers the action and queues it to re-evaluate when the state transitions to idle.

**"Never kill active work" guarantee:** The TTL timer does NOT fire a hard kill. It fires a `scheduleShutdown()` call, which sets a `wantsShutdown` flag. The actual `SIGTERM` + stdio close is only sent after `ActivityState.isIdle()` returns true. The UI may show a "finishing up…" banner during this window.

### 2.4 Deck-Context Handoff Message

When opening an existing deck, main sends this as the first user message to the fresh ACP session (before the renderer's input is enabled):

```json
{
  "role": "user",
  "content": "You are being reopened for an existing deck. Here is the context:\n\n- Workspace root: /absolute/path/to/claude-pptx-design\n- Deck slug: <slug>\n- Deck file: output/<slug>/presentation.html\n- deck-stage.js: output/<slug>/deck-stage.js\n- Verification report: output/<slug>/screenshots/_report.json (if present)\n- PPTX artifact: output/<slug>/<slug>.pptx (if present)\n\nPlease read the existing deck file before making any edits. Do not generate a new deck. Wait for the user's first message.\n\nLast session summary (for continuity):\n<last 2-3 lines of persisted transcript or empty if none>"
}
```

For new decks, no handoff is needed — the renderer's first user message (`/deck <intent>`) is the session opener.

### 2.5 Clean-Shutdown Sequence

```
1. Main sets session.wantsShutdown = true
2. Main polls ActivityState.isIdle() every 500ms (max 30s watchdog)
3. On idle:
   a. Send ACP JSON-RPC shutdown notification (if protocol supports it)
   b. Close stdin pipe → ACP child receives EOF
   c. Wait 2s for graceful exit
   d. If still alive: SIGTERM
   e. Wait 2s
   f. If still alive: SIGKILL (last resort, logged as warning)
4. Main removes session from registry
5. Main stops file watcher for this slug (if no other consumer)
6. Main emits `session:closed` IPC event to renderer
```

---

## 3. Per-Deck Transcript Persistence

### 3.1 Recommended Location

```
output/<slug>/.transcript.json
```

Rationale:
- Co-located with the deck artifacts — easy to find, easy to delete together
- Accessible to the HTTP server root but not publicly exposed (`.` prefix is conventional for hidden files; the HTTP server should refuse to serve files matching `/\..*/`)
- Does not require a separate `app.getPath('userData')` lookup — the repo root is the single workspace
- Survives reinstalling the app (userData would not)

Alternative considered: `app.getPath('userData')/transcripts/<slug>.json` — rejected because it separates the transcript from the deck artifacts and creates an orphan risk when `output/<slug>/` is deleted.

### 3.2 Schema

```json
{
  "schemaVersion": 1,
  "slug": "my-deck-slug",
  "createdAt": "2026-04-26T10:00:00Z",
  "updatedAt": "2026-04-26T11:30:00Z",
  "acpSessionIds": ["session-abc123", "session-def456"],
  "messages": [
    {
      "id": "msg-001",
      "role": "user" | "assistant" | "tool_result",
      "content": "string or array of content blocks",
      "timestamp": "2026-04-26T10:00:05Z",
      "acpSessionId": "session-abc123",
      "toolCall": {
        "id": "tool-001",
        "name": "Bash",
        "input": { "command": "uv run python scripts/verify.py ..." },
        "result": "...",
        "durationMs": 4200
      } | null
    }
  ]
}
```

`acpSessionIds` is an append-only list — each time the deck is reopened, the new session ID is appended. This allows future tooling to distinguish "what was said in this session" vs. "what was said historically."

### 3.3 Write Strategy

Main process owns all writes. Append-on-message: each ACP message is appended to the `messages` array and the file is atomically written (write to `.transcript.json.tmp`, then `fs.rename`). This avoids partial writes on crash.

### 3.4 Loading into Chat Pane on Reopen

```
Gallery: user clicks deck card
        │
        ▼
Main: read output/<slug>/.transcript.json
        │
        ▼
Main: send full messages array to renderer via IPC `transcript:load`
        │
        ▼
Renderer: renders all historical messages as read-only
          (visually identical to live messages but with "previous session" 
           date-separator dividers between sessions)
        │
        ▼
Main: spawns fresh ACP session, sends deck-context handoff
        │
        ▼
Renderer: live messages begin appending below the historical replay
```

### 3.5 Interaction with Fresh ACP Session

The fresh ACP session has no knowledge of the transcript — it only sees what main sends it (the deck-context handoff). The transcript is purely a UI continuity feature. The agent's actual context is the deck file on disk, which is the source of truth. This is by design (PRD §3.2, §6.1).

---

## 4. File Serving and Live Reload

### 4.1 HTTP Server Topology

```
Main process spawns:
  http.createServer() bound to 127.0.0.1:<RANDOM_PORT>
  Root: <repo>/output/
  
  Routes:
    GET  /*           → static file serve (mime-typed)
    GET  /.hidden*    → 403 (block dotfiles incl. .transcript.json)
    GET  /ws          → WebSocket upgrade (live-reload channel)
  
  CORS: no CORS headers needed (same-origin: iframe src is 127.0.0.1:PORT)
  Electron's webPreferences: { webSecurity: true } — no file:// bypass needed
```

Port is randomized at server startup (`0` → OS assigns). Main stores the port and sends it to renderer via `ipcMain` on the `server:ready` event. The renderer constructs iframe src as `http://127.0.0.1:${port}/<slug>/presentation.html`.

The viewer HTML (`assets/viewer.html`) is NOT served from this server — it is inlined or loaded from the renderer bundle. The iframe only loads the deck, not the viewer wrapper.

### 4.2 File Watcher Scope

One chokidar watcher per active deck slug (not the whole `output/`). Scope:

```
output/<slug>/
  presentation.html      ← primary watch target
  deck-stage.js          ← watch (agent may update it)
  screenshots/           ← ignored (don't trigger reload on verify runs)
```

`screenshots/` is explicitly ignored to avoid spurious reloads during verification (which writes 12+ PNGs rapidly). Implementation:

```javascript
chokidar.watch(`output/${slug}`, {
  ignored: [/screenshots/, /\.transcript\.json\.tmp/],
  ignoreInitial: true,
  awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 50 }
})
```

When a deck is closed (user navigates to gallery), the watcher for that slug is stopped. If the session TTL expires and the deck is fully closed, the watcher is also removed.

### 4.3 Debounce Strategy for Burst Writes

The agent commonly writes multiple sibling files in a rapid burst (HTML + deck-stage.js, or multiple incremental edits). Strategy:

1. `chokidar` `awaitWriteFinish` with `stabilityThreshold: 300ms` handles the within-file stability (no reload until the file handle is released for 300ms).
2. On top of that, main applies a per-slug debounce of **500ms** across all file events in the slug directory. The debounce resets on each new event. This means a burst of 12 writes over 800ms collapses to a single reload event fired at T+800ms+500ms = T+1300ms — within the ~1s goal for quieter writes, and acceptable for bursts.
3. The WS reload message payload includes the file path: `{ type: "reload", path: "my-deck/presentation.html", ts: 1714123456789 }`. The renderer-side WS client applies a further 100ms leading-edge deduplication to handle any WS duplicate delivery.

Total worst-case latency for a burst: ~1.3s. Typical single-file write: ~400ms. Both within the PRD §7 ~1s target (single writes hit it; burst writes are a documented ~300ms overage).

### 4.4 WS vs SSE Tradeoffs

**Decision: WebSocket**

| Factor | WebSocket | SSE |
|---|---|---|
| Bidirectional | Yes (not needed now, but useful for future "agent is writing" indicator) | No |
| Node http integration | Requires `ws` package or manual upgrade | Native `EventSource` on client, no npm package needed |
| Electron compatibility | Fully supported in Electron's Chromium | Fully supported |
| Reconnect on nav | Must implement manually | Browser handles automatically |
| Binary support | Yes | No (text only, fine for our use) |

WS is chosen because it enables a future "agent is actively writing" spinny-indicator without an architecture change. The iframe-side client is ~20 lines:

```javascript
const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.type === 'reload') window.location.reload();
};
ws.onclose = () => setTimeout(() => location.reload(), 1000); // reconnect
```

The WS endpoint is on the same HTTP server (upgrade path), not a separate port.

---

## 5. Tweaks Host

### 5.1 postMessage Routing

The deck iframe and the renderer (React shell) are same-origin on the HTTP server, but the Tweaks postMessage bridge runs between the iframe and the React shell. The React shell is not served from the HTTP server — it's the Electron renderer page. This means there is a cross-origin postMessage:

```
Deck iframe (http://127.0.0.1:PORT)
      │  postMessage({ type: "__edit_mode_available" })
      ▼
Renderer window (electron:// or loaded from disk)
      │  React handler: enables Tweaks button
      │
      │  postMessage({ type: "__activate_edit_mode" })
      ▼
Deck iframe (via iframe.contentWindow.postMessage(msg, `http://127.0.0.1:${port}`))
```

The renderer must explicitly target the iframe origin (`http://127.0.0.1:${port}`) when sending messages to the iframe, and must validate `event.origin === http://127.0.0.1:${port}` on incoming messages to avoid spoofing.

### 5.2 Persistence Path (EDITMODE Rewrite)

```
Deck iframe posts: { type: "__edit_mode_set_keys", edits: { accent: "#ff6b6b", density: "loose" } }
        │
Renderer receives postMessage, validates origin
        │
Renderer sends IPC: ipcRenderer.invoke('tweaks:persist', { slug, edits })
        │
Main receives IPC call
        │
Main reads output/<slug>/presentation.html
        │
Main locates EDITMODE block:
  /\s*\/\*EDITMODE-BEGIN\*\/([\s\S]*?)\/\*EDITMODE-END\*\//
        │
Main merges edits into existing JSON:
  existingJson = JSON.parse(match[1]) || {}
  mergedJson = { ...existingJson, ...edits }
        │
Main writes updated block back to file (atomic: write tmp, rename)
        │
Main returns { ok: true } to renderer
        │
[File watcher fires → debounce → WS reload message → iframe reloads]
[Deck reloads and reads the updated EDITMODE block from the file]
```

### 5.3 Conflict Handling: Agent Editing the Same File

The agent and the user can both cause writes to `presentation.html` simultaneously — the agent via its Bash/Write tool, the user via a Tweaks interaction. Strategy:

**Optimistic last-write-wins with a guard:**

1. Before writing the EDITMODE rewrite, main checks `output/<slug>/presentation.html`'s `mtime` against the mtime it read the file at. If the mtime has changed (agent wrote first), main re-reads the file and re-applies the EDITMODE merge to the freshest version.
2. If the agent is mid-write (file is being written), the atomic write pattern (write + rename) means main either gets the old file or the new file — never a partial write. The worst case is that the EDITMODE rewrite loses a few hundred milliseconds of agent edits and the agent's next write overwrites it anyway.
3. The renderer shows the Tweaks UI as disabled during active agent streaming (tracked via `ActivityState`). This is the primary conflict prevention: if the agent is actively writing, the Tweaks toggle is grayed out and the EDITMODE path is not triggered. Conflict is only possible in the narrow window between the streaming ending and the watcher firing.

**Verdict:** No locking needed. Optimistic mtime-check + agent-streaming-disables-tweaks is sufficient for v1.

---

## 6. Bootstrap Orchestration

### 6.1 Who Runs the Doctor

The doctor runs in **main process**. No sidecar script. Main spawns subprocesses directly (e.g., `child_process.execFile('node', ['--version'])`) and collects results. This is simpler than a sidecar and gives main full control over streaming.

The existing `scripts/doctor.sh` is used as the reference checklist, not invoked directly. v1 re-implements the checks in Node (main process) so results are structured JSON rather than parsed shell stdout.

### 6.2 Progress Streaming to Renderer

```
Main: BootstrapOrchestrator
        │
        ├─ check('node') → { dep: 'node', status: 'ok', version: 'v22.1.0' }
        ├─ check('npm') → { dep: 'npm', status: 'ok', version: '10.7.0' }
        ├─ check('python3') → { dep: 'python3', status: 'missing' }
        ├─ check('uv') → { dep: 'uv', status: 'missing' }
        └─ ...

Each check emits: ipcMain.emit('bootstrap:check', result)
Renderer listens: ipcRenderer.on('bootstrap:check', updateChecklist)
```

Install actions spawn subprocesses with stdout/stderr piped back as `bootstrap:install-log` events. The renderer appends each line to a scrollable log area.

### 6.3 Idempotent Retry

Every check is self-contained and can be re-run. The "retry" button re-runs the full check sequence from scratch. Checks that are already green are shown as green immediately (fast path: check before spawning install). Install commands are idempotent by nature (`uv sync`, `npm install`, etc.).

### 6.4 Avoiding Interactive Installer Prompts

Critical constraint: the app cannot have a terminal for interactive prompts.

| Dep | Install command | Non-interactive flag |
|---|---|---|
| node | Platform package (brew, winget, .pkg, .msi) | No interactive prompts if invoked correctly |
| uv | `curl -LsSf https://astral.sh/uv/install.sh \| sh` (mac/linux) or winget | `--no-modify-path` if needed |
| uv venv | `uv sync --locked` | Non-interactive by default |
| Playwright chromium | `uv run playwright install chromium` | Non-interactive by default |
| npm install | `npm install --no-fund --no-audit` | Non-interactive by default |

For `node` and system-level installs on macOS, the app opens the official installer `.pkg` via `shell.openPath()` and waits for the user to complete it in the system installer — then re-runs the check. This is the only interactive step and is unavoidable for system-level installs. The bootstrap UI explains this: "Node.js installer will open — complete the install, then click 'Re-check'."

---

## 7. Window and State Model

### 7.1 Views

```
App window (single BrowserWindow)
    │
    ├─ BootstrapView       (blocking, shown until all required deps green)
    │
    ├─ GalleryView         (list of output/<slug>/ directories with thumbnails)
    │   ├─ deck cards (thumbnail from screenshots/slide-01.png, last-modified)
    │   ├─ "Create new" CTA
    │   └─ warm-session badges on active deck cards
    │
    └─ WorkspaceView       (active when a deck is open)
        ├─ ChatPane (left)
        │   ├─ transcript replay (read-only historical messages)
        │   └─ live ACP stream
        └─ ViewerPane (right)
            ├─ iframe (http://127.0.0.1:PORT/<slug>/presentation.html)
            ├─ slide picker / navigation controls
            ├─ speaker notes panel
            ├─ Tweaks toggle button
            └─ Export button (triggers agent via chat message)
```

### 7.2 State Preservation on Navigation

| Navigation | Chat state | ACP session | Viewer iframe | File watcher |
|---|---|---|---|---|
| Gallery → Workspace (same deck) | Preserved in memory | Warm (TTL cancelled) | Reloaded | Already running |
| Gallery → Workspace (different deck) | New transcript loaded | New session spawned | New URL | New watcher started |
| Workspace → Gallery | Preserved in memory | Warm (TTL starts) | Torn down | Kept alive during TTL |
| Workspace → Workspace (deck switch) | Previous deck chat preserved in memory (not displayed) | Previous: TTL starts; New: spawned | New URL | Old: kept during TTL; New: started |

**In-memory chat state:** The React component tree for WorkspaceView is not unmounted when navigating to gallery (it is hidden, not destroyed). This preserves scroll position and draft input. The full transcript is also persisted to disk, so memory loss on crash is non-catastrophic.

### 7.3 Multi-Window

**Out of scope for v1.** Single `BrowserWindow`. Rationale: the HTTP server serves `output/` globally, so multiple windows could theoretically each show a different deck — but the ACP session registry and watcher management are scoped to `slug`, and the main/renderer IPC is 1:1 per window. Multi-window would require making the session registry and WS multiplexer window-aware. Defer to v2.

---

## 8. Recommended Project Structure

```
claude-pptx-design/
├── electron/                    # Main process code
│   ├── main.ts                  # BrowserWindow, IPC registration, app lifecycle
│   ├── acpManager.ts            # ACP session spawn, lifecycle, activity state
│   ├── httpServer.ts            # localhost HTTP server + WS upgrade
│   ├── fileWatcher.ts           # chokidar wrapper, debounce, per-slug registry
│   ├── transcriptStore.ts       # read/write .transcript.json per slug
│   ├── tweaksPersister.ts       # EDITMODE block rewrite with mtime guard
│   ├── bootstrapDoctor.ts       # dependency checks + install orchestration
│   └── preload.ts               # contextBridge: expose typed IPC to renderer
│
├── src/                         # Renderer (React + Vite + TypeScript)
│   ├── main.tsx                 # React root
│   ├── App.tsx                  # View router: Bootstrap | Gallery | Workspace
│   ├── views/
│   │   ├── BootstrapView.tsx
│   │   ├── GalleryView.tsx
│   │   └── WorkspaceView.tsx
│   ├── components/
│   │   ├── chat/
│   │   │   ├── ChatPane.tsx
│   │   │   ├── MessageRenderer.tsx
│   │   │   └── Composer.tsx
│   │   ├── viewer/
│   │   │   ├── ViewerPane.tsx
│   │   │   ├── DeckIframe.tsx        # manages iframe src, WS reload listener
│   │   │   ├── SlidePicker.tsx
│   │   │   └── TweaksHost.tsx        # postMessage bridge
│   │   └── gallery/
│   │       ├── GalleryGrid.tsx
│   │       └── DeckCard.tsx
│   ├── hooks/
│   │   ├── useAcpSession.ts          # IPC bridge to ACP manager in main
│   │   ├── useTranscript.ts          # load + append transcript messages
│   │   └── useTweaks.ts              # postMessage lifecycle + persist call
│   └── ipc.ts                        # typed wrappers over contextBridge
│
├── output/                      # Existing — deck artifacts (gitignored)
│   └── <slug>/
│       ├── presentation.html
│       ├── deck-stage.js
│       ├── .transcript.json     # NEW — per-deck transcript
│       └── screenshots/
│
├── assets/                      # Existing — viewer.html, deck-stage.js, etc.
├── scripts/                     # Existing — verify.py, export_pptx.mjs, doctor.sh
├── .claude/                     # Existing — skills, agents, commands
├── pyproject.toml               # NEW — uv project definition
├── uv.lock                      # NEW — locked Python deps
├── package.json                 # Extended with Electron build scripts
└── vite.config.ts               # Vite config for renderer bundle
```

---

## 9. Architectural Patterns

### Pattern 1: IPC over contextBridge (security boundary)

**What:** All main↔renderer communication goes through `contextBridge.exposeInMainWorld` with explicit typed APIs. The renderer never accesses Node APIs directly.

**When to use:** Every main↔renderer call.

**Trade-offs:** Slightly more boilerplate; eliminates `nodeIntegration: true` which is a serious security risk for an app that spawns child processes and serves local files.

```typescript
// preload.ts
contextBridge.exposeInMainWorld('electronAPI', {
  acp: {
    sendMessage: (slug: string, msg: AcpMessage) =>
      ipcRenderer.invoke('acp:send', slug, msg),
    onStream: (cb: (chunk: AcpChunk) => void) =>
      ipcRenderer.on('acp:stream', (_, chunk) => cb(chunk))
  },
  tweaks: {
    persist: (slug: string, edits: Record<string, unknown>) =>
      ipcRenderer.invoke('tweaks:persist', slug, edits)
  }
})
```

### Pattern 2: Activity State Machine (per-session)

**What:** Each ACP session has a state machine with states: `spawning | idle | streaming | tool_pending | export_running | shutting_down`. Transitions are triggered by ACP JSON-RPC events.

**When to use:** Any code that needs to make "is this session safe to interrupt?" decisions.

**Trade-offs:** Small overhead; eliminates race conditions around TTL and user-initiated actions.

### Pattern 3: Atomic File Writes

**What:** All writes to `output/<slug>/` from main (transcript, EDITMODE rewrite) go through write-tmp + rename. Never overwrite in place.

**When to use:** Every main-process file write.

**Trade-offs:** Adds one syscall; prevents partial-write corruption visible to the file watcher.

---

## 10. Data Flow Diagrams

### 10.1 New Deck Creation

```
User types intent in Composer
        │
Renderer: ipcRenderer.invoke('acp:create', { intent })
        │
Main: spawn ACP child for new slug
Main: send "/deck <intent>" as first user message
        │
ACP child: Claude streams response
        │
Main: relay stream chunks → ipcRenderer.emit('acp:stream', chunk)
        │
Renderer: ChatPane renders streaming tokens
        │
ACP child: Claude writes output/<slug>/presentation.html (via Bash/Write tool)
        │
chokidar fires → debounce 500ms
        │
Main: WS send { type: 'reload', path: '<slug>/presentation.html' }
        │
Renderer: iframe WS client receives → window.location.reload()
        │
Viewer shows first draft of deck
```

### 10.2 Tweaks Edit Persistence

```
User toggles Tweaks ON
        │
Renderer: iframe.contentWindow.postMessage({ type: '__activate_edit_mode' }, origin)
        │
Deck iframe: renders Tweaks controls
        │
User adjusts a Tweaks control
        │
Deck iframe: postMessage({ type: '__edit_mode_set_keys', edits: { accent: '#ff6b6b' } })
        │
Renderer: window.addEventListener('message') validates origin
        │
Renderer: ipcRenderer.invoke('tweaks:persist', { slug, edits })
        │
Main: read file → locate EDITMODE block → merge → atomic write
        │
chokidar fires → debounce → WS reload
        │
Deck iframe reloads with updated EDITMODE
```

### 10.3 Mid-Edit Reload Edge Case

The critical edge case: user is actively tweaking AND the agent is streaming a deck update simultaneously.

```
t=0  Agent starts writing presentation.html (Bash/Write tool call open)
t=100 User toggles Tweaks on (tweaks button should be disabled — see §5.3)

[Tweaks button is DISABLED when ActivityState is not idle]
[This case cannot occur if UI guard is enforced]

Recovery path (if guard fails):
t=0  Agent finishes write → chokidar → debounce → WS reload at t=800
t=200 User tweaks → EDITMODE rewrite at t=200 (mtime check: current mtime)
t=800 WS reload fires → iframe loads agent's version (EDITMODE change may be lost)

[Acceptable: agent's write is authoritative; user can re-apply tweak]
[Mitigation: after reload, deck re-posts __edit_mode_available if still in edit mode]
```

---

## 11. Edge Cases

### 11.1 Mid-Edit Reload

If the file watcher fires while the user is mid-Tweaks interaction (Tweaks UI open, no `__edit_mode_set_keys` yet sent):
- Iframe reloads, which closes and reopens the Tweaks UI
- Deck re-posts `__edit_mode_available` on its next mount
- Renderer re-enables Tweaks button; user re-opens Tweaks
- Any unsaved tweak control state is lost (acceptable: user was in the process of adjusting)

Mitigation: the debounce window (500ms) means a quick write+reload won't interrupt a tap gesture in progress. Longer operations (agent rewrites the full deck) will always win over in-progress Tweaks edits, which is correct.

### 11.2 Idle-TTL During Active Work

If the TTL timer fires but `ActivityState.isIdle()` returns false (§2.2):
- `wantsShutdown` flag is set; TTL callback returns without killing the process
- Main polls every 500ms for up to 30s
- If the work completes within 30s: clean shutdown proceeds
- If the work takes >30s (e.g., a long export): watchdog logs a warning, waits further (no hard kill — the 30s is just the polling window; shutdown keeps waiting until `isIdle()` or the user manually closes the app)

The user is shown a "finishing up…" spinner in the gallery deck card if `wantsShutdown && !isIdle`.

### 11.3 EDITMODE Conflict with Agent Edits (§5.3 summary)

- Tweaks UI disabled during `ActivityState !== 'idle'` — primary guard
- Mtime check before EDITMODE write — secondary guard
- If both fail: last-write-wins (agent wins on next file write); no data corruption

### 11.4 HTTP Server Port Collision

Main binds to port 0 (OS-assigned). Cannot collide. Port is communicated to renderer via IPC after bind. If the server crashes and is restarted, main emits `server:restarted` with the new port, and renderer updates all iframe srcs.

### 11.5 Auth Regression at Launch

If `scripts/doctor.sh`-equivalent check detects missing Claude Code auth (no `~/.claude/` credentials or ACP auth failure), the bootstrap screen shows an auth step with instructions: "Run `claude` in a terminal once to authenticate, then re-check." This is surfaced as a required check (blocking), not an optional one.

---

## 12. Build Order (Foundational → Leaf)

### Phase ordering rationale

The dependency graph has a clear layering. Foundational pieces unblock all other work; leaf pieces can be built in parallel once foundations are stable.

```
FOUNDATIONAL (must ship first — everything else sits on these)
│
├─ [F1] Repo: uv + pyproject.toml + uv.lock migration
│         Unblocks: Bootstrap (can detect uv), agent Python subprocesses
│
├─ [F2] Electron scaffold: BrowserWindow, preload, contextBridge IPC skeleton
│         Unblocks: Every renderer feature, every main service
│
├─ [F3] ACP session manager (main): spawn, stdio bridge, activity state machine
│         Unblocks: Chat pane, all agent-triggered flows
│
├─ [F4] HTTP server + chokidar watcher + WS live-reload (main)
│         Unblocks: Viewer pane, live reload, Tweaks
│
└─ [F5] Transcript store (main): read/write .transcript.json
          Unblocks: Chat replay on reopen, Gallery (last-edited timestamp)

STRUCTURAL (build after foundations)
│
├─ [S1] Bootstrap screen: doctor checks + install orchestration (main + renderer)
│         Depends on: F1, F2
│         Unblocks: App can be used end-to-end
│
├─ [S2] Gallery view: scan output/, render deck cards with thumbnails
│         Depends on: F2, F5
│         Unblocks: New deck flow, open deck flow
│
├─ [S3] New deck flow: composer → /deck message → ACP session spawn
│         Depends on: F2, F3, F5
│         Unblocks: End-to-end new deck creation
│
└─ [S4] Workspace view shell: two-pane layout, chat + viewer
          Depends on: F2, F3, F4, F5

FEATURE COMPLETE (build after structural)
│
├─ [FC1] Chat pane: streaming renderer, tool call cards, transcript replay
│          Depends on: S3, S4
│
├─ [FC2] Viewer pane: iframe, slide picker, notes panel, WS reload client
│          Depends on: S4, F4
│
├─ [FC3] Tweaks host: postMessage bridge, persist via IPC, mtime guard
│          Depends on: FC2, F4
│
├─ [FC4] Open existing deck flow: gallery card → fresh session + handoff + replay
│          Depends on: S2, S4, F5, F3
│
└─ [FC5] Export button: trigger agent via chat message, exportInFlight guard
           Depends on: FC1, F3
```

### Recommended phase ordering for the roadmap

1. **Phase 1 — Repo foundation:** uv migration (F1), Electron scaffold (F2). This is the "can we run at all?" gate.
2. **Phase 2 — Core services:** ACP manager (F3), HTTP server + watcher (F4), transcript store (F5). All main-process services built and IPC-tested with stub renderer.
3. **Phase 3 — Bootstrap:** Doctor + install orchestration (S1). Required for any user to reach the gallery.
4. **Phase 4 — Gallery + new deck:** Gallery view (S2), new deck flow (S3), workspace shell (S4). First end-to-end path: create a deck from the GUI.
5. **Phase 5 — Feature complete:** Chat pane (FC1), viewer + live reload (FC2), Tweaks (FC3), open existing (FC4), export (FC5). Polish the full experience.

The insight driving this ordering: the ACP manager and HTTP server are the two riskiest technical pieces (novel integrations with external protocols). Building them in Phase 2 with a stub renderer surfaces integration problems early, before any UI work is blocked on them.

---

## Integration Points

| Boundary | Communication | Notes |
|---|---|---|
| Main ↔ Renderer | Electron IPC (`ipcMain`/`ipcRenderer`) via `contextBridge` | Typed, sandboxed |
| Main ↔ ACP child | stdio JSON-RPC (newline-delimited) | Per-deck process |
| Main ↔ Renderer (streaming) | `ipcRenderer.on('acp:stream', ...)` push events | One event per ACP chunk |
| Main ↔ Renderer (file reload) | WebSocket from HTTP server → renderer WS client | Via iframe, not main window |
| Renderer ↔ Deck iframe | `postMessage` with origin validation | Tweaks bridge |
| ACP child ↔ Python scripts | `child_process.execFile('uv', ['run', ...])` (inside Bash tool) | ACP shells out |
| HTTP server ↔ Filesystem | `fs.createReadStream` for static files | `output/` root |

## Sources

- PRD §2, §3: UX flows and architecture decisions
- PROJECT.md: Requirements, constraints, key decisions
- `.planning/codebase/ARCHITECTURE.md`: Existing CLI workflow (wrapped, not replaced)
- ACP protocol: `@agentclientprotocol/claude-agent-acp` stdio JSON-RPC framing (NDJSON)
- Electron security best practices: `contextBridge`, no `nodeIntegration`
- chokidar docs: `awaitWriteFinish` for burst-write debounce

---

*Architecture research for: claude-pptx-design Electron desktop app*
*Researched: 2026-04-26*
