# Phase 4: Streaming + Iteration + Tweaks + Open Existing + Export + Keyboard — Pattern Map

**Mapped:** 2026-04-28
**Repo layout:** files live at repo root under `/Users/onlypaul/Workspace/claude-pptx-design/src/` (no `electron-app/` subfolder).
**Files analyzed:** ~24 new/modified files
**Analogs found:** 22 / 24 (2 have no direct analog → fall back to RESEARCH.md)

---

## File Classification

| New / Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `src/renderer/components/workspace/Chat.tsx` | renderer-component (rewrite) | ACP push → renderer state → DOM | self (`Chat.tsx` v3.6) + `design/components/chat.jsx` L118–250 | exact (rewrite of itself) |
| `src/renderer/components/workspace/turns/TurnUser.tsx` | renderer-component (new) | render-only | inline user bubble in `Chat.tsx` L217–237 | role-match |
| `src/renderer/components/workspace/turns/TurnAssistant.tsx` | renderer-component (new) | render-only | inline assistant `<p>` in `Chat.tsx` L239–252 | role-match |
| `src/renderer/components/workspace/turns/TurnTool.tsx` + `tools/{Read,Write,Edit,Bash,Glob,Grep,Task,Generic}Card.tsx` | renderer-component (new) | render-only | tool-marker block in `Chat.tsx` L199–215 + design `chat.jsx` L118–250 | role-match (renderers are new shape) |
| `src/renderer/components/workspace/turns/TurnSystem.tsx` | renderer-component (new) | render-only | tool-marker muted block (`Chat.tsx` L199–215) | role-match |
| `src/renderer/components/workspace/Composer.tsx` | renderer-component (modify) | renderer → IPC | self (3.6 streaming-flow branch L424–510) | exact |
| `src/renderer/components/workspace/JumpToLatestPill.tsx` | renderer-component (new) | scroll observer → setState | scroll/auto-scroll block in `Chat.tsx` L164–168 | role-match |
| `src/renderer/components/workspace/CopyMessageButton.tsx` | renderer-component (new) | clipboard write | none — small new utility | partial |
| `src/renderer/components/workspace/Viewer.tsx` | renderer-component (modify) | iframe + IPC + postMessage | self | exact |
| `src/renderer/components/viewer/TweaksToggle.tsx` | renderer-component (new) | postMessage + IPC | `SlidePager.tsx` (postMessage) + `ViewerToolbar.tsx` (toolbar shape) | role-match |
| `src/renderer/components/viewer/ExportButton.tsx` | renderer-component (new) | renderer → IPC `acpSend` | composer submit `Composer.tsx` L130–143 | role-match |
| `src/renderer/components/viewer/ExportToast.tsx` | renderer-component (new) | event-driven (timer + IPC) | `ReloadFlashChip.tsx` + `Viewer.tsx` flash window L104–117 | role-match |
| `src/renderer/components/chrome/Titlebar.tsx` | renderer-component (modify) | keyboard → action | self | exact |
| `src/renderer/store/transcript-store.ts` | renderer-store (new, zustand) | IPC ↔ disk via main | `acp-store.ts` (per-slug bounded log) + `viewer-store.ts` (per-slug map) | exact |
| `src/renderer/store/keyboard-store.ts` (or hook) | renderer-store (new) | DOM keydown → dispatch | new pattern; small | partial |
| `src/renderer/store/workspace-store.ts` | renderer-store (modify) | local state | self | exact |
| `src/renderer/lib/markdown.ts` | renderer-lib (new) | pure transform | none in repo (markdown-it added in P3 deps) | no-analog |
| `src/renderer/lib/keyboard.ts` | renderer-lib (new) | DOM event helpers | none | no-analog |
| `src/main/transcript-store.ts` | main-process module (new) | renderer → main → disk (debounced) | `file-watcher.ts` (debounce + per-slug map) | role-match |
| `src/main/editmode-writer.ts` | main-process module (new) | event → debounced disk write | `file-watcher.ts` (debounce pattern) | role-match |
| `src/main/tweaks-bridge.ts` | main-process module (new) | postMessage event → ACP send + disk write | `acp-manager.ts` `sendPrompt` L215–260 | role-match |
| `src/main/export-detector.ts` | main-process module (new) | ACP frame tap → IPC push | `acp-manager.ts` `handleFrame` L438–524 | role-match |
| `src/main/handoff.ts` | main-process module (new) | string-builder, called once per session | none — pure helper | no-analog (RESEARCH.md) |
| `src/main/ipc.ts` | IPC channel registry (modify) | channel declarations | self | exact |
| `src/main/acp-classifier.ts` (NEW) — extract `classifyAndEmitError` | main-process module (new) | stderr → IPC push (deduped) | `acp-manager.ts` L657–670 | exact |
| `src/main/session-teardown.ts` (NEW) — extract teardown poller log | main-process module (new) | log only | `acp-manager.ts` `onTtlExpired` L672–722 | exact |

> NOTE on `acp-classifier.ts` / `session-teardown.ts`: today the logic is inlined in `acp-manager.ts`. CONTEXT.md treats them as separate files. Two viable plans for the planner:
> 1. Extract into the named files (cleaner; matches CONTEXT.md filenames literally).
> 2. Patch in place inside `acp-manager.ts` and skip new files (smaller diff). DEF-01/DEF-02 acceptance criteria are about behavior, not file structure.

---

## Pattern Assignments

### Wave 1 — Streaming chat foundation (plans 04-01, 04-02)

#### `Chat.tsx` rewrite + `turns/`, `tools/*` (D-105)

**Analog:** `src/renderer/components/workspace/Chat.tsx` (the file itself, current v3.6 shape) + `design/components/chat.jsx` for the visual target.

**ACP-event subscription pattern to preserve** (`Chat.tsx:76–162`):
```tsx
useEffect(() => {
  const offChunk = window.electronAPI.onAcpChunk((payload: AcpChunkPayload) => {
    const targetSlug = payload.slug;
    if (!targetSlug || payload.kind === 'stream-end') return;
    setEntriesBySlug((state) => {
      // ... per-kind branch on payload.kind
    });
  });
  const offError = window.electronAPI.onAcpError(...);
  const offCrash  = window.electronAPI.onAcpCrash(...);
  return () => { offChunk(); offError(); offCrash(); };
}, []);
```
- Keep the per-slug `entriesBySlug` shape (matches `acp-store.ts` and `viewer-store.ts` per-slug map convention).
- Replace the flat `ChatEntry` with a Turn-shaped union (`{type:'user'|'assistant'|'tool'|'system', toolName?, toolArgs?, toolResult?, partial?, ...}`) per D-110 transcript schema so Wave 2 can replay without re-shape.
- The streaming append logic at L59–69 (`appendEntry` collapses adjacent assistant chunks) is the canonical pattern — preserve it for assistant text deltas.

**Surface styling to preserve** (`Chat.tsx:170–184`): light-glass surface (D-78) — keep the gradient + `backdropFilter` block exactly.

**Status-mapping pattern from neighbor** (`ChatHeader.tsx:12–24`): use the same `statusDotColor()` shape if any per-turn state needs a color.

**Inline-style + var(--token) pattern** is universal — see Composer.tsx, ChatHeader.tsx, Viewer.tsx. NO CSS modules. NO Tailwind utility classes (theme.css is CSS-first).

#### `Composer.tsx` Stop button + post-first-message sweep (D-106, D-104 deferred)

**Analog:** `Composer.tsx` self, lines L424–510 (the `isFirstMessage === false` branch — the surface that needs the design-fidelity sweep + Stop button).

**Submit + IPC pattern to mirror for Stop** (`Composer.tsx:130–143, 156–161`):
```ts
const acquired = await window.electronAPI.sessionAcquire(slug);
if (!acquired.ok) { setError('Unable to start the agent session.'); return; }
const sent = await window.electronAPI.acpSend(slug, command);
if (!sent.ok) { setError('Unable to send your prompt.'); return; }
```
- Stop = new IPC `chat:stop` → main calls `session/cancel` (already used in `acp-manager.ts:702–706` during TTL teardown). Reuse that JSON-RPC envelope.
- Stop button visibility gate = `useSessionStatusStore` `sessionStateBySlug[slug] === 'STREAMING' || 'TOOL_PENDING'`. See `ChatHeader.tsx:30–36` for the read pattern.

**Disabled-stub pattern (D-93)** in `Composer.tsx:289–323` — apply to any new disabled affordance (e.g., Cmd+, settings tooltip flash).

#### `JumpToLatestPill.tsx` (D-107)

**Analog:** the auto-scroll effect in `Chat.tsx:164–168` (replace with conditional version):
```tsx
useEffect(() => {
  const scroller = scrollerRef.current;
  if (!scroller) return;
  scroller.scrollTop = scroller.scrollHeight;
});
```
- New: track `userPaused` boolean by listening to scroll events. Resume when `scrollHeight - scrollTop - clientHeight < 80`.
- Pill always renders while paused; click sets `scrollTop = scrollHeight` (force-resume).

#### `CopyMessageButton.tsx` (D-108) + `markdown.ts` (markdown-it config)

No close analog. Use `navigator.clipboard.writeText(rawMarkdown)` directly.
For `markdown.ts`: `markdown-it` is already in P3 dependencies for help-text rendering — search `bootstrap/help-loader.ts` if a markdown-it config already exists; otherwise create a minimal `MarkdownIt({ html:false, breaks:true, linkify:true })` instance and export a singleton.

---

### Wave 2 — Persistence + open-existing (plan 04-03)

#### `src/main/transcript-store.ts` (D-110, D-113)

**Analog:** `src/main/file-watcher.ts:43–129` — per-slug map + trailing-edge debounce.

**Debounce pattern to copy** (`file-watcher.ts:88–116`):
```ts
interface WatcherEntry {
  watcher: FSWatcher;
  pendingTimer: NodeJS.Timeout | null;
  latestPath: string | null;
}
const fire = (): void => {
  entry.pendingTimer = null;
  // ... do the write/broadcast
};
const onAny = (eventPath: string): void => {
  entry.latestPath = eventPath;
  if (entry.pendingTimer) clearTimeout(entry.pendingTimer);
  entry.pendingTimer = setTimeout(fire, DEBOUNCE_MS); // 800ms there → 500ms here
};
```
- Per-slug `Map<string, TranscriptEntry>` mirrors `watchers: Map<string, WatcherEntry>`.
- Atomic write = write `.transcript.json.tmp` then `fs.rename` (already ignored by file-watcher; see `file-watcher.ts:80` ignore regex `\.transcript\.json(\.tmp)?$`). Critical: the `.tmp` and `.transcript.json` are both already excluded from watcher-triggered iframe reload.
- Teardown flush: hook into `app.before-quit` next to `stopAllWatchers()` (`file-watcher.ts:148–157`) — synchronous best-effort.

#### `src/renderer/store/transcript-store.ts` (D-110, D-112)

**Analog:** `src/renderer/store/acp-store.ts` (per-slug bounded log) + `viewer-store.ts` (per-slug typed maps).

**Zustand shape to copy** (`acp-store.ts:43–113`):
```ts
export const useAcpStore = create<AcpStoreState>((set) => ({
  streamLogBySlug: {},
  appendChunk: (p) =>
    set((s) => ({
      streamLogBySlug: {
        ...s.streamLogBySlug,
        [p.slug]: pushBounded(s.streamLogBySlug[p.slug] ?? [], { ... }),
      },
    })),
  // ...
}));
```
- Use the same `xxxBySlug` map convention.
- Bounded list helper `pushBounded` (`acp-store.ts:37–41`) — but for transcripts D-110 says NO truncation in v1; skip the bound or make it very high.

#### `src/main/handoff.ts` (D-111)

No analog — pure string-builder. Returns the structured first user message: `"Resuming deck at output/<slug>/presentation.html. Read it before any edits. Existing artifacts: ..."`. Caller: gallery → workspace open-existing flow (likely a new IPC handler that wraps `sessionAcquire` + `acpSend(slug, handoffMessage)`).

---

### Wave 3 — Tweaks / Export / Keyboard (plans 04-04, 04-05, 04-06)

#### `src/renderer/components/viewer/TweaksToggle.tsx` (D-114, D-115)

**Analog:** `src/renderer/components/workspace/SlidePager.tsx` (postMessage from renderer → iframe).

**postMessage pattern with explicit origin** (`SlidePager.tsx:22–29`):
```tsx
const postNavigate = (direction: 'prev' | 'next' | 'reset'): void => {
  const win = iframeRef.current?.contentWindow;
  if (!win || !currentPort) return;
  win.postMessage(
    { type: 'deck-stage:navigate', direction },
    `http://127.0.0.1:${currentPort}`,  // NEVER wildcard (Pitfall 3)
  );
};
```
- Tweaks toggle posts `{type: '__activate_edit_mode'}` / `{type: '__deactivate_edit_mode'}`.
- Listening for `__edit_mode_available` mirrors `Viewer.tsx:122–136` (origin-pinned message listener):
```tsx
const onMessage = (e: MessageEvent): void => {
  if (e.source !== iframeRef.current.contentWindow) return;
  if (e.origin !== `http://127.0.0.1:${currentPort}`) return;
  // ...
};
```
- Disabled-stub style for "deck does not expose Tweaks" tooltip: `Composer.tsx:289–323` and `ChatHeader.tsx:122–163`.
- Toolbar placement: insert into `ViewerToolbar.tsx:33–62` between `<span style={{flex:1}}/>` and `<SlidePager>` (D-114 sequence).

#### `src/main/tweaks-bridge.ts` + `src/main/editmode-writer.ts` (D-116, D-117)

**Analog:** `src/main/file-watcher.ts:88–116` for the 250ms trailing-edge debounce + `src/main/acp-manager.ts:215–260` for ACP `sendPrompt` invocation.

**Debounce pattern** — same as transcript-store (250ms here vs 800ms / 500ms elsewhere; CONTEXT.md says "do not unify").

**ACP message-send via existing seam** (`acp-manager.ts:215–260`):
```ts
export async function sendPrompt(slug: string, msg: string): Promise<{ ok: boolean }> {
  const rt = runtimes.get(slug);
  // ... noteChunk(entry.activity); transition state
  await request<{ stopReason: string }>(rt, 'session/prompt', {
    sessionId: rt.acpSessionId,
    prompt: [{ type: 'text', text: msg }],
    messageId: `msg-${Date.now()}`,
  });
}
```
- Tweaks-bridge calls `sendPrompt(slug, "user updated tweaks; re-read deck")` on the trailing edge of the debounce — does NOT re-implement the JSON-RPC.
- EDITMODE block markers are `/*EDITMODE-BEGIN*/ ... /*EDITMODE-END*/` (DECK-CLI-10) — preserve markers when merging keys.
- The 800ms file-watcher debounce naturally picks up the file change and reloads the iframe — do NOT manually trigger a reload.

#### `src/renderer/components/viewer/ExportButton.tsx` (D-119)

**Analog:** `Composer.tsx:130–143` (the `acpSend` call).

**Synthetic message send pattern**:
```ts
await window.electronAPI.sessionAcquire(slug);
await window.electronAPI.acpSend(slug, "Export this deck to PPTX. Editable mode preferred; fall back to screenshots mode if needed.");
```

#### `src/main/export-detector.ts` (D-120 detection)

**Analog:** `src/main/acp-manager.ts:438–524` (`handleFrame`) — the existing tap point for ACP `session/update` notifications.

**Tool-result tap pattern to extend** (`acp-manager.ts:455–507`):
```ts
if (frame.method === 'session/update') {
  const update = (frame.params as { update?: { sessionUpdate?: string } } | undefined)?.update;
  const kind = update?.sessionUpdate ?? 'unknown';
  if (kind === 'tool_call_update') {
    const status = (update as { status?: string }).status;
    if (status === 'completed' || status === 'failed' || status === 'cancelled') {
      // ... export-detector: regex on tool args/output for `.pptx` path
    }
  }
}
```
- Recommended: export-detector subscribes to existing acp-chunk fan-out (already enqueued via `pushToRenderer(CHANNELS.acpChunk, ...)` at L543) — do NOT add a second tap inside `handleFrame`. Instead, expose an event emitter from `acp-manager.ts` OR add the detector inline in handleFrame as a small branch. CONTEXT.md `code_context` says "Tap the existing event emitter; do not re-plumb" — so prefer the inline branch + a new IPC channel `export:detected` that `ExportToast.tsx` listens for.

#### `src/renderer/components/viewer/ExportToast.tsx` (D-120 success)

**Analog:** `src/renderer/components/workspace/ReloadFlashChip.tsx` + `Viewer.tsx:104–117` (timed flash window).

**Timed-display pattern** (`Viewer.tsx:104–117`):
```tsx
let flashTimer: ReturnType<typeof setTimeout> | null = null;
const offReload = window.electronAPI.onViewerReload((payload) => {
  if (payload.slug !== slug) return;
  setFlashUntil(Date.now() + 800);
  if (flashTimer) clearTimeout(flashTimer);
  flashTimer = setTimeout(() => setFlashUntil(0), 850);
});
```
- ExportToast listens to `onExportDetected` (new), shows for ~6s, Reveal button calls new IPC `export:reveal` → `shell.showItemInFolder(absPath)` in main.

#### `src/main/ipc.ts` (modify — new channels)

**Pattern for adding channels** (`ipc.ts:85–113, 146–202`):
```ts
export const CHANNELS = {
  // ... existing
  // Phase 4 additions:
  chatStop: 'chat:stop',
  transcriptRead: 'transcript:read',
  transcriptWrite: 'transcript:write',
  exportReveal: 'export:reveal',
  exportDetected: 'export:detected',  // push
  tweaksNotice: 'tweaks:notice',      // push
  tweaksSetKeys: 'tweaks:set-keys',   // push from server-injected bridge → main → here
  keyboardFullscreen: 'keyboard:fullscreen',
} as const;
```
- Mirror declarations in `src/preload/index.ts:75–122` (the `electronAPI` object) — preload is the single source of truth for renderer-facing string literals (preload comment L18–21).
- Renderer payload types live in preload (`AcpChunkPayload`, etc., L23–64) — add `ExportDetectedPayload`, `TweaksSetKeysPayload` there too.

#### `src/renderer/components/chrome/Titlebar.tsx` Cmd+N (D-122) + `src/renderer/lib/keyboard.ts`

**Analog:** `Titlebar.tsx` self — already accepts `onBackToGallery`. Pattern: pass keyboard handler down, OR mount a global key listener inside Titlebar's parent (`App.tsx`).

**Focus-gate pattern (D-121)** — no analog; use `document.activeElement.tagName === 'TEXTAREA' || === 'INPUT'` short-circuit. The viewer iframe focus check uses `document.activeElement === iframeRef.current` (compare `Viewer.tsx:122–136` for iframe ref usage).

#### `src/renderer/store/workspace-store.ts` chatCollapsed extension (Cmd+B, D-122)

**Analog:** `workspace-store.ts` self.
**Add field** following the `setWorkspaceSplit` pattern (L11, L23):
```ts
chatCollapsed: boolean;
toggleChatCollapsed: () => void;
// init: chatCollapsed: false
// action: set((s) => ({ chatCollapsed: !s.chatCollapsed }))
```

#### DEF-01: dedup classifier emits (`acp-classifier.ts` or in-place)

**Source to refactor:** `src/main/acp-manager.ts:657–670`:
```ts
function classifyAndEmitError(
  slug: string, getMainWebContents, stderrTail, exitCode,
  code: 'auth-not-configured' | 'spawn-failed' | 'crash' | 'timeout' | 'crash-loop',
): void {
  pushToRenderer(CHANNELS.acpError, { slug, code, stderrTail, exitCode }, getMainWebContents);
  void logLine('ERROR', `[acp:${slug}]`, `acp:error code=${code} exitCode=${exitCode}`);
}
```
- DEF-01 fix: maintain a `lastEmittedBySlug: Map<string, {code,ts}>` and short-circuit if `code === last.code && now - last.ts < ~250ms`. Mirrors the dedup-by-window pattern used in file-watcher's debounce.

#### DEF-02: clearer teardown log when in-flight tool

**Source to clarify:** `src/main/acp-manager.ts:672–722` (`onTtlExpired` poller). The misleading log is at L676:
```ts
void logLine('INFO', `[acp:${slug}]`, 'TTL expired - wantsShutdown=true (waiting for idle)');
```
- DEF-02 fix: when `!isIdle(e.activity)` (L682), log the SPECIFIC reason on first deferral: `[acp:${slug}] teardown deferred — tool call in flight (id=${activity.activeToolCallId})` — read activity state from `activity-state.ts`.

---

## Shared Patterns

### Per-slug zustand store shape (universal)

**Source:** `src/renderer/store/viewer-store.ts:26–42`, `acp-store.ts:43–113`, `workspace-store.ts:17–57`.
**Apply to:** `transcript-store.ts` (renderer), `keyboard-store.ts` (renderer), any new per-slug state.

```ts
import { create } from 'zustand';
export interface XxxState {
  fooBySlug: Record<string, FooValue>;
  setFoo: (slug: string, value: FooValue) => void;
}
export const useXxxStore = create<XxxState>((set) => ({
  fooBySlug: {},
  setFoo: (slug, value) =>
    set((s) => ({ fooBySlug: { ...s.fooBySlug, [slug]: value } })),
}));
```

### Trailing-edge debounce (3 windows: 800ms / 500ms / 250ms)

**Source:** `src/main/file-watcher.ts:88–116`.
**Apply to:** `transcript-store.ts` (main, 500ms), `editmode-writer.ts` (250ms). Do NOT unify (CONTEXT D-117 + code_context "three different windows; do not unify").

### IPC channel addition (typed registry + preload mirror)

**Source:** `src/main/ipc.ts:85–202` + `src/preload/index.ts:75–122`.
**Apply to:** every new Phase 4 channel. Preload is the renderer-facing source of truth for literals (preload L18–21 comment).

**`registerIpc` deps-injection pattern** (`ipc.ts:122–139`): add new optional fields on `IpcDeps`, fall through to `{ok:false}` if unwired, so the file typechecks alone in any wave.

### Inline-style + var(--token) (universal)

Every workspace component uses `style={{}}` with `var(--ink)`, `var(--rule)`, `var(--accent-deep)`, etc., from `src/renderer/theme.css`. No CSS modules. No tailwind utility classes in `*.tsx` (theme.css is CSS-first, D-08).

### Disabled-stub pattern (D-93 / D-95)

**Source:** `Composer.tsx:289–323`, `ChatHeader.tsx:122–163`.
**Apply to:** Tweaks toggle when bridge missing (D-114), Cmd+, settings flash (D-122 / no-op tooltip).
```tsx
<button type="button" disabled title="Coming in a later phase"
  style={{ ..., opacity: 0.6, cursor: 'not-allowed' }}>
```

### postMessage origin-pinning (Pitfall 3)

**Source:** `Viewer.tsx:122–136` (receive), `SlidePager.tsx:22–29` (send).
**Apply to:** `TweaksToggle.tsx` and any new iframe ↔ renderer communication. NEVER use `'*'` for targetOrigin from renderer→iframe; ALWAYS verify `e.source` AND `e.origin` on receive.

### ACP `session/cancel` for Stop (D-106)

**Source:** `acp-manager.ts:702–706` (already used during TTL teardown):
```ts
rt.bridge.send({
  jsonrpc: '2.0',
  method: 'session/cancel',
  params: { sessionId: rt.acpSessionId },
} as RpcEnvelope);
```
**Apply to:** new `chat:stop` IPC handler. Reuse the bridge.send + envelope shape — do NOT re-implement.

### Status-store read pattern

**Source:** `ChatHeader.tsx:30–36`, `Viewer.tsx:40–42`:
```ts
const sessionState = useSessionStatusStore((s) =>
  slug ? s.sessionStateBySlug[slug] : undefined,
);
```
**Apply to:** Stop button visibility in `Composer.tsx`, Tweaks toggle availability gating.

---

## No Analog Found

| File | Role | Reason | Fallback |
|---|---|---|---|
| `src/renderer/lib/markdown.ts` | renderer-lib | First markdown renderer in the codebase (P3 added the dep, no usage yet found in grep) | Use `markdown-it` README config (RESEARCH.md) |
| `src/renderer/lib/keyboard.ts` | renderer-lib | First focus-aware keyboard dispatcher in repo | RESEARCH.md guidance |
| `src/main/handoff.ts` | main-process module | Pure string-builder; no prior open-existing flow | RESEARCH.md handoff phrasing (D-111 verbatim) |

---

## Plan-Boundary Summary (for the planner)

**Wave 1 — plans 04-01 + 04-02 (chat surfaces):**
- `Chat.tsx`, `turns/*`, `tools/*`, `markdown.ts` (04-01)
- `Composer.tsx` Stop, `JumpToLatestPill.tsx`, `CopyMessageButton.tsx`, click-to-jump-slide hook in tool cards (04-02)
- New IPC: `chat:stop`
- Preserve: light-glass surface, ChatHeader status dot, per-slug entries map, ACP subscription effect.

**Wave 2 — plan 04-03 (transcript + open-existing):**
- `src/main/transcript-store.ts`, `src/renderer/store/transcript-store.ts`, `src/main/handoff.ts`, gallery → workspace open-flow wiring.
- New IPC: `transcript:read`, `transcript:write`.
- Preserve: file-watcher ignore regex `\.transcript\.json(\.tmp)?$` (already in place at `file-watcher.ts:80`).

**Wave 3 — plans 04-04 + 04-05 + 04-06 (Tweaks / Export / Keyboard + DEF-01/02):**
- 04-04 Tweaks: `TweaksToggle.tsx`, `src/main/editmode-writer.ts`, `src/main/tweaks-bridge.ts`, `ViewerToolbar.tsx` insertion, transcript-store extension for system rows. New IPC: `tweaks:notice`, `tweaks:set-keys`.
- 04-05 Export: `ExportButton.tsx`, `ExportToast.tsx`, `src/main/export-detector.ts`. New IPC: `export:detected` (push), `export:reveal` (invoke → `shell.showItemInFolder`).
- 04-06 Keyboard + defects: `src/renderer/lib/keyboard.ts`, `keyboard-store.ts`, `workspace-store.ts` `chatCollapsed`, `Titlebar.tsx` Cmd+N, `acp-classifier.ts` dedup (or in-place edit at `acp-manager.ts:657`), `session-teardown.ts` log clarity (or in-place edit at `acp-manager.ts:676`). New IPC: `keyboard:fullscreen`.

---

*Pattern map drafted: 2026-04-28*
*Files scanned: 13 source files across `src/main`, `src/renderer`, `src/preload`*
*Analog search scope: `/Users/onlypaul/Workspace/claude-pptx-design/src/**`*
