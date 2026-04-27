# Phase 3: First End-to-End Path - Pattern Map

**Mapped:** 2026-04-27
**Files analyzed:** 28 (added/rewritten across renderer, main, preload)
**Analogs found:** 24 / 28 (4 introduce genuinely new patterns — see "No analog yet")

---

## Established Patterns Phase 3 MUST Honor

These are non-negotiable contracts inherited from Phases 1 and 2. Every Phase 3 file is bound by them.

| Constraint | Source | What it means for Phase 3 |
|---|---|---|
| **Flat src layout** with one new subdir per process | Phase 1 D-02 | New code goes under `src/renderer/components/{bootstrap,gallery,workspace,chrome}/`, `src/renderer/store/`, and exactly one new main subdir `src/main/bootstrap/`. No `electron/`, no `pages/`, no router-style folders. |
| **Tailwind v4 CSS-first via `theme.css`** (no `tailwind.config.js`) | Phase 1 D-08 | Aurora gradient + glass tokens land in `src/renderer/theme.css` `:root`/`@theme`. Components use Tailwind utilities + `var(--token)` references. NEVER add a `tailwind.config.js`. |
| **pnpm + biome only** (no npm, eslint, prettier) | Phase 1 D-23/D-24 | Every new file passes `pnpm lint` (biome). Use 2-space indent, line width 100, trailing commas. |
| **IPC Pattern A (request/response) and Pattern B (push w/ unsubscribe)** | Phase 2 D-47 | Channel names declared in `src/main/ipc.ts` `CHANNELS`. Renderer-facing surface in `src/preload/index.ts`. Pattern B subscribers ALWAYS return their own unsubscribe. |
| **`assets/viewer.html` and `assets/deck-stage.js` are off-limits** | Phase 2 D-46 | Viewer iframe mounts `presentation.html` directly. Error UI is a sibling React component, NEVER embedded in `viewer.html`. |
| **PHASE-2-STUB markers must be deleted in wave 1** | Phase 3 D-70 | Search `src/renderer/` for `// PHASE-2-STUB:` (in `App.tsx` only — current code has the stub three sections inline). Wave 1 of execution removes them when rewriting `App.tsx`. |
| **`registerChildProcess` for every spawn** | Phase 1 child-processes.ts + Phase 2 D-27 | Bootstrap installer children spawned in `src/main/bootstrap/install.ts` MUST call `registerChildProcess(child)` so kill-on-quit works. |
| **Log-sink for every observable event** | Phase 2 D-48 | New tags: `[bootstrap:<dep>]`, `[bootstrap:install:<dep>]`, `[viewer:probe]`, `[ipc]`. `void logLine(...)` is the only logging path. |

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/renderer/App.tsx` (rewrite) | renderer view router | request-response (IPC) + reactive (Zustand) | (current) `src/renderer/App.tsx` (Phase 2 stub) | exact role / new shape |
| `src/renderer/store/app-shell.ts` (new) | renderer Zustand store | reactive | `src/renderer/store/viewer-store.ts` | exact |
| `src/renderer/store/bootstrap-store.ts` (new, planner discretion) | renderer Zustand store | reactive + push-event-driven | `src/renderer/store/acp-store.ts` | exact |
| `src/renderer/components/chrome/Titlebar.tsx` | renderer component | static + DOM | design/app.html `.titlebar` | role/visual reference only |
| `src/renderer/components/chrome/BackToGalleryButton.tsx` | renderer component | event handler | (Phase 2 stub button shape) | role-match |
| `src/renderer/components/chrome/CreateNewButton.tsx` | renderer component | event handler | (Phase 2 stub button shape) | role-match |
| `src/renderer/components/bootstrap/BootstrapView.tsx` | renderer view (container) | reactive (subscribes IPC push) | Phase 2 stub `AcpTestSection` (subscribe + dispatch shape) | role-match |
| `src/renderer/components/bootstrap/BootstrapRow.tsx` | renderer component | reactive | Phase 2 stub log-row pattern | role-match |
| `src/renderer/components/bootstrap/InstallLogPane.tsx` | renderer component | streaming (IPC push log lines) | Phase 2 stub `AcpTestSection` log scroller | exact (streaming log) |
| `src/renderer/components/bootstrap/HelpText.tsx` | renderer component | request-response (IPC fetch markdown) | (none — new pattern) | partial |
| `src/renderer/components/gallery/GalleryView.tsx` | renderer view (container) | request-response + push subscribe | Phase 2 stub `AcpTestSection` (subscribe pattern) | role-match |
| `src/renderer/components/gallery/DeckCard.tsx` | renderer component | static + reactive (warm dot) | design/components/gallery.jsx (visual only) | role-match |
| `src/renderer/components/gallery/EmptyState.tsx` | renderer component | static | (none) | new — copy from UI-SPEC |
| `src/renderer/components/gallery/CoverFallback.tsx` | renderer component | static (SVG render) | (none — new) | new |
| `src/renderer/components/workspace/WorkspaceView.tsx` | renderer view (container) | reactive (Zustand) | Phase 2 stub `App.tsx` layout | role-match |
| `src/renderer/components/workspace/Splitter.tsx` | renderer component | event handler (drag) + IPC commit | (none — new pattern) | new |
| `src/renderer/components/workspace/Composer.tsx` | renderer component | event handler + IPC request-response | Phase 2 stub `AcpTestSection` (textarea + send + invoke) | exact (close shape) |
| `src/renderer/components/workspace/Chat.tsx` | renderer component | streaming (IPC push subscribe) | Phase 2 stub `AcpTestSection` log scroller | exact |
| `src/renderer/components/workspace/Viewer.tsx` | renderer component | state machine + IPC push subscribe | Phase 2 stub `ViewerTestSection` | exact |
| `src/renderer/theme.css` (extend) | theme/CSS | static | `src/renderer/theme.css` (current) + design/app.html `:root` | exact extension |
| `src/main/bootstrap/install.ts` (new) | main service | event-driven (spawn + stream) | `src/main/acp-bridge.ts` `spawnAcpBridge` | exact (spawn + stdio streaming) |
| `src/main/bootstrap/detect-pm.ts` (new) | main utility | request-response (probe) | `src/main/paths.ts` `resolveBin` / `probeVersion` | exact |
| `src/main/bootstrap/install-hints.ts` (new) | main config table | static data | `scripts/doctor.sh` install-hint blocks | exact (extract source-of-truth) |
| `src/main/bootstrap/help/<dep>.md` (new × 6) | static markdown content | static | (none) | new — content per UI-SPEC |
| `src/main/paths.ts` (extend) | main utility | request-response (probe) | `src/main/paths.ts` (current `resolveBin`) | exact extension |
| `src/main/config.ts` (extend, schema v2) | main config helper | file I/O | `src/main/config.ts` (current v1) | exact extension |
| `src/main/session-store.ts` (extend) | main service | event-driven (push emit) | `src/main/file-watcher.ts` `pushToRenderer` callsite | partial (different module, same emit shape) |
| `src/main/ipc.ts` (extend) | main IPC handler | request-response + push | `src/main/ipc.ts` (current) | exact extension |
| `src/preload/index.ts` (extend) | preload typing | bridge | `src/preload/index.ts` (current Pattern A + B) | exact extension |
| `src/main/index.ts` (extend) | main bootstrap/wiring | sequenced startup | `src/main/index.ts` (current Phase 2 wiring) | exact extension |

---

## Pattern Assignments

### `src/renderer/App.tsx` (rewrite — view router, D-69, D-70)

**Analog:** `src/renderer/App.tsx` (current Phase 2 stub) — same file, replaces three-section stub with `view`-driven switch.

**Strip pattern** — every block marked `// PHASE-2-STUB: remove in Phase 3 (SHELL-02)` is deleted (D-70):
```typescript
// src/renderer/App.tsx lines 17-19 (and again at 108-110, 212-214):
// ============================================================================
// PHASE-2-STUB: remove in Phase 3 (SHELL-02)
// ============================================================================
function AcpTestSection(): ReactElement { ... }
```

**Subscribe-on-mount pattern to keep** — pattern itself is reused inside the new components (Chat, Viewer, GalleryView) verbatim from the stub:
```typescript
// src/renderer/App.tsx lines 31-40:
useEffect(() => {
  const offChunk = window.electronAPI.onAcpChunk((p) => append(p));
  const offErr = window.electronAPI.onAcpError((p) => appendErr(p));
  const offCrash = window.electronAPI.onAcpCrash((p) => appendCrash(p));
  return () => {
    offChunk();
    offErr();
    offCrash();
  };
}, [append, appendErr, appendCrash]);
```

**New shape** — App reads `view` from `useAppShellStore` (see new store below) and renders one of three views:
```typescript
// New shape (no analog — composition of Zustand store reads):
export default function App(): ReactElement {
  const view = useAppShellStore((s) => s.view);
  // bootstrap | gallery | workspace
  if (view === 'bootstrap') return <BootstrapView />;
  if (view === 'gallery') return <GalleryView />;
  return <WorkspaceView />;
}
```

---

### `src/renderer/store/app-shell.ts` (new — Zustand view router, D-69)

**Analog:** `src/renderer/store/viewer-store.ts` — same Zustand 5 `create<>()` shape, simple slice.

**Imports + shape pattern** (lines 1-29 of analog):
```typescript
// src/renderer/store/viewer-store.ts lines 10-29:
import { create } from 'zustand';

export interface ViewerState {
  slideIndexBySlug: Record<string, number>;
  currentPort: number | null;
  setSlideIndex: (slug: string, index: number) => void;
  getSlideIndex: (slug: string) => number;
  setPort: (port: number) => void;
}

export const useViewerStore = create<ViewerState>((set, get) => ({
  slideIndexBySlug: {},
  currentPort: null,
  setSlideIndex: (slug, index) =>
    set((s) => ({
      slideIndexBySlug: { ...s.slideIndexBySlug, [slug]: index },
    })),
  getSlideIndex: (slug) => get().slideIndexBySlug[slug] ?? 0,
  setPort: (port) => set({ currentPort: port }),
}));
```

**Apply to new file:** state shape becomes `{ view: 'bootstrap' | 'gallery' | 'workspace'; activeSlug: string | null; setView; setActiveSlug; openWorkspaceForSlug }`. Single named export `useAppShellStore`.

---

### `src/renderer/store/bootstrap-store.ts` (new — install state + log buffer, planner discretion)

**Analog:** `src/renderer/store/acp-store.ts` — same bounded ring-buffer-per-key + IPC-payload-driven appenders.

**Bounded log-per-key pattern** (lines 37-67 of analog):
```typescript
// src/renderer/store/acp-store.ts lines 37-67:
const MAX_LOG_PER_SLUG = 500;

function pushBounded(list: LogEntry[], entry: LogEntry): LogEntry[] {
  const next = list.length >= MAX_LOG_PER_SLUG ? list.slice(-(MAX_LOG_PER_SLUG - 1)) : list.slice();
  next.push(entry);
  return next;
}

export const useAcpStore = create<AcpStoreState>((set) => ({
  streamLogBySlug: {},
  appendChunk: (p) =>
    set((s) => ({
      streamLogBySlug: {
        ...s.streamLogBySlug,
        [p.slug]: pushBounded(s.streamLogBySlug[p.slug] ?? [], {
          ts: Date.now(),
          kind: 'chunk',
          slug: p.slug,
          text: `${p.kind}: ${JSON.stringify(p.data).slice(0, 240)}`,
        }),
      },
    })),
  // ...
}));
```

**Apply:** `installLogByDep: Record<DepName, LogLine[]>`, bounded ~200 lines per dep; `appendInstallLine(dep, line)`; `installStatusByDep: Record<DepName, 'idle'|'installing'|'installed'|'failed'>`.

---

### `src/renderer/components/workspace/Composer.tsx` (D-64, NEW-01..02, COMPOSER-01..02)

**Analog:** `AcpTestSection` inside `src/renderer/App.tsx` — exact textarea + Send + IPC invoke shape.

**Imports + IPC invoke pattern** (lines 42-51 of analog):
```typescript
// src/renderer/App.tsx lines 42-51:
const onAcquire = async (): Promise<void> => {
  const r = await window.electronAPI.sessionAcquire(slug);
  appendSys(slug, `sessionAcquire ok=${r.ok}`);
};
const onSend = async (): Promise<void> => {
  if (!msg.trim()) return;
  const r = await window.electronAPI.acpSend(slug, msg);
  appendSys(slug, `acpSend ok=${r.ok} msg=${msg.slice(0, 60)}`);
  setMsg('');
};
```

**Submit-with-Enter pattern** — lift from `design/components/composer.jsx` lines 30-36 (visual reference only; rewrite in TS):
```jsx
// design/components/composer.jsx lines 30-36 (reference):
const handleKey = (e) => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
  if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    submit();
  }
};
```

**D-68 first-message slug + IPC sequence** (composition of Phase 2 IPC; new in Phase 3):
1. Generate slug client-side: `YYYY-MM-DD-{first-3-significant-words}`.
2. `await window.electronAPI.sessionAcquire(slug)` → wait for `{ ok: true }`.
3. `await window.electronAPI.acpSend(slug, "/deck " + (notesOn ? "--use-speak-notes " : "") + prompt)`.
4. `useAppShellStore.setView('workspace')` + `setActiveSlug(slug)`.

**Live-preview pattern** (COMPOSER-01) — derive from input state, render below textarea:
```typescript
// New (no direct analog — derived state):
const preview = useMemo(() => {
  if (!text.trim()) return null;
  return `→ /deck ${notesOn ? '--use-speak-notes ' : ''}${text.trim()}`;
}, [text, notesOn]);
```

---

### `src/renderer/components/workspace/Chat.tsx` (D-64 — minimal stream)

**Analog:** `AcpTestSection` log scroller in `src/renderer/App.tsx` — exact subscribe + render pattern.

**Subscribe + auto-scroll pattern** (lines 31-40, 89-103 of analog):
```typescript
// src/renderer/App.tsx lines 31-40 (subscribe):
useEffect(() => {
  const offChunk = window.electronAPI.onAcpChunk((p) => append(p));
  const offErr = window.electronAPI.onAcpError((p) => appendErr(p));
  const offCrash = window.electronAPI.onAcpCrash((p) => appendCrash(p));
  return () => { offChunk(); offErr(); offCrash(); };
}, [append, appendErr, appendCrash]);

// src/renderer/App.tsx lines 89-103 (render scroller — copy structure, not classes):
<div className="max-h-60 overflow-y-auto rounded bg-black/40 p-2 font-mono text-xs">
  {log.map((e) => (
    <div key={`${e.ts}-${e.kind}-${e.text.slice(0, 12)}`}>
      <span className="opacity-60">{new Date(e.ts).toISOString().slice(11, 23)} </span>
      <span className={e.kind === 'crash' ? 'text-orange-400' : e.kind === 'error' ? 'text-red-400' : 'opacity-90'}>
        [{e.kind}]
      </span>{' '}
      {e.text}
    </div>
  ))}
</div>
```

**Phase 3 changes:**
- Replace dark Tailwind classes (`bg-black/40`, `font-mono`) with light surface per UI-SPEC: `bg-[var(--paper)]`, `text-[var(--ink)]`, body Inter 14/400.
- Differentiate `kind === 'user_message_chunk'` (right-align, `--accent-soft` bg) vs `agent_message_chunk` (left-align plain text).
- Tool-call indicator (D-64): when `kind === 'tool_call'`, render single line `⚙ Running tool: {name}` in `--muted` Plex Mono 12.
- NO markdown, NO syntax-highlight, NO copy-on-hover, NO stop button (Phase 4).
- Auto-scroll-to-bottom on every new chunk (no pause logic).

---

### `src/renderer/components/workspace/Viewer.tsx` (D-65, D-66, VIEWER-03..04, SESSION-03)

**Analog:** `ViewerTestSection` in `src/renderer/App.tsx` — iframe mount + onload + postMessage round-trip.

**Server-port + iframe-src pattern** (lines 117-141 of analog):
```typescript
// src/renderer/App.tsx lines 117-141:
const port = useViewerStore((s) => s.currentPort);
const iframeRef = useRef<HTMLIFrameElement | null>(null);

useEffect(() => {
  let cancelled = false;
  void window.electronAPI.serverGetPort().then((p) => {
    if (!cancelled && p > 0) setPort(p);
  });
  const off = window.electronAPI.onServerReady((p) => setPort(p.port));
  return () => { cancelled = true; off(); };
}, [setPort]);

useEffect(() => {
  const off = window.electronAPI.onViewerReload((p) => {
    if (p.slug !== slug) return;
    if (!iframeRef.current || port === null) return;
    iframeRef.current.src = `http://127.0.0.1:${port}/${slug}/presentation.html?_=${Date.now()}`;
  });
  return off;
}, [slug, port]);
```

**Phase 3 wraps this in a `EMPTY → MOUNTED → ERROR` state machine** (new — no exact analog). Composition rules:
- Initial: `EMPTY` (no probe yet). Render "Generating your deck…" + spinner. If `useSessionStatusStore` reports `state === 'SPAWNING'`, swap copy to "Spawning agent…" (D-66 SESSION-03).
- On every `onViewerReload`, fire `await window.electronAPI.viewerProbe(slug)` (NEW IPC, see ipc.ts section). First `{ ok: true, status: 200 }` transitions `EMPTY → MOUNTED` (mount iframe).
- Set 5s `setTimeout` after iframe mount; clear on iframe `onLoad`. If timeout fires before load, transition `MOUNTED → ERROR`.
- ERROR state: render heading "Couldn't load the deck.", path line in `--err` mono 12, "Reload" button → re-fire probe → back to `EMPTY`.

**DO NOT MODIFY `assets/viewer.html` or `assets/deck-stage.js`.** All error UI is React-side (D-65, D-46).

---

### `src/main/bootstrap/install.ts` (new — installer dispatch, D-51)

**Analog:** `src/main/acp-bridge.ts` `spawnAcpBridge` — exact `spawn` + `stdio: 'pipe'` + line-buffered stdout/stderr + log-sink.

**Spawn + register + stdio pattern** (lines 110-184 of analog):
```typescript
// src/main/acp-bridge.ts lines 117-184:
let child: ChildProcess;
try {
  child = spawn(opts.binPath, [], {
    cwd: opts.cwd,
    env: opts.env,
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: false, // D-33 - never shell:true
    windowsHide: true,
    detached: false,
  });
} catch (err) {
  opts.events.onSpawnError(err instanceof Error ? err : new Error(String(err)));
  throw err;
}

if (child.stdout) {
  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    // ... process line
  });
}

let stderrTail = '';
const STDERR_CAP = 4 * 1024;
if (child.stderr) {
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk: string) => {
    stderrTail = (stderrTail + chunk).slice(-STDERR_CAP);
    void logLine('INFO', `[acp:${opts.slug}]`, `stderr: ${chunk.replace(/\n+$/, '')}`);
    opts.events.onStderr(chunk);
  });
}

child.on('exit', (code, signal) => opts.events.onExit(code, signal));
child.on('error', (err) => opts.events.onSpawnError(err));
```

**registerChildProcess pattern** (from `src/main/acp-manager.ts` line 339):
```typescript
// src/main/acp-manager.ts line 339:
registerChildProcess(bridge.child);
```

**Apply to install.ts:**
1. `installDep(dep, pm)` returns `{ ok: boolean, exitCode: number, errorTail?: string }`.
2. Resolve PM command via `detect-pm.ts` + `install-hints.ts`. Example: `brew install uv` → `spawn('brew', ['install', 'uv'], { stdio: 'pipe', shell: false, windowsHide: true })`.
3. `registerChildProcess(child)` immediately after spawn.
4. Pipe both stdout and stderr through `readline.createInterface(...)` and emit each line via:
   - `pushToRenderer(CHANNELS.bootstrapInstallLine, { dep, line, stream: 'stdout'|'stderr' }, getMainWebContents)`
   - `void logLine('INFO', '[bootstrap:install:'+dep+']', line)`
5. On `child.on('exit', ...)`, emit `pushToRenderer(CHANNELS.bootstrapInstallDone, { dep, ok: code === 0, exitCode })`.
6. Track in-flight installs in a `Map<DepName, ChildProcess>` for `cancelInstall(dep)` (kill via `child.kill('SIGTERM')`, fall back to `SIGKILL` after 4s — same shape as `child-processes.ts terminateRegisteredChildren`).

---

### `src/main/bootstrap/detect-pm.ts` (new — PM detection, D-51)

**Analog:** `src/main/paths.ts` `resolveBin` + `probeVersion` — exact known-locations + spawn-with-timeout pattern.

**Probe pattern** (lines 112-145 of analog):
```typescript
// src/main/paths.ts lines 112-145:
function probeVersion(candidate: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const child = spawn(candidate, ['--version'], {
      stdio: 'ignore',
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
      resolve(false);
    }, VERSION_PROBE_TIMEOUT_MS);

    child.once('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(false);
    });

    child.once('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(code === 0);
    });
  });
}
```

**Apply:** `detectPackageManager(): Promise<'brew' | 'winget' | 'scoop' | null>` — probe each candidate command in priority order per platform (mac: brew; win: winget then scoop; linux: null). Reuse the 2s timeout. Return name of the first PM whose `--version` exits 0.

---

### `src/main/bootstrap/install-hints.ts` (new — single source of truth for install commands)

**Analog:** `scripts/doctor.sh` lines 93-95, 117, 137, 144, 151 — install hint strings as inline literals.

**Source-of-truth excerpt to extract** (from `scripts/doctor.sh`):
```bash
# scripts/doctor.sh lines 93-95:
check "node"   node   "Install Node 20+: brew install node"
check "pnpm"   pnpm   "Install pnpm: https://pnpm.io/installation"
check "uv"     uv     "Install uv: curl -LsSf https://astral.sh/uv/install.sh | sh"

# scripts/doctor.sh line 117:
check_uv_module "playwright (python)" "playwright" "uv sync --locked && uv run playwright install chromium"

# scripts/doctor.sh line 151:
check_optional "soffice (LibreOffice)" soffice "brew install --cask libreoffice (for PDF conversion)"
```

**Apply** — typed table per dep, per PM:
```typescript
// install-hints.ts — new pattern, lifted from doctor.sh:
export type DepName = 'node' | 'pnpm' | 'python3' | 'uv' | 'playwrightChromium' | 'libreoffice';
export type PmName = 'brew' | 'winget' | 'scoop' | 'manual';

export interface InstallHint {
  /** PM-driven command argv, no shell. */
  argv?: { command: string; args: string[] };
  /** Manual fallback string for the copy-button when PM is null. */
  manual: string;
  /** Official install page URL for the dep. */
  url: string;
  required: boolean;
}

export const INSTALL_HINTS: Record<DepName, Partial<Record<PmName, InstallHint>>> = {
  uv: {
    brew:   { argv: { command: 'brew', args: ['install', 'uv'] }, manual: 'curl -LsSf https://astral.sh/uv/install.sh | sh', url: 'https://docs.astral.sh/uv/getting-started/installation/', required: true },
    winget: { argv: { command: 'winget', args: ['install', '--id', 'astral-sh.uv', '-e'] }, manual: '...', url: '...', required: true },
    scoop:  { argv: { command: 'scoop', args: ['install', 'uv'] }, manual: '...', url: '...', required: true },
  },
  // ...
};
```

The same `INSTALL_HINTS` table is referenced by `scripts/doctor.sh` (manual replication for now; eventual consolidation deferred per CONTEXT §code_context).

---

### `src/main/paths.ts` (extend — add Phase 3 dep probes, D-67)

**Analog:** `src/main/paths.ts` itself — extend `resolveAndPersistPaths` + `BinName` union + `knownLocationsFor`.

**Extension shape** (current lines 21, 250-275):
```typescript
// src/main/paths.ts line 21 (current):
export type BinName = 'uv' | 'node' | 'pnpm' | 'python3' | 'claude';
//                                                                ^ Phase 3 adds: | 'libreoffice'

// src/main/paths.ts lines 249-275 (current resolveAndPersistPaths):
export async function resolveAndPersistPaths(userDataDir: string): Promise<AppConfigV1> {
  const [uv, node, pnpm, python3, claude] = await Promise.all([
    resolveBin('uv'),
    resolveBin('node'),
    resolveBin('pnpm'),
    resolveBin('python3'),
    resolveBin('claude'),
  ]);

  const paths: ResolvedPaths = { uv, node, pnpm, python3, claude };
  // ...
  await saveConfig(userDataDir, config);
  return config;
}
```

**Apply:**
- Add `'libreoffice'` to `BinName`.
- Add `knownLocationsFor('libreoffice')`: mac `['/Applications/LibreOffice.app/Contents/MacOS/soffice']`; win `[path.join(programFiles, 'LibreOffice', 'program', 'soffice.exe')]`.
- Add `probePlaywrightChromium(uvBinPath: string): Promise<boolean>` — spawn `<uv> run python -c "from playwright.sync_api import sync_playwright; sync_playwright().__enter__().chromium.executable_path"` with 5s timeout, exit 0 → true. Mirror `probeVersion`'s spawn-with-timeout shape.
- `resolveAndPersistPaths` returns `AppConfigV2` (see config.ts extension).

---

### `src/main/config.ts` (extend — schema v2 with migration, D-67, D-63)

**Analog:** `src/main/config.ts` itself — preserve v1 helpers, add v2 + migrator.

**v1 schema pattern to preserve** (lines 18-36):
```typescript
// src/main/config.ts lines 18-36:
export interface ResolvedPaths {
  uv: string | null;
  node: string | null;
  pnpm: string | null;
  python3: string | null;
  claude: string | null;
}

export interface AppConfigV1 {
  version: 1;
  paths: ResolvedPaths;
  resolvedAt: string;
}
```

**Validator pattern** (lines 44-62):
```typescript
// src/main/config.ts lines 44-62:
function isValidPaths(value: unknown): value is ResolvedPaths {
  if (!value || typeof value !== 'object') return false;
  const paths = value as Record<string, unknown>;
  const keys: ReadonlyArray<keyof ResolvedPaths> = ['uv', 'node', 'pnpm', 'python3', 'claude'];
  for (const key of keys) {
    const v = paths[key];
    if (v !== null && typeof v !== 'string') return false;
  }
  return true;
}

function isValidConfig(value: unknown): value is AppConfigV1 {
  if (!value || typeof value !== 'object') return false;
  const cfg = value as Record<string, unknown>;
  if (cfg.version !== 1) return false;
  if (!isValidPaths(cfg.paths)) return false;
  if (typeof cfg.resolvedAt !== 'string') return false;
  return true;
}
```

**Apply (Phase 3 v2 extension):**
```typescript
export interface ResolvedPathsV2 extends ResolvedPaths {
  libreoffice: string | null;
  playwrightChromium: boolean | null; // null = unknown, true/false = probed result
}

export interface UiSlice {
  workspaceSplit: number; // 0.20–0.70, default 0.38 (D-63)
}

export interface AppConfigV2 {
  version: 2;
  paths: ResolvedPathsV2;
  ui: UiSlice;
  resolvedAt: string;
}

// Migration on load: if v1, add libreoffice/playwrightChromium = null + ui.workspaceSplit = 0.38 + version = 2; rewrite file.
export function loadConfigV2(userDataDir: string): AppConfigV2 | null { /* ... */ }
export async function saveConfigV2(userDataDir: string, c: AppConfigV2): Promise<void> { /* mirror current saveConfig */ }
```

`loadConfig` (v1 export) is preserved as a back-compat shim; new code uses `loadConfigV2`.

---

### `src/main/session-store.ts` (extend — emit `session:status` push event, D-61)

**Analog:** `src/main/file-watcher.ts` lines 95-109 — exact `pushToRenderer(CHANNELS.viewerReload, payload, getMainWebContents)` shape.

**Push pattern** (file-watcher.ts lines 95-109):
```typescript
// src/main/file-watcher.ts lines 95-109:
const fire = (): void => {
  entry.pendingTimer = null;
  const last = entry.latestPath;
  entry.latestPath = null;
  if (!depsRef) return;
  const payload = {
    type: 'reload' as const,
    slug,
    path: last ? path.relative(depsRef.repoRoot, last) : '',
    ts: Date.now(),
  };
  try {
    depsRef.broadcast(payload);
  } catch (err) {
    void logLine('ERROR', `[watcher:${slug}]`, `broadcast failed: ${String(err)}`);
  }
  pushToRenderer(CHANNELS.viewerReload, payload, depsRef.getMainWebContents);
  void logLine('INFO', `[watcher:${slug}]`, `reload broadcast path=${payload.path}`);
};
```

**Apply:** wrap `transition()` calls (or hook into `acp-manager.ts` callsites) so every state change for a slug fires:
```typescript
// New emit shape (analog: viewerReload):
pushToRenderer(
  CHANNELS.sessionStatus,
  { slug, state: activity.state /* 'SPAWNING'|'IDLE'|... */ },
  getMainWebContents,
);
void logLine('INFO', `[acp:${slug}]`, `session:status emitted state=${activity.state}`);
```

The simplest implementation is in `src/main/acp-manager.ts` next to existing `transition(activity, ...)` calls; alternatively `session-store.ts` exposes a `setSessionState(slug, state, getMainWebContents)` helper that performs both `transition` and the push. Per CONTEXT §code_context "Phase 3 adds the `session:status` push event (D-61). No state-machine changes." — keep `activity-state.ts` pure, route the emit through the manager.

---

### `src/main/ipc.ts` (extend — register new channels, D-51..D-54, D-61, D-63, D-65, D-67, D-69)

**Analog:** `src/main/ipc.ts` itself — add to `CHANNELS` const + `IpcDeps` interface + handler block.

**Add to CHANNELS** (current lines 20-33):
```typescript
// Extend with Phase 3 channels:
export const CHANNELS = {
  // ... existing Phase 2 ...
  // Phase 3 — request/response
  bootstrapProbe: 'bootstrap:probe',                 // → BootstrapStatus
  bootstrapInstall: 'bootstrap:install',             // (dep) → { ok }
  bootstrapCancelInstall: 'bootstrap:cancel-install',// (dep) → { ok }
  bootstrapGetHelp: 'bootstrap:get-help',            // (dep) → string
  viewerProbe: 'viewer:probe',                       // (slug) → { ok, status, path }
  appGetWorkspaceSplit: 'app:get-workspace-split',   // → number
  appSetWorkspaceSplit: 'app:set-workspace-split',   // (ratio) → { ok }
  // Phase 3 — push
  bootstrapStatus: 'bootstrap:status',               // { ok, missingRequired, regressedOptional }
  bootstrapInstallLine: 'bootstrap:install-line',    // { dep, line, stream }
  bootstrapInstallDone: 'bootstrap:install-done',    // { dep, ok, exitCode }
  sessionStatus: 'session:status',                   // { slug, state }
} as const;
```

**Handler-registration pattern** (current lines 58-82):
```typescript
// src/main/ipc.ts lines 58-82:
export function registerIpc(deps: IpcDeps): void {
  ipcMain.handle(CHANNELS.serverGetPort, () => deps.port);
  ipcMain.handle(CHANNELS.acpSend, async (_e, slug: string, msg: string) => {
    if (deps.acpSend) return deps.acpSend(slug, msg);
    return { ok: false };
  });
  // ... mirror this shape for every new channel
}
```

**Push helper to reuse** (current lines 88-97):
```typescript
// src/main/ipc.ts lines 88-97:
export function pushToRenderer<T>(
  channel: ChannelName,
  payload: T,
  getMainWebContents: () => WebContents | null,
): boolean {
  const wc = getMainWebContents();
  if (!wc || wc.isDestroyed()) return false;
  wc.send(channel, payload);
  return true;
}
```

---

### `src/preload/index.ts` (extend — typed surface for Phase 3 IPC, D-47)

**Analog:** `src/preload/index.ts` itself — extend `electronAPI` const + payload interfaces.

**Pattern A pattern** (lines 67-76):
```typescript
// src/preload/index.ts lines 67-76:
const electronAPI = Object.freeze({
  acpSend: (slug: string, msg: string) =>
    ipcRenderer.invoke('acp:send', slug, msg) as Promise<{ ok: boolean }>,
  sessionAcquire: (slug: string) =>
    ipcRenderer.invoke('session:acquire', slug) as Promise<{ ok: boolean }>,
  // ...
});
```

**Pattern B subscriber-with-unsubscribe pattern** (lines 57-83):
```typescript
// src/preload/index.ts lines 57-64:
function on<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, payload: T): void => listener(payload);
  ipcRenderer.on(channel, wrapped);
  return (): void => {
    ipcRenderer.off(channel, wrapped);
  };
}

// src/preload/index.ts lines 79-83:
onAcpChunk: (cb: (p: AcpChunkPayload) => void): (() => void) => on('acp:chunk', cb),
onAcpError: (cb: (p: AcpErrorPayload) => void): (() => void) => on('acp:error', cb),
onViewerReload: (cb: (p: ViewerReloadPayload) => void): (() => void) => on('viewer:reload', cb),
```

**Apply** — add Phase 3 entries mirroring this shape:
```typescript
// New (mirror Pattern A and Pattern B):
bootstrapProbe: () => ipcRenderer.invoke('bootstrap:probe') as Promise<BootstrapStatusPayload>,
bootstrapInstall: (dep: string) => ipcRenderer.invoke('bootstrap:install', dep) as Promise<{ ok: boolean }>,
bootstrapCancelInstall: (dep: string) => ipcRenderer.invoke('bootstrap:cancel-install', dep) as Promise<{ ok: boolean }>,
bootstrapGetHelp: (dep: string) => ipcRenderer.invoke('bootstrap:get-help', dep) as Promise<string>,
viewerProbe: (slug: string) => ipcRenderer.invoke('viewer:probe', slug) as Promise<{ ok: boolean; status: number; path: string }>,
appGetWorkspaceSplit: () => ipcRenderer.invoke('app:get-workspace-split') as Promise<number>,
appSetWorkspaceSplit: (ratio: number) => ipcRenderer.invoke('app:set-workspace-split', ratio) as Promise<{ ok: boolean }>,
onBootstrapStatus: (cb: (p: BootstrapStatusPayload) => void) => on('bootstrap:status', cb),
onBootstrapInstallLine: (cb: (p: { dep: string; line: string; stream: 'stdout'|'stderr' }) => void) => on('bootstrap:install-line', cb),
onBootstrapInstallDone: (cb: (p: { dep: string; ok: boolean; exitCode: number }) => void) => on('bootstrap:install-done', cb),
onSessionStatus: (cb: (p: { slug: string; state: string }) => void) => on('session:status', cb),
```

---

### `src/main/index.ts` (extend — bootstrap-gate routing, D-53, D-69)

**Analog:** `src/main/index.ts` itself — preserve current single-instance + log-sink + paths + http-server + IPC sequence; insert bootstrap probe + initial-view emit.

**Sequenced startup pattern** (lines 100-189 of analog):
```typescript
// src/main/index.ts lines 100-180 (current sequence):
app.whenReady().then(async () => {
  initLogSink();
  void logLine('INFO', '[main]', 'app ready — beginning Phase 2 boot sequence');

  try {
    await resolveAndPersistPaths(app.getPath('userData'));
  } catch (err) { /* ... */ }

  const repoRoot = path.resolve(process.cwd());
  const httpServer = createHttpServer({ repoRoot });
  // listen, bind broadcast, etc.

  initSessionStore();
  configureFileWatcher({ repoRoot, broadcast, getMainWebContents });
  registerIpc({ port, getMainWebContents, /* handlers */ });

  mainWindow = createMainWindow();

  mainWindow.webContents.on('did-finish-load', () => {
    pushToRenderer(CHANNELS.serverReady, { port }, getMainWebContents);
    // ... NEW: also push bootstrap:status here so the renderer can route view='bootstrap'|'gallery'
  });
});
```

**BrowserWindow chrome pattern** (current lines 43-55):
```typescript
// src/main/index.ts lines 43-55 (current):
function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    backgroundColor: '#0b0d18',
    show: false,
    webPreferences: {
      preload: path.join(moduleDirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  // ...
}
```

**Apply (D-55, D-58):**
```typescript
// Phase 3 BrowserWindow extension:
const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';
const win = new BrowserWindow({
  width: WINDOW_WIDTH,
  height: WINDOW_HEIGHT,
  backgroundColor: '#0a0d18',
  show: false,
  ...(isMac ? {
    titleBarStyle: 'hiddenInset' as const,
    trafficLightPosition: { x: 14, y: 14 },
  } : {}),
  ...(isWin ? {
    titleBarOverlay: { color: '#0a0d18', symbolColor: '#f5f6f9', height: 44 },
    titleBarStyle: 'hidden' as const,
  } : {}),
  // Linux fallback: frame: false (degraded; D-58)
  webPreferences: {
    preload: path.join(moduleDirname, 'preload.js'),
    nodeIntegration: false,
    contextIsolation: true,
    sandbox: true,
  },
});
```

**Apply (D-53 boot routing — add immediately before/after `did-finish-load`):**
```typescript
// New: emit bootstrap:status once paths are resolved + Phase 3 probes are done
mainWindow.webContents.on('did-finish-load', () => {
  pushToRenderer(CHANNELS.serverReady, { port }, getMainWebContents);
  // D-53: probe required deps; classify regressed/missing/optional-missing.
  const status = computeBootstrapStatus(/* config v2 from paths.ts */);
  pushToRenderer(CHANNELS.bootstrapStatus, status, getMainWebContents);
});
```

The renderer's `app-shell.ts` store consumes this push to choose `view = 'bootstrap'|'gallery'`.

---

### `src/renderer/theme.css` (extend — aurora + glass tokens, D-56, D-57)

**Analog:** `src/renderer/theme.css` itself — extend current `:root` + `body` block with the design/app.html token block lifted verbatim.

**Current pattern** (theme.css lines 1-19):
```css
@import "tailwindcss";

:root {
  --color-accent: #6e8aff;
  --glass-bg: rgba(20, 22, 36, 0.6);
  --glass-border: rgba(255, 255, 255, 0.08);
  --glass-strong: rgba(255, 255, 255, 0.16);
  --ink: #e7e9f3;
  --ink-soft: #b9bdd0;
}

@theme {
  --color-accent: #6e8aff;
  /* ... */
}
```

**Lift verbatim from `design/app.html` `:root` (lines 14-45)** + `body`/`.desktop` (lines 49-73):
```css
/* design/app.html :root lines 14-45 — copy into src/renderer/theme.css :root */
--paper:        #f5f6f9;
--ink:          #0e1119;
--ink-soft:     #1a1f2c;
--muted:        #6a7188;
--muted-soft:   #9098ad;
--rule:         rgba(14, 17, 25, 0.08);
--rule-strong:  rgba(14, 17, 25, 0.16);

--accent:       #6e8aff;
--accent-soft:  rgba(110, 138, 255, 0.14);
--accent-edge:  rgba(110, 138, 255, 0.34);
--accent-deep:  #4d6bef;

--ok:           #46c08a;
--warn:         #e0a84a;
--err:          #e26a6a;

--glass:        rgba(255, 255, 255, 0.10);
--glass-strong: rgba(255, 255, 255, 0.16);
--glass-deep:   rgba(255, 255, 255, 0.26);
--glass-edge:   rgba(255, 255, 255, 0.28);
--glass-shadow: 0 1px 0 rgba(255,255,255,0.18) inset, 0 0 0 1px rgba(255,255,255,0.06), 0 12px 40px rgba(0,0,0,0.35), 0 2px 8px rgba(0,0,0,0.20);

--display-font: 'Bricolage Grotesque', system-ui, sans-serif;
--sans-font:    'Inter', system-ui, sans-serif;
--mono-font:    'IBM Plex Mono', ui-monospace, monospace;
```

**Aurora desktop background** (lift from design/app.html `.desktop` lines 59-73):
```css
/* Apply to .aurora-desktop (the App's outermost div) — NOT to body, since
   the aurora is the INTERIOR background per D-55 (window is OS-managed). */
.aurora-desktop {
  position: fixed; inset: 0;
  background:
    radial-gradient(ellipse 70% 60% at 18% 22%, rgba(110, 138, 255, 0.42), transparent 60%),
    radial-gradient(ellipse 60% 50% at 82% 78%, rgba(176, 102, 220, 0.30), transparent 60%),
    radial-gradient(ellipse 50% 40% at 60% 50%, rgba(70, 200, 220, 0.10), transparent 70%),
    linear-gradient(135deg, #060914 0%, #0e1224 50%, #050810 100%);
}
.aurora-desktop::before {
  content: ""; position: absolute; inset: 0;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.20 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>");
  opacity: 0.55; pointer-events: none;
  mix-blend-mode: overlay;
}
```

Static — no `@keyframes`, no JS, no parallax (D-56).

---

## Shared Patterns (cross-cutting)

### Subscribe-on-mount with returned unsubscribe (Pattern B)

**Source:** `src/preload/index.ts` lines 57-64; `src/renderer/App.tsx` lines 31-40 (consumer).

**Apply to:** every new renderer component that subscribes to push events — `BootstrapView` (`onBootstrapStatus`, `onBootstrapInstallLine`, `onBootstrapInstallDone`), `GalleryView` (`onSessionStatus`), `Viewer` (`onViewerReload`, `onSessionStatus`), `WorkspaceView`-level layouts.

```typescript
// Canonical shape — copy verbatim:
useEffect(() => {
  const off1 = window.electronAPI.onSessionStatus((p) => store.setSessionState(p));
  const off2 = window.electronAPI.onBootstrapInstallLine((p) => store.appendInstallLine(p));
  return () => { off1(); off2(); };
}, [/* deps from store */]);
```

### Path-resolver / probe-with-timeout

**Source:** `src/main/paths.ts` `probeVersion` lines 112-145.

**Apply to:** `src/main/bootstrap/detect-pm.ts` PM detection; new `playwright chromium` probe; new HTTP HEAD `viewer:probe` handler (use `node:http.request` with timeout, same `let settled = false; setTimeout` pattern).

### IPC channel registration

**Source:** `src/main/ipc.ts` lines 20-82.

**Apply to:** every new Phase 3 channel — declared in `CHANNELS`, optional handler field on `IpcDeps`, registered in `registerIpc()` block, fall-through `{ ok: false }` if `deps.handler` is missing (so renderer never sees a Promise rejection).

### Push to renderer + log-sink double-write

**Source:** `src/main/file-watcher.ts` lines 100-109.

**Apply to:** every Phase 3 push event:
```typescript
pushToRenderer(CHANNELS.someEvent, payload, getMainWebContents);
void logLine('INFO', '[bootstrap:install:'+dep+']', `line: ${line}`);
```

### Spawn child + register + line-buffered stdio + structured exit

**Source:** `src/main/acp-bridge.ts` lines 110-184; `src/main/acp-manager.ts` line 339 (`registerChildProcess`).

**Apply to:** `src/main/bootstrap/install.ts` installer dispatch — exact `spawn({ stdio: 'pipe', shell: false, windowsHide: true })`, `registerChildProcess(child)` immediately, `readline.createInterface` over stdout AND stderr (installer typically streams progress on stderr), `child.on('exit', ...)` emits `bootstrap:install-done`.

### Zustand 5 `create<>()` slice

**Source:** `src/renderer/store/viewer-store.ts` lines 10-29 and `src/renderer/store/acp-store.ts` lines 43-113.

**Apply to:** every new renderer store — `app-shell.ts`, optional `bootstrap-store.ts`. Use named exports `useXxxStore`. No middleware (no persist, no devtools wrapper) in v1.

### Single-instance + before-quit ordering

**Source:** `src/main/index.ts` lines 84-98, 217-229.

**Apply to:** Phase 3 does NOT change the single-instance lock or quit ordering. New work (bootstrap installer children) inherits cleanup automatically because every spawn registers via `registerChildProcess`.

---

## No Analog Yet

Files that introduce a genuinely new pattern; the planner composes from the shared patterns above + RESEARCH.md guidance.

| File | Role | Why no analog | Compose from |
|---|---|---|---|
| `src/renderer/components/workspace/Splitter.tsx` | renderer component (drag handle) | Phase 1/2 had no draggable UI — pure mouse-event + IPC commit | DOM `pointermove` listener, debounce `appSetWorkspaceSplit` to commit on `pointerup`. Min-width clamps from D-63 (chat ≥ 320, viewer ≥ 640). Style per UI-SPEC §"Splitter visual". |
| `src/renderer/components/workspace/Viewer.tsx` state machine wrapper | `EMPTY → MOUNTED → ERROR` enum + transitions | Phase 2 stub had only single iframe-mount — no states | useReducer or three discriminated useStates. Compose: existing iframe shape (App.tsx ViewerTestSection lines 117-209) + new `viewer:probe` IPC + 5s onload watchdog `setTimeout`. SESSION-03 cold-start copy swap reads `useSessionStatusStore`. |
| `src/renderer/components/gallery/CoverFallback.tsx` | renderer component (SVG cover generator) | No SVG-rendering precedent in src/ | Inline JSX SVG with a `<linearGradient>` + `<text>` rendered at 1920×1080 viewBox. Use display font from theme.css, accent color tokens, deck slug as text content. Pure render; no IPC. |
| `src/renderer/components/bootstrap/HelpText.tsx` | markdown-renderer | Phase 1/2 had no markdown rendering | Add `marked` or `markdown-it` dep (planner picks). Sanitize output (no embedded HTML; D-54). Render result inside opaque `--paper` block (D-57 forbids glass on bootstrap pane). Cache result per dep using simple Map<dep, html>. |
| `src/renderer/components/bootstrap/BootstrapView.tsx` overall composition | orchestrates probe + per-row + log-pane | Phase 1/2 had no multi-row dependency-status UI | Compose: subscribe-on-mount pattern (Pattern B) for `bootstrap:status`/`bootstrap:install-line`/`bootstrap:install-done`, list of `BootstrapRow` rendered from `INSTALL_HINTS` keys in BOOT-03 order, Continue button gated on all required green. |

---

## Metadata

**Analog search scope:** `src/main/`, `src/preload/`, `src/renderer/` (and `store/`), `design/`, `design/components/`, `assets/`, `scripts/`. All read-only.

**Files scanned (full read):** `src/main/ipc.ts`, `src/main/index.ts`, `src/main/paths.ts`, `src/main/config.ts`, `src/main/log-sink.ts`, `src/main/session-store.ts`, `src/main/child-processes.ts`, `src/main/single-instance.ts`, `src/main/activity-state.ts`, `src/main/http-server.ts`, `src/main/file-watcher.ts`, `src/main/acp-bridge.ts`, `src/main/acp-manager.ts` (partial, top 280 lines), `src/preload/index.ts`, `src/renderer/App.tsx`, `src/renderer/main.tsx`, `src/renderer/theme.css`, `src/renderer/store/viewer-store.ts`, `src/renderer/store/acp-store.ts`, `design/app.html` (top 100 lines for `:root`/`.desktop`), `design/components/composer.jsx` (lines 1-170), `design/components/gallery.jsx` (top 80 lines), `design/components/workspace.jsx` (top 80 lines), `scripts/doctor.sh`. Skill index check: `.claude/skills/` exists (frontend-design, pptx, skill-creator) but contains design/document skills not directly relevant to TS source patterns; no rules loaded.

**Pattern extraction date:** 2026-04-27

---

*Phase: 03-end-to-end-path*
*Patterns mapped: 2026-04-27 by gsd-pattern-mapper*
