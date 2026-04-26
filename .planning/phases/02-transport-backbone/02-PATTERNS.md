# Phase 2: Transport Backbone - Pattern Map

**Mapped:** 2026-04-26
**Files analyzed:** 14 (9 new in `src/main/`, 1 new directory `src/renderer/store/`, 4 modified)
**Analogs found:** 13 / 14 (one no-analog: `acp-bridge.ts` — first NDJSON streaming bridge in repo)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/main/acp-manager.ts` | service / lifecycle owner | event-driven (spawn + JSON-RPC stream) | `src/main/paths.ts` (spawn pattern), `src/main/child-processes.ts` (registration) | role-match (no existing long-lived spawn site) |
| `src/main/acp-bridge.ts` | utility | streaming (NDJSON line-splitter + bounded queue) | none (first streaming bridge in repo) | no-analog → use RESEARCH.md §"NDJSON Framing Pattern" |
| `src/main/http-server.ts` | service | request-response + WS upgrade | `src/main/paths.ts` (module shape), RESEARCH.md §"Express+ws Shared Port Pattern" | role-match |
| `src/main/file-watcher.ts` | service | event-driven (debounced) | `src/main/child-processes.ts` (registry pattern), RESEARCH.md §"chokidar 5 Watch Recipe" | role-match |
| `src/main/session-store.ts` | store / map | CRUD on in-memory Map | `src/main/child-processes.ts` (Set-based registry) | exact (same shape: keyed collection + register/unregister) |
| `src/main/activity-state.ts` | model | state machine | `src/main/config.ts` (typed schema + guards) | role-match |
| `src/main/log-sink.ts` | utility | append-only file I/O | `src/main/config.ts` (fs.promises + `app.getPath`) | role-match |
| `src/main/single-instance.ts` | utility / boot guard | event-driven (one-shot) | `src/main/child-processes.ts` (clean small module exporting two fns) | role-match |
| `src/main/ipc.ts` | controller (registry) | request-response | `src/preload/index.ts` (typed surface declaration), `src/main/index.ts` (wiring site) | role-match |
| `src/main/index.ts` (modify) | entry / wiring | n/a | `src/main/index.ts` itself (extend Phase 1) | exact |
| `src/preload/index.ts` (modify) | bridge | request-response + push events | `src/preload/index.ts` itself (extend D-10 placeholder) | exact |
| `src/renderer/App.tsx` (modify) | component | event-driven (subscribe to push events + invoke) | `src/renderer/App.tsx` itself + RESEARCH.md §"Stub renderer wiring" | exact |
| `src/renderer/store/*.ts` | store (Zustand) | CRUD on slice | none in repo (first store) | no-analog → use RESEARCH.md §"Stub renderer wiring (D-45 / D-44)" |
| `package.json` (modify) | manifest | n/a | `package.json` itself | exact |
| `vite.main.config.ts` (modify) | config | n/a | `vite.main.config.ts` itself | exact |

## Pattern Assignments

### `src/main/acp-manager.ts` (service, event-driven spawn + JSON-RPC stream)

**Analogs:** `src/main/paths.ts` (spawn), `src/main/child-processes.ts` (registry)

**Module-header comment style** (Phase 1 convention from `src/main/paths.ts:1-13`):
```typescript
// src/main/acp-manager.ts
//
// Per-deck ACP child lifecycle owner (D-27..D-36).
//
// Spawns @agentclientprotocol/claude-agent-acp from
// <repoRoot>/node_modules/.bin/claude-agent-acp, registers the child with
// the Pitfall-1 registry, drives the per-session ActivityState machine,
// and applies the D-32 crash-retry policy.
//
// Pure Node + Electron app; no React/DOM.
```

**Spawn pattern** (copy from `src/main/paths.ts:113-145` — `probeVersion`):
```typescript
import { spawn } from 'node:child_process';
// ...
const child = spawn(absoluteBinPath, [], {
  stdio: ['pipe', 'pipe', 'pipe'],   // override the `'ignore'` from probeVersion
  env: childEnv,                      // built per D-33 (see below)
  cwd: repoRoot,                      // D-33: absolute repo root
  windowsHide: true,                  // copied from paths.ts:117
  // NB: do NOT pass shell:true (D-33)
});
```

**Registry hookup** (copy idiom from any future spawn site — registry already exists at `src/main/child-processes.ts:24-31`):
```typescript
import { registerChildProcess } from './child-processes.js';
// ...
registerChildProcess(child);   // before any await — Pitfall #1 mandate
```

**Settle-or-timeout pattern** (copy from `src/main/paths.ts:113-145`, applied to D-31's 10 s spawn watchdog):
```typescript
let settled = false;
const timer = setTimeout(() => {
  if (settled) return;
  settled = true;
  emitTypedError({ code: 'timeout', stderrTail, exitCode: null });
}, 10_000);

child.stdout.once('data', () => {
  if (settled) return;
  settled = true;
  clearTimeout(timer);
});

child.once('exit', (code) => {
  if (settled) return;
  settled = true;
  clearTimeout(timer);
  // classify by stderr tail per D-31
});
```

**Error-handling style** (Phase 1 convention from `src/main/paths.ts:130-143`): never throw across the IPC boundary; classify into typed `code` strings, pass through `log-sink`, and emit `acp:error`/`acp:crash` IPC events. Try/catch wraps every external surface (`/* ignore */` is the project's accepted swallow comment, e.g. `paths.ts:65-67`).

**Crash retry pattern**: implement D-32 in this file using the same `Set`-based bookkeeping idiom as `child-processes.ts:16` (`const recentCrashTimes: Map<string, number[]> = new Map()`).

---

### `src/main/acp-bridge.ts` (utility, streaming)

**No direct analog — first streaming bridge in repo.** Use RESEARCH.md §"NDJSON Framing Pattern" (lines 331–419) as the reference.

**Imports pattern** (Phase 1 ESM-with-`.js`-extension convention from `src/main/paths.ts:14-18`):
```typescript
import readline from 'node:readline';
import type { ChildProcess } from 'node:child_process';
```
**NB:** Phase 1 uses `.js` extensions on relative imports (`./config.js`, `./paths.js`) because the bundle output is CJS via Forge plugin-vite. Continue this for any cross-module import.

**Core pattern (line splitter + bounded queue, D-29/D-30):** see RESEARCH.md §"NDJSON Framing Pattern" for the full snippet. Drop-oldest-non-essential at capacity 256; tag-class essentials as `tool-result | stream-end`. Never pause `child.stdout` (Pitfall #3).

**Error-handling style** (line-parse failure must NOT throw, per D-29): wrap the `JSON.parse` in `try/catch`, log via the log sink at WARN, continue. Match the `/* ignore */` swallow style from `paths.ts:65-67` only when intent is documented.

---

### `src/main/http-server.ts` (service, request-response + WS upgrade)

**Analog:** `src/main/paths.ts` for module shape. Behavior reference: RESEARCH.md §"Express+ws Shared Port Pattern" (lines 466–576).

**Imports** (mirror Phase 1 ESM style):
```typescript
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer } from 'ws';
import { app as electronApp } from 'electron';
```

**Bind pattern (D-37):** `server.listen(0, '127.0.0.1', () => { const { port } = server.address() as AddressInfo; ... })`. See RESEARCH.md §"Express+ws Shared Port Pattern" for full snippet (CSP header, dotfiles deny, traversal guard).

**Path-traversal guard (D-38, Pitfall #9):**
```typescript
app.use((req, res, next) => {
  const resolved = path.resolve(outputRoot, '.' + req.path);
  if (!resolved.startsWith(outputRoot + path.sep)) {
    return res.status(403).end();
  }
  next();
});
```

**WS upgrade routing (D-40):** filter on `pathname === '/__live'` in the `'upgrade'` handler; otherwise `socket.destroy()`. RESEARCH.md §"Express+ws Shared Port Pattern" has the exact handler.

**CSP header (D-39, Pitfall #10):** set the literal string from D-39 in CONTEXT.md as a response middleware; override `Content-Type` only for `.js` and `.wasm`.

---

### `src/main/file-watcher.ts` (service, event-driven debounced)

**Analog:** `src/main/child-processes.ts` for the keyed-collection lifecycle pattern. Behavior reference: RESEARCH.md §"chokidar 5 Watch Recipe" (lines 577–641).

**Lifecycle map pattern** (copy shape from `child-processes.ts:14-39` but key by slug):
```typescript
const watchers: Map<string, FSWatcher> = new Map();

export function startWatcher(slug: string): void {
  if (watchers.has(slug)) return;
  const w = chokidar.watch(path.join(outputRoot, slug), {
    ignored: [/screenshots\//, /\.transcript\.json(\.tmp)?$/, /\.bak$/],
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 50 },
  });
  // ... debounce 800 ms trailing-edge per D-42
  watchers.set(slug, w);
}

export async function stopWatcher(slug: string): Promise<void> {
  const w = watchers.get(slug);
  if (!w) return;
  watchers.delete(slug);
  await w.close();
}
```

**Debounce pattern (D-42, 800 ms trailing edge):** plain `setTimeout(...).unref()` reset on every event. No external lib.

**Vite externalization for chokidar 5 ESM-only (Pitfall #6):** `vite.main.config.ts` must list `chokidar` (and `ws`, `express`, `@agentclientprotocol/claude-agent-acp`) in `rollupOptions.external`. See modify excerpt below.

---

### `src/main/session-store.ts` (store, Map by slug)

**Analog:** `src/main/child-processes.ts` (lines 14–39) — exact pattern to copy.

**Imports + structure (copy from `child-processes.ts:10-31`):**
```typescript
// Live registry of every active deck session keyed by slug.
const sessions: Map<string, SessionEntry> = new Map();

export function registerSession(slug: string, entry: SessionEntry): void {
  sessions.set(slug, entry);
}

export function getSession(slug: string): SessionEntry | undefined {
  return sessions.get(slug);
}

export function releaseSession(slug: string): void {
  sessions.delete(slug);
}

export function listSessions(): ReadonlyArray<readonly [string, SessionEntry]> {
  return Array.from(sessions.entries());
}
```

`MAX_LIVE_SESSIONS = 1` (D-34) lives here as a top-of-file constant matching the `SIGKILL_GRACE_MS = 4000` style in `child-processes.ts:13`.

---

### `src/main/activity-state.ts` (model, state machine)

**Analog:** `src/main/config.ts` for typed schema + guards (`isValidConfig`, `isValidPaths`).

**Type-discriminated union pattern** (mirrors `config.ts:18-36`):
```typescript
export type ActivityStateName =
  | 'SPAWNING'
  | 'IDLE'
  | 'STREAMING'
  | 'TOOL_PENDING'
  | 'TTL_PENDING'
  | 'SHUTTING_DOWN'
  | 'KILLED';

export interface ActivityState {
  state: ActivityStateName;
  pendingToolCalls: Set<string>;
  lastChunkAt: number; // epoch ms
  wantsShutdown: boolean;
}
```

**Validity guards style** (copy idiom from `config.ts:44-62`): explicit `isValidTransition(from, to)` returning `boolean`; out-of-order transitions log WARN to log sink rather than throw.

**`isIdle()` semantics (D-35):** `state === 'IDLE' && pendingToolCalls.size === 0 && Date.now() - lastChunkAt > 250`.

---

### `src/main/log-sink.ts` (utility, append-only file I/O)

**Analog:** `src/main/config.ts:71-91` (load/save with try/catch and `fs.mkdir({ recursive: true })`).

**Imports + path resolution pattern (copy from `config.ts:11-13`):**
```typescript
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

const LOG_FILE = path.join(app.getPath('logs'), 'main.log');
```
**NB:** `app.getPath('logs')` resolves correctly on macOS, Windows, and Linux per D-48 — no platform branching needed.

**Append + rotate pattern** (mkdir-recursive idiom from `config.ts:88`):
```typescript
async function ensureDir(): Promise<void> {
  await fs.mkdir(path.dirname(LOG_FILE), { recursive: true });
}

export async function logLine(level: 'INFO' | 'WARN' | 'ERROR', tag: string, msg: string): Promise<void> {
  try {
    await ensureDir();
    const line = `${new Date().toISOString()} ${level} ${tag} ${msg}\n`;
    await fs.appendFile(LOG_FILE, line, 'utf8');
    // 5 MB rotation: stat → rename to main.log.1 → continue (D-48)
  } catch {
    /* ignore — logging must never crash the host */
  }
}
```

**Error-swallow style:** `/* ignore */` matches `paths.ts:65-67` and `config.ts:76-79`. The log sink itself must never throw — it's the bottom of the dependency stack.

---

### `src/main/single-instance.ts` (utility, one-shot boot guard)

**Analog:** `src/main/child-processes.ts` (small two-function module shape).

**Module shape (mirror `child-processes.ts:1-9` header style):**
```typescript
// src/main/single-instance.ts
//
// Single-instance lock + second-instance focus handler (D-49, Pitfall #9).
//
// Called from the very top of app.whenReady() in src/main/index.ts BEFORE
// resolveAndPersistPaths so we never half-boot a duplicate.

import { app, BrowserWindow } from 'electron';

export function acquireSingleInstanceLock(): boolean {
  const got = app.requestSingleInstanceLock();
  if (!got) {
    app.quit();
    return false;
  }
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  return true;
}
```

---

### `src/main/ipc.ts` (controller, request-response + push)

**Analog:** `src/preload/index.ts` (typed surface) + `src/main/index.ts` (wiring site for `app.on(...)`).

**Imports + typed channel map:**
```typescript
import { ipcMain, type WebContents } from 'electron';

// D-26: single source-of-truth channel registry. Preload (src/preload/index.ts)
// imports the same names so the contract stays symmetrical.
export const CHANNELS = {
  acpSend: 'acp:send',
  sessionAcquire: 'session:acquire',
  sessionRelease: 'session:release',
  sessionKillDebug: 'session:kill-debug',
  serverGetPort: 'server:get-port',
  // push:
  acpChunk: 'acp:chunk',
  acpError: 'acp:error',
  acpCrash: 'acp:crash',
  viewerReload: 'viewer:reload',
  serverReady: 'server:ready',
} as const;
```

**Handle registration pattern** — there is no existing `ipcMain.handle` site in the repo; the planner constructs from `RESEARCH.md` Pattern A (`§4 STACK.md`). Each handler returns `{ ok: boolean, ... }` (matches the D-47 contract).

**Wiring site (modify `src/main/index.ts`):** all `ipcMain.handle` registration happens in `registerIpc()` exported from this file, called from `app.whenReady()` after server start, before `createMainWindow()` (CONTEXT.md "Integration points").

---

### `src/main/index.ts` (modify — wiring extension)

**Analog:** itself. Insert new init steps in this exact order per CONTEXT.md "Existing Code Insights":

```typescript
app.whenReady().then(async () => {
  // 1. Single-instance lock first (D-49) — added ABOVE resolveAndPersistPaths.
  if (!acquireSingleInstanceLock()) return;

  // 2. Log sink init (D-48).
  await initLogSink();

  // 3. Phase 1's resolver (UNCHANGED from existing index.ts:51-60).
  try {
    await resolveAndPersistPaths(app.getPath('userData'));
  } catch (err) {
    console.warn('[bootstrap] resolveAndPersistPaths failed:', err);
  }

  // 4. HTTP+WS server (D-37).
  const { port } = await startHttpServer();

  // 5. Session manager init (D-34/D-35) — does NOT spawn anything yet;
  //    just wires the slug map so IPC handlers can look it up.
  initSessionStore();

  // 6. IPC channel registration (D-26).
  registerIpc({ port });

  // 7. createMainWindow() — UNCHANGED from existing index.ts:62.
  createMainWindow();

  app.on('activate', () => { /* unchanged */ });
});
```

**Preserve unchanged:** the `before-quit` hook at `src/main/index.ts:80-82` — `terminateRegisteredChildren()` is still the single source of truth for child cleanup.

---

### `src/preload/index.ts` (modify — replace placeholder)

**Analog:** itself (lines 1-16). Phase 1 explicitly carved out the `electronAPI` shape as a Phase-2 mounting point.

**Imports** (extend existing line 1):
```typescript
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
```

**Pattern A (request/response, copy from RESEARCH.md / STACK.md §4):**
```typescript
const electronAPI = Object.freeze({
  acpSend: (slug: string, msg: string) =>
    ipcRenderer.invoke('acp:send', slug, msg) as Promise<{ ok: boolean }>,
  sessionAcquire: (slug: string) =>
    ipcRenderer.invoke('session:acquire', slug) as Promise<{ ok: boolean }>,
  // ... rest of the request/response handles from D-47
});
```

**Pattern B (push with unsubscribe, MANDATORY per STACK.md §4 / D-47):**
```typescript
function on<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_e: IpcRendererEvent, payload: T) => listener(payload);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.off(channel, wrapped);
}

const electronAPI = Object.freeze({
  // ... invoke methods above ...
  onAcpChunk: (cb: (p: AcpChunkPayload) => void) => on('acp:chunk', cb),
  onAcpError: (cb: (p: AcpErrorPayload) => void) => on('acp:error', cb),
  onAcpCrash: (cb: (p: AcpCrashPayload) => void) => on('acp:crash', cb),
  onViewerReload: (cb: (p: ViewerReloadPayload) => void) => on('viewer:reload', cb),
  onServerReady: (cb: (p: { port: number }) => void) => on('server:ready', cb),
});
```

**Type-on-window declaration** (preserve the `declare global` block from existing line 9-13 — replace the type body only):
```typescript
declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export type ElectronAPI = typeof electronAPI;
```

**Critical preserved:** never expose `ipcRenderer` itself (D-47 mandate, also the rule in `01-PATTERNS.md` §"Electron Security Defaults").

---

### `src/renderer/App.tsx` (modify — replace branded surface)

**Analog:** itself + RESEARCH.md §"Stub renderer wiring" (lines 642–665).

**Preserve from existing line 1-2:**
```typescript
import type { ReactElement } from 'react';
```

**PHASE-2-STUB markers** (D-45 mandate — the Phase 3 planner greps for these):
```typescript
// PHASE-2-STUB: remove in Phase 3 (SHELL-02)
function AcpTestSection(): ReactElement { /* ... */ }

// PHASE-2-STUB: remove in Phase 3 (SHELL-02)
function ViewerTestSection(): ReactElement { /* ... */ }

// PHASE-2-STUB: remove in Phase 3 (SHELL-02)
function SessionTestSection(): ReactElement { /* ... */ }
```

**Subscribe-and-cleanup pattern** for Pattern B push events:
```typescript
useEffect(() => {
  const off = window.electronAPI.onAcpChunk((p) => { /* update store */ });
  return off;  // unsubscribe on unmount — STACK.md §4 Pattern B
}, []);
```

**Tailwind style** (preserve Phase 1 D-08 token convention from existing `App.tsx:7-9` and `theme.css:13-19`): use Tailwind utilities + `var(--color-accent)`. No custom CSS files.

**Force-kill button visibility** (D-47): gate via `process.env.NODE_ENV !== 'production'` — but in renderer this means the build-time-injected env. Use Vite's `import.meta.env.DEV` instead (renderer convention).

---

### `src/renderer/store/*.ts` (Zustand slices, no analog)

**No analog in repo.** Reference: RESEARCH.md §"Stub renderer wiring (D-45 / D-44)".

**File breakdown** (planner finalizes, but D-44 + D-45 require at minimum):
- `src/renderer/store/viewer-store.ts` — `viewer.<slug>.currentSlideIndex` slice
- `src/renderer/store/acp-store.ts` — `acp.<slug>.streamLog` slice (bounded list of streamed chunks for the test panel)

**Pattern shape** (Zustand 5 — STACK.md pinned version):
```typescript
import { create } from 'zustand';

interface ViewerState {
  slideIndexBySlug: Record<string, number>;
  setSlideIndex: (slug: string, index: number) => void;
}

export const useViewerStore = create<ViewerState>((set) => ({
  slideIndexBySlug: {},
  setSlideIndex: (slug, index) =>
    set((s) => ({ slideIndexBySlug: { ...s.slideIndexBySlug, [slug]: index } })),
}));
```

---

### `package.json` (modify — add Phase 2 deps)

**Analog:** itself (lines 21-45). Preserve:
- `"type": "module"` (line 5) — load-bearing per Phase 1 D-03 / `01-PATTERNS.md` §"Root ESM Boundary"
- `packageManager: "pnpm@9.15.0"` (line 7)
- `main: ".vite/build/main.cjs"` (line 8)
- All existing `scripts` entries unchanged

**Add to `dependencies`:**
```json
"@agentclientprotocol/claude-agent-acp": "0.31.0",
"chokidar": "^5.0.0",
"express": "^5.0.0",
"ws": "^8.0.0",
"zustand": "^5.0.12",
"zutron": "latest"
```

**Add to `devDependencies`:**
```json
"@types/express": "^5.0.0",
"@types/ws": "^8.0.0"
```

---

### `vite.main.config.ts` (modify — externalize Phase 2 native/ESM deps)

**Analog:** itself (lines 1-16). Preserve `lib.entry`, `formats: ['cjs']`, `fileName: () => 'main.cjs'` exactly (Phase 1 D — load-bearing for the `package.json` `main` pointer).

**Modify `rollupOptions.external` from line 12-14:**
```typescript
rollupOptions: {
  external: [
    'electron',
    // Phase 2: chokidar 5 is ESM-only; ws/express/acp pull native + dynamic
    // requires that Vite's CJS output cannot statically bundle (Pitfall #6).
    'chokidar',
    'ws',
    'express',
    '@agentclientprotocol/claude-agent-acp',
    // Node built-ins — already implicit, but listing avoids surprises.
    /^node:/,
  ],
},
```

**Why externalize, not bundle:** documented in RESEARCH.md §"Vite Main-Bundle Config" (lines 420–465). Externals resolve at runtime via Node's require() against the unpacked `node_modules/`. Forge's `asar: true` (`forge.config.ts:23`) supports this so long as the deps end up in `app.asar.unpacked/` — verify in plan.

---

## Shared Patterns

### Module Header Comment (Phase 1 convention)
**Source:** `src/main/paths.ts:1-13`, `src/main/child-processes.ts:1-9`, `src/main/config.ts:1-10`
**Apply to:** All new `src/main/*.ts` files
**Rule:** First lines are `// src/main/<file>.ts` then a blank `//` then a 1–4 line description that NAMES the requirement IDs / decision IDs implemented (e.g. "Pitfall 1, foundational", "D-29..D-30").

### ESM-with-`.js`-Extension Imports
**Source:** `src/main/index.ts:6-7`, `src/main/paths.ts:18`
**Apply to:** All cross-module `import` statements within `src/main/`
```typescript
import { terminateRegisteredChildren } from './child-processes.js';
import { resolveAndPersistPaths } from './paths.js';
```
The `.js` extension is required because Forge plugin-vite emits CJS but `tsconfig.base.json` uses `moduleResolution: "bundler"`. Phase 1 standardized on `.js` everywhere.

### Error Handling: Never Throw Across Boundaries
**Source:** `src/main/paths.ts:113-145` (probeVersion), `src/main/config.ts:71-79` (loadConfig), `src/main/child-processes.ts:65-68`
**Apply to:** Every IPC handler, every spawn, every fs operation, every WS handler
**Rule:** Catch and convert. Log via `log-sink`. For known-benign swallows use `/* ignore */`. Never let an exception cross into the renderer or the Electron main loop unhandled.
```typescript
try {
  // ... external surface ...
} catch (err) {
  await logLine('ERROR', '[acp:slug]', String(err));
  /* ignore — fall through to clean state */
}
```

### Settle-or-Timeout Idiom
**Source:** `src/main/paths.ts:113-145`
**Apply to:** `acp-manager.ts` 10 s spawn watchdog (D-31), any awaited child-stdout-data race
```typescript
let settled = false;
const timer = setTimeout(() => {
  if (settled) return;
  settled = true;
  /* timeout branch */
}, MS);
child.once('event', () => { if (settled) return; settled = true; clearTimeout(timer); });
```

### Keyed-Collection Lifecycle
**Source:** `src/main/child-processes.ts:14-39`
**Apply to:** `session-store.ts`, `file-watcher.ts`
**Rule:** module-scoped `Map` or `Set`, exported `register/unregister/list` functions, internal `cleanup` fn registered as the `'exit'`/`'close'` listener. No class needed.

### Electron Security Defaults (preserved from Phase 1)
**Source:** `src/main/index.ts:24-29`, `01-PATTERNS.md` §"Electron Security Defaults"
**Apply to:** `src/main/index.ts` (unchanged), preload (extend without weakening)
**Rule:** Never set `nodeIntegration: true`, never set `contextIsolation: false`, never set `sandbox: false`. Never expose `ipcRenderer` directly through `contextBridge`.

### Tagged Log Sink
**Source:** D-48 in CONTEXT.md
**Apply to:** Every `src/main/*.ts` module
**Rule:** Each module logs with its own tag: `acp-manager.ts` → `[acp:<slug>]`, `http-server.ts` → `[server]`, `file-watcher.ts` → `[watcher:<slug>]`, `ipc.ts` → `[ipc]`, `index.ts` → `[main]`. Never `console.log/warn` after Phase 2 ships (the sole exception is the existing `index.ts:59` `console.warn` retained for path-resolver failure since the sink may not yet be initialized at that point).

### Tailwind v4 + CSS-First Theme (preserved from Phase 1)
**Source:** `src/renderer/theme.css:1-19`, `src/renderer/App.tsx:7`
**Apply to:** `App.tsx` rewrite + any future renderer file
**Rule:** Use `var(--color-accent)` and `--ink/--ink-soft` for colors, Tailwind utilities for layout. No new CSS files.

### Single-Source Channel Registry
**Source:** D-26 / D-29 in CONTEXT.md
**Apply to:** `ipc.ts` exports `CHANNELS`, preload imports the same constant
**Rule:** No string literals for channel names anywhere in main or preload — always `CHANNELS.acpSend` etc. Renderer side may use string literals because preload owns the boundary.

---

## No Analog Found

Files with no close match in the existing codebase (planner uses RESEARCH.md as primary reference):

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/main/acp-bridge.ts` | utility | streaming | First NDJSON line-splitter + bounded queue in repo. Use RESEARCH.md §"NDJSON Framing Pattern" + §"Pattern 2: Bounded outbound queue". |
| `src/renderer/store/*.ts` | Zustand store | CRUD | First Zustand store in repo. Use RESEARCH.md §"Stub renderer wiring (D-45 / D-44)". |

For both, follow Phase 1 conventions for: module header comment style, error handling, ESM-with-`.js` imports, log-sink tagging.

---

## Metadata

**Analog search scope:** `src/main/`, `src/preload/`, `src/renderer/`, `vite.*.config.ts`, `forge.config.ts`, `package.json`, `tsconfig.*.json`
**Files scanned:** 14 source/config files (all Phase 1 outputs) + cross-referenced `01-PATTERNS.md`
**Phase 1 contract pages consulted:** `01-CONTEXT.md` D-02/D-03/D-07/D-10/D-22, `01-PATTERNS.md` §"Shared Patterns"
**Pattern extraction date:** 2026-04-26
