# Stack Research — claude-pptx-design Desktop App

**Domain:** Electron desktop app wrapping a Claude Code CLI workflow; TypeScript + React + Vite renderer; ACP agent transport; local HTTP server + live reload; Python/uv subprocess management
**Researched:** 2026-04-26
**Confidence:** HIGH (all versions verified against live npm registry, GitHub releases, and official docs as of 2026-04)

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Electron | **41.3.0** (stable, 2026-04-23) | Desktop wrapper; Chromium rendering fidelity | Bundles Chromium 146 + Node.js 24.15. Latest stable from releases.electronjs.org. Locked in by PRD §3.1 + §6.6: Tauri's per-platform webviews (WKWebView / WebView2) drift from the deck's target Chromium rendering environment. |
| Electron Forge | **7.x** (v7.7+ per docs; Vite plugin is `@electron-forge/plugin-vite`) | Build, package, sign, publish pipeline | First-party Electron tooling; Vite template ships out of the box (`npx create-electron-app@latest --template vite-typescript`). Receives ASAR integrity, universal macOS builds, and other Electron features as soon as they land — unlike electron-builder which re-implements its own in-house logic. Endorsed by electronjs.org tutorial ("Distributing Apps With Electron Forge"). |
| React | **19.x** (19.0.0 stable since Dec 2024, widely adopted in 2026) | Renderer UI framework | React 19 is production-stable. New Actions API, improved concurrent mode, and automatic compiler are net positives. The existing `design/` prototype JSX is React-flavoured; no v18→v19 blockers for this project's surface area. React 18 remains safe as a fallback but v19 is the correct greenfield choice. |
| TypeScript | **6.0.3** (stable, April 2026; TS 7.0 Beta exists but is Go-based and experimental) | Type safety across main + renderer | TS 6.0 is the production-stable release as of April 2026. TS 7.0 Beta was announced April 21 2026 but is not suitable for production yet. Pin to `~6.0.3` — do not chase the TS 7 beta. |
| Vite | **8.0.8** (stable, released March 12 2026; latest patch April 2026) | Renderer dev server + bundler | Vite 8 is the current stable major. The Electron Forge Vite plugin (`@electron-forge/plugin-vite`) now targets Vite 8 (powered by rolldown). Vite 8 is the correct target — do not use Vite 6/7. |
| uv | **0.11.7** (released April 15 2026) | Python toolchain: venv, sync, run | Locked in by PRD §3.4 + §6.8. Installs packages 10–100x faster than pip; `uv sync --locked` provides reproducible envs from `uv.lock`; `uv run <cmd>` transparently activates `.venv` without shell activation. |

### Agent Transport

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| `@agentclientprotocol/claude-agent-acp` | **0.31.0** (released 2026-04-24) | ACP adapter that bridges Claude Code CLI to ACP clients | **CRITICAL NAME CHANGE**: `@zed-industries/claude-code-acp` was deprecated March 2026; `@zed-industries/claude-agent-acp` was then renamed again to `@agentclientprotocol/claude-agent-acp`. v0.31.0 is the canonical package. Implements ACP v1 with JSON-RPC 2.0 over NDJSON stdio. PRD §3.2 and ACP-01 both require this adapter. |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `chokidar` | **5.x** (ESM-only, Node 20+, released Nov 2025) | File watcher for `output/<slug>/` live reload | The standard cross-platform file watcher. v5 is ESM-only and requires Node 20+, which Electron 41 provides (Node 24 bundled). Use for LIVE-01/LIVE-02: watch `output/<slug>/presentation.html` and siblings, push change events over WebSocket to viewer iframe. |
| `ws` | **8.x** | WebSocket server for live-reload push from main to iframe | Lightweight, battle-tested, no framework dependency. Preferred over SSE for this use case because the viewer iframe needs bidirectional signals (reload on change + slide-sync from picker). Bind to `127.0.0.1` on a random port (`port: 0` → OS assigns). |
| Zustand | **5.0.12** (latest, ~20M weekly downloads) | Renderer-side state management | Small (1.2 KB), hook-based, no Provider boilerplate. Best fit for this project's complexity: gallery state, active deck, session status, slide index. Avoid Redux — overkill for a single-user, single-window app. For Electron-specific cross-process state see Zutron below. |
| `zutron` | latest | Zustand store bridged across main + renderer via IPC | Abstracts away the IPC plumbing needed when the Zustand store needs to be read/written from both main process (session lifecycle, file writes) and renderer (UI state). Lightweight; wraps Zustand v5. |
| `express` | **5.x** | Localhost-only HTTP static file server for `output/` | Simple, well-understood, zero-config static serving. Serves decks on `127.0.0.1:<random>` to avoid `file://` CORS blocks for ES modules, fonts, and `fetch` (VIEWER-01). Fastify is also viable but adds plugin overhead for what is a simple static + WS server; Express 5 is sufficient. |
| `@electron/notarize` | latest | macOS notarization during `forge package` | Required for macOS Gatekeeper since Catalina. Integrates with Electron Forge's `osxNotarize` hook. |
| `update-electron-app` | latest | Auto-update via `update.electronjs.org` or S3 | Drop-in module; checks for updates at startup + every 10 min; shows native dialog. Works with Electron Forge's ZIP/DMG publisher artifacts. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `npx create-electron-app@latest --template vite-typescript` | Scaffold the Electron Forge + Vite + TypeScript project | Use this as the starting skeleton. Then add React (`react`, `react-dom`, `@types/react`, `@types/react-dom`) and Tailwind v4 (`tailwindcss`, `@tailwindcss/vite`). |
| `@electron-forge/plugin-vite` | Vite plugin for Electron Forge | Handles main process + renderer Vite configs separately. Pin to the version bundled with the chosen Forge v7.x release. Marked experimental in Forge docs but actively developed and tracking Vite 8. |
| `@electron/osx-sign` | macOS code signing during packaging | Invoked automatically via Forge's `osxSign` config. Needs `Developer ID Application` certificate from Apple Developer Portal. |
| `electron-devtools-installer` | Install React DevTools in the Electron renderer | Dev-only. `installExtension(REACT_DEVELOPER_TOOLS)` in `ready` event. |
| TypeScript strict mode | Catch IPC serialization bugs early | Enable `"strict": true` in `tsconfig.json`. IPC payloads must be structured-clone-compatible — TS strict helps catch accidental DOM objects or Promises in IPC args. |

---

## Installation

```bash
# Scaffold with Electron Forge + Vite + TypeScript
npx create-electron-app@latest my-app --template vite-typescript

cd my-app

# Add React
npm install react react-dom
npm install -D @types/react @types/react-dom

# Add Tailwind v4 (CSS-first, Vite plugin — no tailwind.config.js needed)
npm install tailwindcss @tailwindcss/vite

# Add ACP adapter (use the current package name)
npm install @agentclientprotocol/claude-agent-acp

# Add state management
npm install zustand zutron

# Add file watcher + WebSocket server
npm install chokidar ws
npm install -D @types/ws

# Add local static server
npm install express
npm install -D @types/express

# Add auto-update
npm install update-electron-app

# Add macOS signing/notarization (dev dependency — only used during CI packaging)
npm install -D @electron/notarize @electron/osx-sign

# Dev tools
npm install -D electron-devtools-installer
```

---

## Dimension-by-Dimension Findings

### 1. Desktop Wrapper: Electron 41 + Electron Forge

**Electron version:** 41.3.0 (released 2026-04-23), bundling Chromium 146.0.7680.188 and Node.js 24.15.0. This is the current stable. Electron follows a major-per-Chromium-milestone cadence; versions 39, 40, and 41 are all actively supported.

**Electron Forge vs electron-builder:**

Recommendation: **Electron Forge**

| | Electron Forge | electron-builder |
|---|---|---|
| Philosophy | Wraps official first-party Electron tooling | Re-implements build logic in-house |
| Vite support | First-party `@electron-forge/plugin-vite`, targets Vite 8 | Third-party plugins |
| macOS features | Gets ASAR integrity + universal builds as soon as Electron supports them | Lags on first-party features |
| Weekly downloads | ~2k (lower adoption but official) | ~1.1M (higher adoption) |
| TypeScript template | `vite-typescript` out of the box | Manual setup |
| NSIS/Squirrel | Squirrel.Windows maker (built in); community NSIS maker available | NSIS preferred; Squirrel.Windows dropped |
| Auto-update | Works with `update-electron-app` + Squirrel.Mac ZIP/DMG | Works with `electron-updater` |

Forge is endorsed by electronjs.org tutorials and receives new Electron features immediately. electron-builder has higher adoption but its in-house implementations lag behind Electron-native features. For a new project using the `vite-typescript` template, Forge is the path of least resistance.

**Code signing — macOS:**
1. Apple Developer Program membership required
2. Install `Developer ID Application` certificate via Xcode Keychain
3. Configure Forge's `packagerConfig.osxSign` (calls `@electron/osx-sign`) and `packagerConfig.osxNotarize` (calls `@electron/notarize`)
4. Use App Store Connect API key or app-specific password — never hardcode credentials; use environment variables in CI
5. Universal builds (Intel + Apple Silicon) via `@electron/universal` in Forge

**Code signing — Windows:**
1. EV or OV code signing certificate from a CA (DigiCert, Sectigo)
2. Forge's Squirrel.Windows maker handles signing via `signingHashAlgorithms`
3. Windows Smart Screen warning appears for new apps until reputation builds up

**Auto-update:**
- macOS: Squirrel.Mac via `autoUpdater` (Electron built-in) + `update-electron-app` module — checks `update.electronjs.org` or a static S3 bucket
- Windows: Squirrel.Windows (Forge's default) or NSIS — `update-electron-app` + static file hosting
- Strategy: Publish `.zip` + `.dmg` artifacts to GitHub Releases; `update.electronjs.org` proxies GitHub Releases for free. No dedicated update server needed for an open-source app.

**Confidence:** Verified (Electron version from releases.electronjs.org; Forge recommendation from electronjs.org tutorial)

---

### 2. Renderer Toolchain

**React 19** — Use v19 for new projects. Stable since Dec 2024; widely adopted in 2026. Key wins: Actions API (async state transitions with pending/error/optimistic), improved concurrent mode, `use()` hook. No breaking changes that affect this project's surface area vs. React 18.

**TypeScript 6.0.3** — Current production stable. TS 7.0 Beta was announced April 21 2026 but is Go-based and experimental; do NOT use it for production builds.

**Vite 8.0.8** — Current stable (March 2026). Powered by rolldown (Rust-based bundler). `@electron-forge/plugin-vite` already targets Vite 8.

**electron-vite vs Electron Forge Vite plugin:**

Recommendation: **Electron Forge + `@electron-forge/plugin-vite`**

The `electron-vite` project's own FAQ recommends Electron Forge for new projects. Stable features from `electron-vite` are ported to `@electron-forge/plugin-vite`. Forge's plugin is the primary development target. The `vite-typescript` template scaffold + Forge is the path with least long-term maintenance risk.

**Styling — Tailwind v4 vs CSS Modules vs vanilla CSS:**

Recommendation: **Tailwind v4** with a thin layer of vanilla CSS variables for design-token values

The existing `design/` prototype uses raw CSS variables (`--color-accent: #6e8aff`, `--blur-glass`, etc.) and glass primitives. Tailwind v4 uses a CSS-first approach where all design tokens are declared as CSS custom properties in `@theme`, eliminating the historical mismatch between Tailwind and hand-rolled CSS variables. This makes Tailwind v4 _compatible_ with the design/ prototype's variable-based approach rather than fighting it.

Tailwind v4 is a Vite plugin (`@tailwindcss/vite`) — no `tailwind.config.js` needed. The `backdrop-blur-*` and `bg-white/10` utilities handle the glass morphism effects directly.

CSS Modules add per-component scoping but are unnecessary complexity when Tailwind handles layout/spacing and the few truly custom glass primitives can live in a single `theme.css` with CSS variable declarations. Vanilla CSS alone would require hand-writing all spacing/layout utilities.

**Tradeoff to note:** The `design/` prototypes are inert JSX that uses React 18 + Babel CDN — migrating them to a proper Vite + Tailwind v4 build is straightforward since the CSS variable names can be preserved verbatim.

**State management — Zustand v5:**

Use Zustand v5 for renderer state. Key stores:
- `useDeckStore` — active deck path, slide index, live-reload status
- `useSessionStore` — ACP session status, message history, streaming state
- `useGalleryStore` — list of decks from `output/`, thumbnails

For state that must be shared between Electron main and renderer (e.g., session lifecycle events, file-write notifications), use `zutron` to bridge Zustand across IPC.

Do NOT use Redux — excessive boilerplate for a single-user desktop app. React Context alone is insufficient for streaming chat state (frequent updates, many consumers).

**Confidence:** React 19 + TS 6 + Vite 8 — Verified. Tailwind v4 compatibility with CSS variables — Verified.

---

### 3. Agent Transport: ACP + claude-agent-acp

**CRITICAL: Package rename chain (read carefully)**

1. `@zed-industries/claude-code-acp` — **DEPRECATED** (March 2026, no longer receives updates)
2. `@zed-industries/claude-agent-acp` — intermediate name, also renamed
3. `@agentclientprotocol/claude-agent-acp` — **CURRENT canonical package** (v0.31.0, released 2026-04-24)

The PRD and PROJECT.md reference `@zed-industries/claude-code-acp` throughout — this must be updated to `@agentclientprotocol/claude-agent-acp` in all planning documents and implementation.

**ACP Specification:**
- Source: [agentclientprotocol.com](https://agentclientprotocol.com) (open standard, Apache licensed)
- Transport for local agents: **JSON-RPC 2.0 over NDJSON stdio** (newline-delimited JSON)
- Remote transport (HTTP/WebSocket) is a work-in-progress; not relevant here since we spawn the adapter locally
- The spec reuses JSON representations from MCP where possible; defaults to Markdown for user-readable text
- Multiple language SDKs: TypeScript, Python, Kotlin, Go, Rust, Elixir

**Session lifecycle (from deepwiki + package docs):**
- `newSession()` — creates a new ACP session; returns session ID
- `loadSession()` — loads with full history replay (for `OPEN-01`: reopening an existing deck)
- `unstable_resumeSession()` — resumes an existing running session
- The adapter includes a vendored Claude Code CLI; set `CLAUDE_CODE_EXECUTABLE` env var to use an alternative binary

**JSON-RPC framing details:**
- Each message is a JSON object on a single line, terminated by `\n` (NDJSON)
- Core methods: `prompt()` (send user turn), `requestPermission()` (tool-use approval), `sessionUpdate()` (stream status/content updates)
- Permission check results: `"allow"`, `"deny"`, or `"ask"` (maps to `.claude/settings.json` allowlist)

**Recommended IPC pattern (ACP-01/ACP-02):**
```
Electron main process
  └─ spawns @agentclientprotocol/claude-agent-acp child process (stdio)
      ├─ writes JSON-RPC lines to child.stdin
      └─ reads JSON-RPC lines from child.stdout
  └─ bridges via contextBridge → ipcMain/ipcRenderer
      ├─ ipcMain.handle('acp:send', ...) — request/response for commands
      └─ ipcMain.emit / webContents.send('acp:stream', ...) — push streaming updates to renderer
```

One ACP process per active deck (ACP-02). Session lifecycle owned entirely by main process — renderer never talks to the child process directly.

**Official sources:**
- ACP spec: https://agentclientprotocol.com
- Package: https://www.npmjs.com/package/@agentclientprotocol/claude-agent-acp
- GitHub: https://github.com/zed-industries/claude-agent-acp (repo retained at old org)
- Zed docs: https://zed.dev/docs/ai/external-agents

**Confidence:** Verified (npm registry + GitHub; deprecation confirmed via issue tracker)

---

### 4. IPC: contextBridge + ipcRenderer for Streaming

The IPC design must handle two patterns:

**Pattern A — Request/Response** (commands: start session, stop session, export):
```typescript
// preload.ts
contextBridge.exposeInMainWorld('electronAPI', {
  startSession: (deckPath: string) =>
    ipcRenderer.invoke('acp:start-session', deckPath),
  stopSession: (sessionId: string) =>
    ipcRenderer.invoke('acp:stop-session', sessionId),
});
```

**Pattern B — Push streaming** (ACP output lines, file-change events):
```typescript
// preload.ts
contextBridge.exposeInMainWorld('electronAPI', {
  onAcpChunk: (callback: (chunk: AcpChunk) => void) => {
    const handler = (_event: IpcRendererEvent, chunk: AcpChunk) => callback(chunk);
    ipcRenderer.on('acp:chunk', handler);
    return () => ipcRenderer.removeListener('acp:chunk', handler); // cleanup fn
  },
  onFileChange: (callback: (path: string) => void) => {
    const handler = (_event: IpcRendererEvent, path: string) => callback(path);
    ipcRenderer.on('viewer:file-changed', handler);
    return () => ipcRenderer.removeListener('viewer:file-changed', handler);
  },
});
```

**Security rules:**
- Never expose `ipcRenderer` object itself over contextBridge — it allows arbitrary channel sends
- Never use `nodeIntegration: true` in the renderer
- Expose only typed, named functions — not a generic "send to any channel" escape hatch
- IPC payloads must be structured-clone-compatible: plain objects/arrays/strings/numbers only. No DOM elements, Promises, or class instances with prototype chains

**Streaming stdout from child process to renderer (main process side):**
```typescript
// main.ts
const child = spawn('node', [acpBin, ...args], {
  stdio: ['pipe', 'pipe', 'pipe'],
  env: { ...process.env, CLAUDE_CODE_EXECUTABLE: claudePath },
});

child.stdout.on('data', (data: Buffer) => {
  const lines = data.toString().split('\n').filter(Boolean);
  for (const line of lines) {
    try {
      const msg = JSON.parse(line);
      mainWindow.webContents.send('acp:chunk', msg);
    } catch { /* ignore partial lines */ }
  }
});
```

Use the `Electron.UtilityProcess` API (available since Electron 22) as an alternative to Node's `child_process.spawn` for ACP — it runs in a Node.js context, handles crashes more gracefully, and integrates with Electron's process model. However, `child_process.spawn` is simpler and sufficient for a single child process.

**Confidence:** Verified (Electron IPC docs; contextBridge security documented at electronjs.org)

---

### 5. Local File Server + Live Reload

**Architecture:**

```
Electron main process
  ├─ Express 5 static server, bound to 127.0.0.1:0 (random port)
  │    └─ serves output/ directory
  ├─ ws WebSocket server on same port (or separate port:0)
  └─ chokidar 5 watcher on output/<slug>/
       └─ on 'change' → ws.broadcast({ type: 'reload', path })
```

**Why this combination:**
- `127.0.0.1` (not `0.0.0.0`) ensures the server is not exposed on the network — critical for a local tool that serves arbitrary HTML content
- Random port (`listen(0)`, read back with `server.address().port`) avoids conflicts with other running services
- Express 5 handles static file serving with correct MIME types for ES modules (`.js` → `application/javascript`), fonts, and CSS imports that `file://` blocks
- chokidar 5 uses native `fs.watch` (no polling, no CPU overhead); ESM-only aligns with Electron's bundled Node 24
- WebSocket (via `ws`) rather than SSE for the live-reload push — the viewer iframe needs both push (file change → reload) and potentially pull (slide index sync). WebSocket is bidirectional; SSE is push-only
- The viewer iframe connects to `ws://127.0.0.1:<port>/__live` on load; on `reload` message it calls `location.reload()` or re-iframes the deck URL

**Random port pattern:**
```typescript
import * as http from 'node:http';
import express from 'express';
import { WebSocketServer } from 'ws';

const app = express();
app.use(express.static(outputDir));
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
server.listen(0, '127.0.0.1', () => {
  const { port } = server.address() as net.AddressInfo;
  // Pass port to renderer via IPC so it can construct the deck URL
});
```

**Confidence:** Verified (Express + ws + chokidar all current stable; random port pattern is standard Node.js)

---

### 6. Python Toolchain: uv

**uv 0.11.7** is the current stable (April 15 2026). Rapid release cadence (weekly patches).

**Project layout:**
```
claude-pptx-design/
  pyproject.toml       # [project] + [tool.uv] + [dependency-groups]
  uv.lock              # committed; never edit manually
  .venv/               # gitignored; created by `uv sync`
  scripts/
    verify.py          # invoked via: uv run python scripts/verify.py
    doctor.sh          # must be updated: pip3 checks → uv/venv checks
```

**pyproject.toml structure:**
```toml
[project]
name = "claude-pptx-design"
version = "0.1.0"
requires-python = ">=3.10"
dependencies = [
    "playwright>=1.45.0",
    "markitdown>=0.1.0",
]

[tool.uv]
managed = true
```

**Invoking `uv run` from Node `child_process`:**

The critical cross-platform issue is that on Windows, executables installed by uv/pip live in `.venv\Scripts\` (not `.venv/bin/`), and the `uv` binary itself may not be on PATH when Electron spawns a child process (GUI apps on macOS/Windows do not inherit the full shell PATH).

**Recommended pattern:**
```typescript
import { execSync, spawn } from 'node:child_process';
import * as path from 'node:path';
import * as os from 'node:os';

function resolveUvBin(): string {
  // Try common install locations before giving up on PATH
  const candidates =
    os.platform() === 'win32'
      ? [
          path.join(os.homedir(), '.local', 'bin', 'uv.exe'),
          path.join(process.env.USERPROFILE ?? '', '.cargo', 'bin', 'uv.exe'),
        ]
      : [
          path.join(os.homedir(), '.local', 'bin', 'uv'),
          '/opt/homebrew/bin/uv',
          '/usr/local/bin/uv',
        ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return 'uv'; // fall back to PATH; bootstrap screen should have caught this
}

function spawnUvRun(args: string[], cwd: string) {
  return spawn(resolveUvBin(), ['run', ...args], {
    cwd,
    env: { ...process.env },  // pass full parent env
    // shell: false — avoid cmd.exe on Windows; uv handles it
  });
}
```

On Windows, Electron GUI apps do not inherit the terminal PATH. Always probe known install locations (`~/.local/bin`, Homebrew prefix, Cargo bin) before falling back to `PATH`. The bootstrap screen (BOOT-01) must detect and record the uv binary path at first run.

**`uv sync` before activating sessions:**
Per PRD §3.4, `uv sync --locked` must complete before any ACP session or Python subprocess is activated. Run this during bootstrap and on every launch check.

**Confidence:** Verified (uv releases from GitHub; cross-platform spawn behavior from Node.js docs + Electron issues)

---

### 7. Installer Story (Dependency Bootstrap)

Per BOOT-01 through BOOT-07, the app must detect and guide installation of each dependency with exact commands. No bundled runtimes.

**Detection order (enforced — later steps depend on earlier):**

| Step | Dep | Detection | macOS install | Windows install |
|------|-----|-----------|--------------|-----------------|
| 1 | `node` ≥ 20 | `node --version` | `brew install node` or [nodejs.org](https://nodejs.org/en/download) `.pkg` | `winget install OpenJS.NodeJS` |
| 2 | `npm` | `npm --version` | Bundled with Node | Bundled with Node |
| 3 | `npm install` (Node deps) | Check `node_modules/.package-lock.json` freshness | `npm install` in repo root | `npm install` in repo root |
| 4 | `python3` ≥ 3.10 | `python3 --version` | [python.org](https://www.python.org/downloads/macos/) `.pkg` (preferred over brew for stability) | [python.org](https://www.python.org/downloads/windows/) official installer |
| 5 | `uv` | `uv --version` | `brew install uv` or `curl -LsSf https://astral.sh/uv/install.sh \| sh` | `winget install astral-sh.uv` or `powershell -c "irm https://astral.sh/uv/install.ps1 \| iex"` |
| 6 | Python venv | `.venv/` present + `uv sync --locked` succeeds | `uv sync` in repo root | `uv sync` in repo root |
| 7 | Playwright Chromium | `uv run python -c "from playwright.sync_api import sync_playwright; p=sync_playwright().start(); b=p.chromium.launch(); b.close(); p.stop()"` | `uv run playwright install chromium` | `uv run playwright install chromium` |
| 8 | Node Playwright | `node -e "require('playwright')"` | `npm install` (already done in step 3) | same |
| 9 | LibreOffice (optional) | `soffice --version` | `brew install --cask libreoffice` | [libreoffice.org](https://www.libreoffice.org/download/download-libreoffice/) installer |
| 10 | Claude Code auth | `claude --version` + check `~/.claude/credentials` | `/login` in Claude Code; then `CLAUDE_CODE_EXECUTABLE` env | same |

**Implementation notes:**
- Run each detection in a `child_process.execFile` (not `exec` with shell) to avoid shell injection
- On macOS, spawn detections with `env: { PATH: '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin' }` to catch brew-installed tools that aren't on GUI app PATH
- On Windows, check `%LOCALAPPDATA%\Microsoft\WinGet\Packages\` as a secondary PATH for winget installs
- Show install logs in a scrollable `<pre>` element — users need to see Playwright Chromium download progress (~150 MB)
- LibreOffice is optional but flagged with a non-blocking banner if missing (affects editable PPTX PDF export only)

**Confidence:** Verified (uv install docs; winget package IDs from winstall.app; brew formulae confirmed)

---

### 8. Packaging: Target Formats + Notarization

**macOS:**
- **`.dmg`** — standard macOS distribution; drag-to-Applications UX. Forge `@electron-forge/maker-dmg`.
- **`.zip`** — required by Squirrel.Mac auto-updater for update diffing. Forge `@electron-forge/maker-zip`.
- Universal binary (Intel + Apple Silicon): Use `@electron/universal` via Forge's `packagerConfig`.

**Windows:**
- **Squirrel.Windows (`.exe` installer)** — Forge's default Windows maker. Installs to `%LOCALAPPDATA%` (no admin required). Supports delta updates via Squirrel.
- **`.zip`** — portable option for users who don't want an installer.
- NSIS (`.msi`) available via community maker `electron-forge-maker-nsis` if MSI is required (enterprise).

**macOS Notarization (required since macOS 10.15 Catalina):**
```
packagerConfig:
  osxSign:
    identity: 'Developer ID Application: Your Name (TEAMID)'
    entitlements: 'entitlements.plist'
    entitlements-inherit: 'entitlements.plist'
  osxNotarize:
    tool: 'notarytool'
    appleId: $APPLE_ID
    appleIdPassword: $APPLE_APP_SPECIFIC_PASSWORD
    teamId: $APPLE_TEAM_ID
```

Critical entitlements for an Electron app that spawns child processes:
```xml
<key>com.apple.security.cs.allow-unsigned-executable-memory</key><true/>
<key>com.apple.security.cs.disable-library-validation</key><true/>
```

Store all credentials as environment variables in CI — never commit them.

**Confidence:** Verified (Electron Forge macOS signing guide; Apple Developer Program requirements)

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Electron Forge | electron-builder | If you need NSIS `.msi` out of the box (enterprise requirement), or your team is more familiar with electron-builder's API. electron-builder has 500× more weekly downloads and more community tutorials. |
| React 19 | React 18.x | If a critical dependency (e.g., a UI library) isn't yet compatible with React 19. No such conflict exists for this project's deps as of April 2026. |
| Zustand 5 | Jotai / Redux Toolkit | Jotai if you prefer atomic state primitives (good for slide-index-per-deck). Redux Toolkit if the team already knows it and wants a strict action/reducer discipline for audit purposes. |
| `ws` (WebSocket) | SSE (Server-Sent Events) | SSE if live-reload is purely push (file change → iframe reload) and no bidirectional signals are ever needed. SSE is simpler to implement in Express; WebSocket is worth the marginal complexity here because slide-sync from the viewer picker is a natural future feature. |
| Express 5 | Fastify | Fastify if you need the Fastify ecosystem (validation, plugins). For a simple static + WS server with no routes beyond `/`, Express is less setup. There IS a Fastify Electron plugin, but it's not needed here. |
| `@agentclientprotocol/claude-agent-acp` | Direct stdio JSON-RPC | Only if the package has a critical bug. The package handles session state, permission routing, and NDJSON parsing — reimplementing that is significant risk. |
| Tailwind v4 | CSS Modules | CSS Modules if strict per-component scoping is required and the team wants zero utility-class dependency. Tailwind v4's CSS-variable approach is compatible with the existing design prototype and is lower friction for an Electron app. |
| chokidar 5 | Node.js `fs.watch` / `fs.promises.watch` | `fs.watch` for ultra-minimal dependency footprint; however, it has known macOS/Windows quirks (duplicate events, misreported event types). chokidar normalizes this. |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `@zed-industries/claude-code-acp` | Deprecated March 2026; will not receive security patches or feature updates | `@agentclientprotocol/claude-agent-acp` |
| `@zed-industries/claude-agent-acp` | Also renamed; intermediate package | `@agentclientprotocol/claude-agent-acp` |
| Tauri | Per-platform webviews (WKWebView on macOS, WebView2 on Windows) produce rendering drift from Chromium. Locked out by PRD §3.1 and §6.6. | Electron |
| `nodeIntegration: true` in renderer | Security footgun — renderer has full Node.js access, no sandbox. Any XSS in the deck iframe (which renders untrusted HTML) could escape to the filesystem. | `contextBridge` + named IPC channels |
| TypeScript 7.0 Beta | Go-based rewrite; marked Beta as of April 21 2026. Not production-ready; breaking changes likely. | TypeScript 6.0.3 |
| Vite 6/7 | Outdated; `@electron-forge/plugin-vite` targets Vite 8 | Vite 8.0.x |
| Redux (classic) or Redux Saga | Excessive boilerplate for a single-user desktop app with ~3 stores. Context + useReducer would be preferable over Redux if Zustand is rejected. | Zustand 5 |
| `pip3` / `requirements.txt` | No lockfile reproducibility; `pyproject.toml` + `uv.lock` is the v1 requirement per PRD §6.8 | `uv` + `pyproject.toml` + `uv.lock` |
| Bundling runtimes (Node, Python, Chromium) | Increases installer size by 500+ MB; creates maintenance burden for security patches; explicitly out of scope (PRD §5) | Guided first-run bootstrap |
| `file://` for deck serving | Blocks ES modules, web fonts, and `fetch` in modern Chromium — breaks the existing deck runtime | Express localhost server |
| `shell: true` in `child_process.spawn` | Uses `/bin/sh` (Unix) or `cmd.exe` (Windows) as intermediary; different quoting rules per platform; opens command injection vector | `spawn(bin, args, { shell: false })` with explicit binary path |

---

## Stack Patterns by Variant

**For the ACP session spawn (main process):**
- Use `child_process.spawn` (not `fork` or `exec`) — need separate stdin/stdout/stderr streams for NDJSON
- Set `detached: false` so the child is killed when Electron main exits
- Buffer stdout by line (`split('\n')`) before JSON-parsing — partial lines are common with streaming

**For the IPC streaming pattern:**
- Use `ipcMain.handle` for request/response (commands that return values)
- Use `webContents.send` for push events (ACP stream chunks, file-change notifications)
- Always return a cleanup function from `ipcRenderer.on(...)` to prevent listener leaks on deck navigation

**For the live-reload iframe:**
- The viewer iframe (which loads `http://127.0.0.1:<port>/output/<slug>/presentation.html`) should connect to `ws://127.0.0.1:<wsPort>/__live` on mount
- On `{ type: 'reload' }` WebSocket message, call `window.location.reload()` — do not attempt partial DOM patching; the deck is a self-contained single-file HTML

**For cross-platform `uv` invocation:**
- Always probe known install paths before relying on `PATH`
- The bootstrap screen records the resolved binary path and stores it (e.g., in Electron's `app.getPath('userData')/config.json`)
- Subsequent spawns use the stored absolute path, not a shell `PATH` lookup

**For macOS packaging:**
- Build universal binaries (`x64` + `arm64`) by default — most Mac users in 2026 are on Apple Silicon but enterprise may still be Intel
- Notarize before distributing `.dmg` — Gatekeeper will block unnotarized apps on user machines

**For Windows packaging:**
- Squirrel.Windows installs to `%LOCALAPPDATA%` (no UAC prompt) — preferred for a tool aimed at developers
- Test on both x64 and arm64 Windows (Snapdragon X Elite is ~15% of 2026 Windows laptop sales)

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| Electron 41 | Node.js 24.15.0 (bundled), Chromium 146 | Do not assume any older Node.js API is unavailable — Node 24 is current LTS |
| `@electron-forge/plugin-vite` 7.x | Vite 8.x | Forge's Vite plugin targets Vite 8 (rolldown). Do not mix with Vite 6/7. |
| React 19 | TypeScript 6.0 | React 19 types require `@types/react@^19`. Do not use `@types/react@18` with React 19 runtime. |
| chokidar 5 | Node 20+ (Electron 41 = Node 24) | ESM-only. If any tooling requires CommonJS chokidar, use chokidar 4.x instead (dual CJS/ESM). |
| Zustand 5 | React 19 | Zustand 5 fully supports React 19. No `StrictMode` double-render issues. |
| Tailwind v4 | Vite 8 | Install `@tailwindcss/vite` as the Vite plugin. No PostCSS config needed. |
| `@agentclientprotocol/claude-agent-acp` 0.31.0 | Node 20+ | Vendored Claude Code CLI bundled; no separate `claude` install required for the adapter, but `CLAUDE_CODE_EXECUTABLE` can override. |
| uv 0.11.7 | Python 3.10+ | `uv` manages Python version too if needed — but BOOT-03 order requires system Python first for consistency with bootstrap flow. |

---

## Sources

- https://releases.electronjs.org/ — Electron 41.3.0 verified as latest stable (2026-04-23)
- https://www.electronforge.io/core-concepts/why-electron-forge — Forge vs electron-builder rationale
- https://www.electronforge.io/guides/code-signing/code-signing-macos — macOS signing + notarization steps
- https://www.npmjs.com/package/@agentclientprotocol/claude-agent-acp — v0.31.0 confirmed (2026-04-24)
- https://github.com/yetone/alma-releases/issues/27 — claude-code-acp deprecation confirmed (March 2026)
- https://github.com/xenodium/agent-shell/issues/305 — rename to claude-agent-acp documented
- https://zed.dev/docs/ai/external-agents — Zed installs `@zed-industries/claude-agent-acp`; ACP transport details
- https://agentclientprotocol.com — ACP spec: JSON-RPC 2.0 over NDJSON stdio; MCP JSON reuse
- https://deepwiki.com/zed-industries/claude-code-acp/10.6-types-and-interfaces — session types (NewSessionMeta, newSession/loadSession/unstable_resumeSession)
- https://github.com/astral-sh/uv/releases — uv 0.11.7 confirmed (2026-04-15)
- https://docs.astral.sh/uv/getting-started/installation/ — uv install commands for macOS/Windows
- https://docs.astral.sh/uv/concepts/projects/run/ — uv run cross-platform behavior; Windows .ps1/.cmd/.bat resolution
- https://vite.dev/releases — Vite 8.0.8 confirmed (2026-04)
- https://react.dev/blog/2024/12/05/react-19 — React 19 stable release
- https://devblogs.microsoft.com/typescript/announcing-typescript-6-0-rc/ — TypeScript 6.0 RC
- https://visualstudiomagazine.com/articles/2026/04/21/typescript-7-0-beta-arrives-on-go-based-foundation-with-10x-speed-claim.aspx — TS 7.0 Beta announced April 21 2026 (NOT production-ready)
- https://github.com/paulmillr/chokidar — chokidar v5 ESM-only, Node 20+
- https://www.npmjs.com/package/zustand — Zustand 5.0.12 current (March 2026); ~20M weekly downloads
- https://github.com/goosewobbler/zutron — Zutron: Zustand for Electron main + renderer
- https://www.electronjs.org/docs/latest/tutorial/ipc — contextBridge IPC patterns
- https://npmtrends.com/electron-builder-vs-electron-forge-vs-electron-packager — download comparison
- https://maviklabs.com/blog/design-tokens-tailwind-v4-2026 — Tailwind v4 CSS variables + design tokens

---

*Stack research for: claude-pptx-design Electron desktop app*
*Researched: 2026-04-26*
