---
phase: 03-end-to-end-path
plan: 08
type: execute
wave: 3
depends_on: ["03-01", "03-03", "03-06", "03-07"]
files_modified:
  - src/renderer/components/workspace/WorkspaceView.tsx
  - src/renderer/components/workspace/Splitter.tsx
  - src/renderer/components/workspace/Composer.tsx
  - src/renderer/components/workspace/Chat.tsx
  - src/renderer/components/workspace/Viewer.tsx
  - src/renderer/store/workspace-store.ts
  - src/renderer/App.tsx
  - src/main/index.ts
  - src/main/viewer-probe.ts
  - src/renderer/theme.css
autonomous: false
requirements: [WORKSPACE-01, WORKSPACE-03, NEW-01, NEW-02, COMPOSER-01, COMPOSER-02, VIEWER-03, VIEWER-04, SESSION-03]
tags: [workspace, composer, chat, viewer, splitter, slug-generation, state-machine]

must_haves:
  truths:
    - "WorkspaceView renders a 2-pane split (chat left, viewer right) with a draggable Splitter clamped to chat≥320px / viewer≥640px (D-63, WORKSPACE-01)"
    - "Splitter ratio defaults to 0.38; live-updates while dragging; commits to userData/config.json via app:set-workspace-split on mouseup (D-63)"
    - "Composer renders textarea + Send button + COMPOSER-01 live preview line below (`→ /deck …` or `→ /deck --use-speak-notes …`) + COMPOSER-02 speaker-notes toggle defaulting OFF (D-64, COMPOSER-01, COMPOSER-02)"
    - "Composer placeholder is 'What do you want to present?' on first message of a fresh deck (NEW-01); 'Reply to the agent…' on subsequent messages"
    - "First send for a fresh deck: generate slug client-side as YYYY-MM-DD-{first-3-significant-words}, collision-handle by appending -2/-3, call session:acquire(slug) then acp:send(slug, '/deck [--use-speak-notes ]<prompt>') (D-68, NEW-02)"
    - "Subsequent sends in the same session = raw text via acp:send (no /deck prefix)"
    - "Chat pane subscribes to onAcpChunk + onAcpError + onAcpCrash; renders user-message bubbles (right-align, --accent-soft), assistant text (left-align plain text, no markdown), tool-call indicators (`⚙ Running tool: {name}` mono 12); auto-scrolls to bottom on every new chunk; NO markdown, NO copy, NO stop button (D-64 — deliberate scope deviation noted in summary)"
    - "Viewer state machine = EMPTY → MOUNTED → ERROR with transitions per D-66 (VIEWER-03, VIEWER-04)"
    - "EMPTY state shows 'Generating your deck…' (default) or 'Spawning agent…' when sessionStatusStore reports state==='SPAWNING' (D-66, SESSION-03)"
    - "Viewer probe is performed via new IPC viewer:probe(slug) (HTTP HEAD on http://127.0.0.1:PORT/<slug>/presentation.html with 2s timeout) before iframe mount; first 200 → MOUNTED; non-200 → ERROR (D-65)"
    - "On every viewer:reload push event, re-fire viewer:probe; first 200 transitions EMPTY → MOUNTED (D-66)"
    - "After iframe mount, a 5s onload-watchdog setTimeout fires; cleared on iframe onLoad; if it fires first, transition MOUNTED → ERROR (D-65)"
    - "ERROR state shows heading 'Couldn't load the deck.', failing path in --err mono 12, 'Reload' button → re-probe → EMPTY"
    - "DO NOT modify assets/viewer.html or assets/deck-stage.js (Phase 2 D-46)"
    - "Phase-3 chat pane is intentionally below design/components/chat.jsx fidelity; CHAT-01..04 are Phase 4 (D-64 — DOCUMENTED scope deviation)"
  artifacts:
    - path: "src/renderer/components/workspace/WorkspaceView.tsx"
      provides: "Container — 2-pane split with Splitter + Composer + Chat + Viewer"
      exports: ["WorkspaceView"]
    - path: "src/renderer/components/workspace/Splitter.tsx"
      provides: "Draggable handle with min-width clamps + commit on mouseup"
      exports: ["Splitter"]
    - path: "src/renderer/components/workspace/Composer.tsx"
      provides: "Textarea + Send + live preview + speaker-notes toggle + slug generation + first-message /deck wrapping"
      exports: ["Composer"]
    - path: "src/renderer/components/workspace/Chat.tsx"
      provides: "Minimal stream — user bubbles, assistant text, tool-call indicators, auto-scroll"
      exports: ["Chat"]
    - path: "src/renderer/components/workspace/Viewer.tsx"
      provides: "EMPTY → MOUNTED → ERROR state machine with probe + onload watchdog"
      exports: ["Viewer"]
    - path: "src/renderer/store/workspace-store.ts"
      provides: "Per-slug Zustand: workspaceSplit, isFirstMessage, lastSentByVal, viewer state"
      exports: ["useWorkspaceStore"]
    - path: "src/main/viewer-probe.ts"
      provides: "HTTP HEAD probe with 2s timeout for viewerProbe IPC"
      exports: ["probeViewer"]
  key_links:
    - from: "src/renderer/components/workspace/Composer.tsx"
      to: "window.electronAPI.sessionAcquire + acpSend"
      via: "acquire(slug) then send /deck wrapper for first msg"
      pattern: "sessionAcquire\\(.*\\).*acpSend"
    - from: "src/renderer/components/workspace/Viewer.tsx"
      to: "window.electronAPI.viewerProbe"
      via: "probe before mount + on every viewer:reload"
      pattern: "viewerProbe\\("
    - from: "src/main/index.ts viewerProbe handler"
      to: "src/main/viewer-probe.ts probeViewer"
      via: "delegates HTTP HEAD with 2s timeout"
      pattern: "probeViewer\\("
    - from: "src/renderer/components/workspace/Splitter.tsx"
      to: "window.electronAPI.appSetWorkspaceSplit"
      via: "commits ratio on mouseup"
      pattern: "appSetWorkspaceSplit"
---

<objective>
Build the workspace surface: 2-pane split (chat left, viewer right) with persisted ratio, a Composer that handles first-message /deck wrapping with client-side slug generation, a minimal Chat stream, and a Viewer with the EMPTY → MOUNTED → ERROR state machine. Adds the main-side `viewer:probe` HTTP HEAD handler. Replaces Plan 06's workspace placeholder. End-to-end this plan delivers the round-trip the entire phase is named after: user clicks Create new in gallery → composer → submit → workspace appears with viewer EMPTY → deck file lands → viewer MOUNTED.

Purpose: WORKSPACE-01 (split layout), WORKSPACE-03 (viewer pane embeds deck per assets/viewer.html contract — but per Phase 2 D-46 we mount presentation.html directly, NOT through viewer.html), NEW-01 (placeholder), NEW-02 (first message → /deck), COMPOSER-01 (live preview), COMPOSER-02 (speaker-notes toggle), VIEWER-03 (empty/loading state), VIEWER-04 (iframe error state with reload), SESSION-03 (cold-start indicator layered on EMPTY).

**Scope deviation (D-64):** Phase-3 chat is intentionally minimal compared to design/components/chat.jsx. CHAT-01..04 (markdown, code blocks, tool-call cards, copy-on-hover, stop button, auto-scroll-pause) are Phase 4. This plan documents the deviation in summary so the verifier accepts.
Output: 5 new components + 1 new store + 1 new main module + viewerProbe IPC wiring; full end-to-end round-trip path.
</objective>

<execution_context>
@/Users/onlypaul/Workspace/claude-pptx-design/.claude/get-shit-done/workflows/execute-plan.md
@/Users/onlypaul/Workspace/claude-pptx-design/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/phases/03-end-to-end-path/03-CONTEXT.md
@.planning/phases/03-end-to-end-path/03-UI-SPEC.md
@.planning/phases/03-end-to-end-path/03-PATTERNS.md
@.planning/phases/02-transport-backbone/02-CONTEXT.md
@CLAUDE.md
@src/main/index.ts
@src/main/ipc.ts
@src/main/http-server.ts
@src/preload/index.ts
@src/renderer/App.tsx
@src/renderer/store/app-shell.ts
@src/renderer/store/session-status-store.ts
@src/renderer/store/viewer-store.ts
@src/renderer/store/acp-store.ts
@design/components/composer.jsx
@design/components/workspace.jsx

<interfaces>
<!-- Available after Plans 01-07. -->

From window.electronAPI (Plan 03 + Plan 06 + Plan 07):
```typescript
acpSend(slug, msg) → Promise<{ ok }>
sessionAcquire(slug) → Promise<{ ok }>
viewerProbe(slug) → Promise<{ ok, status, path }>
appGetWorkspaceSplit() → Promise<number>
appSetWorkspaceSplit(ratio) → Promise<{ ok }>
onAcpChunk(cb) → unsub  // payload: { slug, kind, data }
onAcpError(cb) → unsub
onAcpCrash(cb) → unsub
onViewerReload(cb) → unsub  // payload: { slug, path, ts }
onSessionStatus(cb) → unsub
serverGetPort() → Promise<number>
```

From src/renderer/store/app-shell.ts (Plan 06):
```typescript
useAppShellStore: { view, activeSlug, setActiveSlug, openWorkspaceForSlug, goToGallery };
```

From src/renderer/store/session-status-store.ts (Plan 06):
```typescript
useSessionStatusStore: { stateBySlug: Record<string, SessionState>, getState };
```

From src/renderer/store/viewer-store.ts (Phase 2):
```typescript
useViewerStore: { currentPort, slideIndexBySlug, setSlideIndex };
```

From src/renderer/store/acp-store.ts (Phase 2):
```typescript
useAcpStore: { streamLogBySlug, appendChunk(p), appendErr(p), appendCrash(p) };
// streamLogBySlug entries: { ts, kind, slug, text }
// kinds we need to recognize: 'user_message', 'agent_text', 'tool_call', 'crash', 'error'
// (Plan 08 may need to extend the schema slightly — see Task 4 below.)
```

UI-SPEC required strings (verbatim):
- Composer placeholders: NEW-01 first → "What do you want to present?"; subsequent → "Reply to the agent…"
- Speaker-notes toggle label: "Include speaker notes"
- Send button: "Send"
- Live preview: `→ /deck {prompt}` or `→ /deck --use-speak-notes {prompt}`
- Tool-call: "Running tool: {ToolName}" / "Tool: {ToolName} — completed", glyph "⚙ "
- Viewer EMPTY (default): "Generating your deck…"
- Viewer EMPTY (cold-start): "Spawning agent…"
- Viewer ERROR: heading "Couldn't load the deck.", path mono+`--err`, action "Reload"
- Composer slug-collision rare error: "A deck with this name exists. Try a slightly different prompt."
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <name>Task 1: Implement viewer-probe.ts (main) + wire viewerProbe handler in index.ts (D-65)</name>
  <files>src/main/viewer-probe.ts, src/main/index.ts</files>

  <read_first>
    - src/main/http-server.ts (Phase 2 — confirms 127.0.0.1 binding + path-traversal guard regex)
    - src/main/index.ts (Plan 06 output — current IpcDeps wiring; viewerProbe is intentionally not yet wired)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-65
    - .planning/phases/02-transport-backbone/02-CONTEXT.md D-38 (slug regex: `^[a-z0-9-]+$` is the recommended Phase-2 path safety pattern; verify by reading the actual regex used in http-server.ts)
  </read_first>

  <action>
    **1. Create `src/main/viewer-probe.ts`:**
    ```typescript
    // src/main/viewer-probe.ts
    //
    // D-65: HTTP HEAD probe before iframe mount + reload event. 2s timeout.
    // Reuses Phase-2 localhost-only HTTP server (127.0.0.1:PORT).

    import { request as httpRequest } from 'node:http';
    import { logLine } from './log-sink';

    const PROBE_TIMEOUT_MS = 2000;

    /** Slug safety regex — same shape as Phase-2 D-38 path-traversal guard. */
    const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

    export interface ProbeResult {
      ok: boolean;
      status: number;
      path: string;
    }

    export function probeViewer(port: number, slug: string): Promise<ProbeResult> {
      const relativePath = `/${slug}/presentation.html`;
      // Defense-in-depth slug validation; HTTP server's own guard is the ultimate enforcer.
      if (!SLUG_RE.test(slug)) {
        void logLine('WARN', '[viewer:probe]', `rejected invalid slug: ${slug}`);
        return Promise.resolve({ ok: false, status: 0, path: relativePath });
      }
      return new Promise<ProbeResult>((resolve) => {
        let settled = false;
        const req = httpRequest({
          host: '127.0.0.1',
          port,
          path: relativePath,
          method: 'HEAD',
          timeout: PROBE_TIMEOUT_MS,
        }, (res) => {
          if (settled) return;
          settled = true;
          const status = res.statusCode ?? 0;
          // Drain any incoming bytes to release the socket.
          res.resume();
          resolve({ ok: status === 200, status, path: relativePath });
        });
        req.on('timeout', () => {
          if (settled) return;
          settled = true;
          req.destroy();
          void logLine('WARN', '[viewer:probe]', `timeout slug=${slug}`);
          resolve({ ok: false, status: 0, path: relativePath });
        });
        req.on('error', (err) => {
          if (settled) return;
          settled = true;
          void logLine('INFO', '[viewer:probe]', `error slug=${slug}: ${String(err)}`);
          resolve({ ok: false, status: 0, path: relativePath });
        });
        req.end();
      });
    }
    ```

    **2. Wire into `src/main/index.ts`** — add to the `registerIpc({ ... })` call (replace the comment in Plan 06 saying "Plan 08 will provide the implementation"):
    ```typescript
    import { probeViewer } from './viewer-probe';
    // ...
    viewerProbe: async (slug: string) => probeViewer(port, slug),
    ```
    `port` is the localhost server port already in scope from Phase 2's wiring.

    **3. Confirm channel naming alignment:** Plan 03 declared `CHANNELS.viewerProbe = 'viewer:probe'`; Plan 03 preload exposed `viewerProbe: (slug) => ipcRenderer.invoke('viewer:probe', slug)`. Task 1 here completes the round-trip: handler implementation now exists.
  </action>

  <acceptance_criteria>
    - File `src/main/viewer-probe.ts` exists, exports `probeViewer`
    - `rtk grep -c "PROBE_TIMEOUT_MS = 2000" src/main/viewer-probe.ts` returns 1
    - `rtk grep -c "method: 'HEAD'" src/main/viewer-probe.ts` returns 1
    - `rtk grep -c "host: '127.0.0.1'" src/main/viewer-probe.ts` returns 1
    - `rtk grep -c "SLUG_RE\\|/\\^\\[a-z0-9\\]" src/main/viewer-probe.ts` returns ≥ 1
    - `rtk grep -c "if (!SLUG_RE.test(slug))" src/main/viewer-probe.ts` returns ≥ 1
    - `rtk grep -c "import { probeViewer } from './viewer-probe'" src/main/index.ts` returns 1
    - `rtk grep -c "viewerProbe: async (slug: string) => probeViewer" src/main/index.ts` returns 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>viewer-probe.ts performs HTTP HEAD on localhost with 2s timeout and slug validation; index.ts wires the handler; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 2: workspace-store.ts + Splitter.tsx (D-63, WORKSPACE-01)</name>
  <files>src/renderer/store/workspace-store.ts, src/renderer/components/workspace/Splitter.tsx</files>

  <read_first>
    - src/renderer/store/viewer-store.ts (Zustand 5 shape analog)
    - src/renderer/store/app-shell.ts (Plan 06 — to read activeSlug)
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §"Spacing Scale" §"Interaction Contracts" (splitter rules), §Color (--rule-strong, --accent-edge for hover)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-63 (default 0.38, range 0.20-0.70, min chat 320 / viewer 640, persist via app:set-workspace-split on mouseup)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/components/workspace/Splitter.tsx" (no analog — new pattern)
  </read_first>

  <action>
    **1. Create `src/renderer/store/workspace-store.ts`:**
    ```typescript
    import { create } from 'zustand';

    export type ViewerStateName = 'EMPTY' | 'MOUNTED' | 'ERROR';

    export interface WorkspaceState {
      // Splitter
      workspaceSplit: number; // 0.20–0.70

      // Per-slug session metadata
      isFirstMessageBySlug: Record<string, boolean>; // true for fresh deck before NEW-02 sent
      includesSpeakerNotesBySlug: Record<string, boolean>; // composer toggle persistence per slug

      // Viewer state
      viewerStateBySlug: Record<string, ViewerStateName>;
      viewerLastErrorPathBySlug: Record<string, string>;

      // Mutators
      setWorkspaceSplit: (ratio: number) => void;
      setIsFirstMessage: (slug: string, isFirst: boolean) => void;
      setSpeakerNotes: (slug: string, on: boolean) => void;
      setViewerState: (slug: string, state: ViewerStateName, errorPath?: string) => void;
    }

    export const useWorkspaceStore = create<WorkspaceState>((set) => ({
      workspaceSplit: 0.38,
      isFirstMessageBySlug: {},
      includesSpeakerNotesBySlug: {},
      viewerStateBySlug: {},
      viewerLastErrorPathBySlug: {},

      setWorkspaceSplit: (ratio) => set({ workspaceSplit: ratio }),
      setIsFirstMessage: (slug, isFirst) =>
        set((s) => ({ isFirstMessageBySlug: { ...s.isFirstMessageBySlug, [slug]: isFirst } })),
      setSpeakerNotes: (slug, on) =>
        set((s) => ({ includesSpeakerNotesBySlug: { ...s.includesSpeakerNotesBySlug, [slug]: on } })),
      setViewerState: (slug, state, errorPath) =>
        set((s) => ({
          viewerStateBySlug: { ...s.viewerStateBySlug, [slug]: state },
          viewerLastErrorPathBySlug:
            errorPath !== undefined
              ? { ...s.viewerLastErrorPathBySlug, [slug]: errorPath }
              : s.viewerLastErrorPathBySlug,
        })),
    }));
    ```

    **2. Create `src/renderer/components/workspace/Splitter.tsx`:**
    ```typescript
    import { useCallback, useEffect, useRef } from 'react';
    import type { ReactElement } from 'react';
    import { useWorkspaceStore } from '../../store/workspace-store';

    interface SplitterProps {
      containerWidth: number; // current pixel width of the workspace pane container
    }

    const MIN_CHAT_PX = 320;
    const MIN_VIEWER_PX = 640;
    const RATIO_MIN = 0.20;
    const RATIO_MAX = 0.70;

    export function Splitter({ containerWidth }: SplitterProps): ReactElement {
      const ratio = useWorkspaceStore((s) => s.workspaceSplit);
      const setRatio = useWorkspaceStore((s) => s.setWorkspaceSplit);
      const draggingRef = useRef<boolean>(false);
      const lastCommittedRef = useRef<number>(ratio);

      const clampRatio = useCallback((proposed: number): number => {
        if (containerWidth <= 0) return Math.max(RATIO_MIN, Math.min(RATIO_MAX, proposed));
        const minByChat = MIN_CHAT_PX / containerWidth;
        const maxByViewer = (containerWidth - MIN_VIEWER_PX) / containerWidth;
        const lo = Math.max(RATIO_MIN, minByChat);
        const hi = Math.min(RATIO_MAX, maxByViewer);
        return Math.max(lo, Math.min(hi, proposed));
      }, [containerWidth]);

      const onMouseMove = useCallback((e: MouseEvent) => {
        if (!draggingRef.current) return;
        const proposed = e.clientX / containerWidth;
        setRatio(clampRatio(proposed));
      }, [containerWidth, clampRatio, setRatio]);

      const onMouseUp = useCallback(() => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        // Commit only if changed; avoid spurious IPC writes.
        const finalRatio = useWorkspaceStore.getState().workspaceSplit;
        if (Math.abs(finalRatio - lastCommittedRef.current) > 0.001) {
          void window.electronAPI.appSetWorkspaceSplit(finalRatio).then(() => {
            lastCommittedRef.current = finalRatio;
          });
        }
      }, [onMouseMove]);

      const onMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        draggingRef.current = true;
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
      }, [onMouseMove, onMouseUp]);

      // Keyboard support — focusable; ←/→ adjust by 8px equivalent
      const onKeyDown = (e: React.KeyboardEvent): void => {
        const step = 8 / containerWidth;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setRatio(clampRatio(ratio - step));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setRatio(clampRatio(ratio + step));
        } else {
          return;
        }
        // Commit on key release implicitly: persist immediately for keyboard adjustments.
        void window.electronAPI.appSetWorkspaceSplit(useWorkspaceStore.getState().workspaceSplit);
      };

      // Cleanup if unmounted mid-drag
      useEffect(() => {
        return () => {
          document.removeEventListener('mousemove', onMouseMove);
          document.removeEventListener('mouseup', onMouseUp);
          document.body.style.cursor = '';
          document.body.style.userSelect = '';
        };
      }, [onMouseMove, onMouseUp]);

      return (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-valuenow={Math.round(ratio * 100)}
          aria-valuemin={RATIO_MIN * 100}
          aria-valuemax={RATIO_MAX * 100}
          tabIndex={0}
          onMouseDown={onMouseDown}
          onKeyDown={onKeyDown}
          style={{
            // 8px hit area, 4px visible bar in the middle
            width: 8,
            cursor: 'col-resize',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'stretch',
            background: 'transparent',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              width: 4,
              background: 'var(--rule-strong)',
              transition: 'background 200ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'var(--accent-edge)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'var(--rule-strong)';
            }}
          />
        </div>
      );
    }
    ```

    **Notes:**
    - WorkspaceView (Task 5) computes `containerWidth` via a `ResizeObserver` and passes it to Splitter so the clamp math is correct on window resize.
    - On mount, WorkspaceView calls `window.electronAPI.appGetWorkspaceSplit().then((r) => setWorkspaceSplit(r))` to hydrate from disk; that wiring lives in Task 5.
    - Drag commits on mouseup (D-63); keyboard arrow commits per step (acceptable variation — the user expects keyboard to feel snappy).
  </action>

  <acceptance_criteria>
    - File `src/renderer/store/workspace-store.ts` exists, exports `useWorkspaceStore`
    - `rtk grep -c "ViewerStateName = 'EMPTY' | 'MOUNTED' | 'ERROR'" src/renderer/store/workspace-store.ts` returns 1
    - `rtk grep -c "isFirstMessageBySlug\\|includesSpeakerNotesBySlug\\|viewerStateBySlug" src/renderer/store/workspace-store.ts` returns ≥ 6
    - File `src/renderer/components/workspace/Splitter.tsx` exists, exports `Splitter`
    - `rtk grep -c "MIN_CHAT_PX = 320" src/renderer/components/workspace/Splitter.tsx` returns 1
    - `rtk grep -c "MIN_VIEWER_PX = 640" src/renderer/components/workspace/Splitter.tsx` returns 1
    - `rtk grep -c "RATIO_MIN = 0.20\\|RATIO_MAX = 0.70" src/renderer/components/workspace/Splitter.tsx` returns ≥ 2
    - `rtk grep -c "appSetWorkspaceSplit" src/renderer/components/workspace/Splitter.tsx` returns ≥ 2 (mouseup commit + keyboard commit)
    - `rtk grep -c "role=\"separator\"" src/renderer/components/workspace/Splitter.tsx` returns 1
    - `rtk grep -c "aria-orientation=\"vertical\"\\|aria-valuenow" src/renderer/components/workspace/Splitter.tsx` returns ≥ 2
    - `rtk grep -c "ArrowLeft\\|ArrowRight" src/renderer/components/workspace/Splitter.tsx` returns ≥ 2 (keyboard support)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>workspace-store has the slug-keyed state slices + ratio; Splitter clamps with both pixel mins and ratio bounds, supports mouse drag + keyboard arrows, persists via IPC; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 3: Composer.tsx — slug generation, /deck wrapping, COMPOSER-01/02 (D-64, D-68, NEW-01..02, COMPOSER-01..02)</name>
  <files>src/renderer/components/workspace/Composer.tsx</files>

  <read_first>
    - src/renderer/store/workspace-store.ts (Task 2 output)
    - src/renderer/store/app-shell.ts (Plan 06)
    - design/components/composer.jsx (visual reference; submit-with-Enter handler shape)
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §Typography §Color §"Interaction Contracts" (Enter sends; Shift+Enter newline; disable when empty), §Copywriting (placeholders, button labels, live preview format, slug-collision error)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-64, D-68 (slug generation + collision handling)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/components/workspace/Composer.tsx"
  </read_first>

  <action>
    Create `src/renderer/components/workspace/Composer.tsx`:

    ```typescript
    import { useEffect, useMemo, useRef, useState } from 'react';
    import type { ReactElement, KeyboardEvent } from 'react';
    import { useAppShellStore } from '../../store/app-shell';
    import { useWorkspaceStore } from '../../store/workspace-store';

    // Stop-words filtered out of slug generation per D-68 ("first 3 SIGNIFICANT words").
    const STOP_WORDS = new Set([
      'a', 'an', 'the', 'about', 'for', 'with', 'on', 'in', 'to', 'of', 'and', 'or',
      'is', 'are', 'be', 'as', 'at', 'by', 'from', 'into', 'this', 'that',
    ]);

    function todayStamp(): string {
      const d = new Date();
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }

    function significantWords(prompt: string): string[] {
      return prompt
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 0 && !STOP_WORDS.has(w))
        .slice(0, 3);
    }

    /**
     * Generate a base slug from prompt; caller resolves collisions by appending -2/-3.
     * D-68: YYYY-MM-DD-{first-3-significant-words}.
     */
    export function generateBaseSlug(prompt: string): string {
      const words = significantWords(prompt);
      const tail = words.length > 0 ? words.join('-') : 'untitled';
      return `${todayStamp()}-${tail}`;
    }

    /**
     * Resolve slug against the current gallery's known slugs to avoid collisions.
     * Phase 3 collision check is best-effort — the gallery list is a recent snapshot,
     * not an authoritative lock. Plan 04+ main side enforces uniqueness at acquire time.
     */
    async function resolveUniqueSlug(prompt: string): Promise<string | null> {
      const base = generateBaseSlug(prompt);
      const decks = await window.electronAPI.galleryList();
      const existing = new Set(decks.map((d) => d.slug));
      if (!existing.has(base)) return base;
      for (let i = 2; i <= 50; i++) {
        const candidate = `${base}-${i}`;
        if (!existing.has(candidate)) return candidate;
      }
      return null; // collision storm — surface error
    }

    export function Composer(): ReactElement {
      const activeSlug = useAppShellStore((s) => s.activeSlug);
      const setActiveSlug = useAppShellStore((s) => s.setActiveSlug);

      // Use a fallback slug key for the "no slug yet" state when activeSlug is null.
      const slugKey = activeSlug ?? '__NEW__';
      const isFirstMessage = useWorkspaceStore((s) => s.isFirstMessageBySlug[slugKey] ?? activeSlug === null);
      const setIsFirstMessage = useWorkspaceStore((s) => s.setIsFirstMessage);
      const speakerNotesOn = useWorkspaceStore((s) => s.includesSpeakerNotesBySlug[slugKey] ?? false);
      const setSpeakerNotes = useWorkspaceStore((s) => s.setSpeakerNotes);

      const [text, setText] = useState('');
      const [error, setError] = useState<string | null>(null);
      const [busy, setBusy] = useState(false);
      const taRef = useRef<HTMLTextAreaElement | null>(null);

      const placeholder = isFirstMessage ? 'What do you want to present?' : 'Reply to the agent…';

      const preview = useMemo(() => {
        const trimmed = text.trim();
        if (!trimmed) return null;
        if (!isFirstMessage) return null; // /deck only applies to NEW-02 first message
        return `→ /deck ${speakerNotesOn ? '--use-speak-notes ' : ''}${trimmed}`;
      }, [text, isFirstMessage, speakerNotesOn]);

      const submit = async (): Promise<void> => {
        const prompt = text.trim();
        if (!prompt || busy) return;
        setError(null);
        setBusy(true);
        try {
          if (isFirstMessage) {
            // D-68: resolve unique slug, acquire session, send /deck wrapped
            const slug = await resolveUniqueSlug(prompt);
            if (slug === null) {
              setError('A deck with this name exists. Try a slightly different prompt.');
              return;
            }
            const acquired = await window.electronAPI.sessionAcquire(slug);
            if (!acquired.ok) {
              setError('Could not start a session. See logs.');
              return;
            }
            const message = `/deck ${speakerNotesOn ? '--use-speak-notes ' : ''}${prompt}`;
            const sent = await window.electronAPI.acpSend(slug, message);
            if (!sent.ok) {
              setError('Send failed. See logs.');
              return;
            }
            setActiveSlug(slug);
            setIsFirstMessage(slug, false);
          } else {
            if (activeSlug === null) {
              setError('No active session.');
              return;
            }
            const sent = await window.electronAPI.acpSend(activeSlug, prompt);
            if (!sent.ok) {
              setError('Send failed. See logs.');
              return;
            }
          }
          setText('');
        } finally {
          setBusy(false);
        }
      };

      const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
        if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          void submit();
        }
      };

      const canSubmit = text.trim().length > 0 && !busy;

      return (
        <div
          style={{
            borderTop: '1px solid var(--rule)',
            background: 'var(--paper)',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {error && (
            <div role="alert" style={{ font: '400 12px var(--mono-font)', color: 'var(--err)' }}>
              {error}
            </div>
          )}
          <textarea
            ref={taRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            rows={3}
            style={{
              font: '400 14px var(--sans-font)',
              lineHeight: 1.5,
              color: 'var(--ink)',
              background: 'var(--paper)',
              border: '1px solid var(--rule)',
              borderRadius: 8,
              padding: '12px 14px',
              outline: 'none',
              resize: 'vertical',
            }}
            onFocus={(e) => {
              (e.currentTarget as HTMLElement).style.boxShadow = '0 0 0 2px var(--accent-edge)';
            }}
            onBlur={(e) => {
              (e.currentTarget as HTMLElement).style.boxShadow = 'none';
            }}
          />
          {preview && (
            <div
              aria-live="polite"
              style={{ font: '400 12px var(--mono-font)', color: 'var(--muted)' }}
            >
              {preview}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            {isFirstMessage ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, font: '600 14px var(--sans-font)', color: 'var(--ink)' }}>
                <input
                  type="checkbox"
                  checked={speakerNotesOn}
                  onChange={(e) => setSpeakerNotes(slugKey, e.target.checked)}
                />
                Include speaker notes
              </label>
            ) : (
              <span /> /* reserve flex space */
            )}
            <button
              type="button"
              onClick={() => void submit()}
              disabled={!canSubmit}
              style={{
                font: '600 14px var(--sans-font)',
                color: '#fff',
                background: canSubmit
                  ? 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)'
                  : 'var(--rule-strong)',
                border: 'none',
                borderRadius: 8,
                padding: '10px 24px',
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}
            >
              {busy ? 'Sending…' : 'Send'}
            </button>
          </div>
        </div>
      );
    }
    ```
  </action>

  <acceptance_criteria>
    - File `src/renderer/components/workspace/Composer.tsx` exists, exports `Composer` and `generateBaseSlug`
    - `rtk grep -c "What do you want to present?" src/renderer/components/workspace/Composer.tsx` returns 1 (NEW-01)
    - `rtk grep -c "Reply to the agent" src/renderer/components/workspace/Composer.tsx` returns ≥ 1
    - `rtk grep -c "Include speaker notes" src/renderer/components/workspace/Composer.tsx` returns ≥ 1 (COMPOSER-02 label)
    - `rtk grep -c "→ /deck " src/renderer/components/workspace/Composer.tsx` returns ≥ 1 (COMPOSER-01 preview)
    - `rtk grep -c "/deck.*speakerNotesOn.*--use-speak-notes\\|/deck \\${speakerNotesOn ? '--use-speak-notes '" src/renderer/components/workspace/Composer.tsx` returns ≥ 1
    - `rtk grep -c "sessionAcquire" src/renderer/components/workspace/Composer.tsx` returns ≥ 1
    - `rtk grep -c "acpSend" src/renderer/components/workspace/Composer.tsx` returns ≥ 2
    - `rtk grep -c "STOP_WORDS" src/renderer/components/workspace/Composer.tsx` returns ≥ 2
    - `rtk grep -c "for (let i = 2; i <= 50; i++)" src/renderer/components/workspace/Composer.tsx` returns ≥ 1 (D-68 collision loop)
    - `rtk grep -c "A deck with this name exists" src/renderer/components/workspace/Composer.tsx` returns 1
    - `rtk grep -c "Enter.*shiftKey\\|!e.shiftKey" src/renderer/components/workspace/Composer.tsx` returns ≥ 1 (Enter to send / Shift+Enter newline)
    - `rtk grep -c "aria-live=\"polite\"" src/renderer/components/workspace/Composer.tsx` returns ≥ 1 (preview live region)
    - `rtk grep -c "role=\"alert\"" src/renderer/components/workspace/Composer.tsx` returns ≥ 1 (error region)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>Composer handles fresh-deck and reply flows; generates slug client-side with collision handling; wraps first message in /deck (with optional --use-speak-notes); live preview renders; copy verbatim from UI-SPEC; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 4: Chat.tsx — minimal stream (D-64, deliberate scope deviation)</name>
  <files>src/renderer/components/workspace/Chat.tsx</files>

  <read_first>
    - src/renderer/store/acp-store.ts (Phase 2 — current entry shape and append helpers; check whether kinds need extending)
    - src/renderer/store/app-shell.ts (Plan 06 — activeSlug)
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §Typography (chat user/assistant text 14·400 Inter; tool-call indicator 12·400 mono muted), §Color (--accent-soft for user bubble), §Copywriting (tool-call format)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-64 (deliberate scope deviation — minimal stream)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/components/workspace/Chat.tsx"
  </read_first>

  <action>
    Create `src/renderer/components/workspace/Chat.tsx`:

    ```typescript
    import { useEffect, useRef } from 'react';
    import type { ReactElement } from 'react';
    import { useAcpStore } from '../../store/acp-store';
    import { useAppShellStore } from '../../store/app-shell';

    /**
     * Phase-3 minimal chat — deliberate scope deviation per D-64.
     * NO markdown, NO syntax highlight, NO copy button, NO stop button, NO auto-scroll-pause.
     * CHAT-01..04 are Phase 4. This component renders user-message bubbles, assistant
     * text chunks, and tool-call indicator lines. Auto-scrolls to bottom on every chunk.
     */
    export function Chat(): ReactElement {
      const activeSlug = useAppShellStore((s) => s.activeSlug);
      const log = useAcpStore((s) => (activeSlug ? s.streamLogBySlug[activeSlug] ?? [] : []));
      const ref = useRef<HTMLDivElement | null>(null);

      useEffect(() => {
        if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
      }, [log]);

      return (
        <div
          ref={ref}
          aria-label="Chat transcript"
          aria-live="polite"
          style={{
            flex: 1,
            overflow: 'auto',
            background: 'var(--paper)',
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {log.length === 0 && activeSlug !== null ? (
            <div style={{ font: '400 14px var(--sans-font)', color: 'var(--muted-soft)' }}>
              No messages yet — send a prompt below.
            </div>
          ) : (
            log.map((entry, i) => {
              const key = `${entry.ts}-${i}`;
              // Heuristic kind handling — acp-store currently labels chunks loosely;
              // we map known kinds to visual treatments and fall through to plain assistant text.
              if (entry.kind === 'user_message' || entry.text.startsWith('user:')) {
                return (
                  <div key={key} style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <div
                      style={{
                        font: '400 14px var(--sans-font)',
                        color: 'var(--ink)',
                        background: 'var(--accent-soft)',
                        border: '1px solid var(--accent-edge)',
                        borderRadius: 12,
                        padding: '10px 14px',
                        maxWidth: '80%',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {entry.text.replace(/^user:\s*/, '')}
                    </div>
                  </div>
                );
              }
              if (entry.kind === 'tool_call' || entry.text.startsWith('tool-start') || entry.text.startsWith('tool-result')) {
                // Render single-line indicator
                const isStart = entry.text.startsWith('tool-start');
                const toolName = (entry.text.match(/name['":]?\s*['"]?([A-Za-z0-9_]+)/) ?? [])[1] ?? 'unknown';
                const label = isStart ? `Running tool: ${toolName}` : `Tool: ${toolName} — completed`;
                return (
                  <div
                    key={key}
                    style={{
                      font: '400 12px var(--mono-font)',
                      color: 'var(--muted)',
                      letterSpacing: '0.02em',
                    }}
                  >
                    ⚙ {label}
                  </div>
                );
              }
              if (entry.kind === 'crash' || entry.kind === 'error') {
                return (
                  <div
                    key={key}
                    role="alert"
                    style={{
                      font: '400 14px var(--sans-font)',
                      color: 'var(--err)',
                      borderLeft: '2px solid var(--err)',
                      paddingLeft: 12,
                    }}
                  >
                    {entry.text}
                  </div>
                );
              }
              // Default: assistant text chunk — plaintext render with line breaks preserved.
              return (
                <div
                  key={key}
                  style={{
                    font: '400 14px var(--sans-font)',
                    color: 'var(--ink)',
                    lineHeight: 1.5,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {entry.text}
                </div>
              );
            })
          )}
        </div>
      );
    }
    ```

    **Notes:**
    - The component reads `acp-store` directly. Phase-2 D-44 already wires `appendChunk` to push assistant chunks. The `kind` handling above is heuristic — it dispatches on `kind` field (preferred) or falls back to text-prefix matching for entries the existing acp-store may have written without a strict kind tag.
    - **Plan-08 may need a small extension to acp-store** if assistant vs. user chunks are not clearly distinguished. **If reading reveals that user-sent messages are NOT currently written to acp-store** (Phase 2 only logs assistant streams), add a small extension: in `Composer.tsx submit()`, after a successful `acpSend`, call `useAcpStore.getState().appendChunk({ slug, kind: 'user_message_chunk', data: prompt })` so the user's message appears in the chat. **Verify by reading `src/renderer/store/acp-store.ts` first.** If the store's signature doesn't accept a free-form kind, extend the type to accept `'user_message'` as a valid `kind`. This is an acceptable cross-task touch in the same plan.
    - **DO NOT** introduce markdown rendering, copy buttons, stop buttons, or auto-scroll-pause. D-64 is explicit.
  </action>

  <acceptance_criteria>
    - File `src/renderer/components/workspace/Chat.tsx` exists, exports `Chat`
    - `rtk grep -c "useAcpStore" src/renderer/components/workspace/Chat.tsx` returns ≥ 1
    - `rtk grep -c "var(--accent-soft)" src/renderer/components/workspace/Chat.tsx` returns ≥ 1 (user bubble)
    - `rtk grep -c "Running tool:\\|Tool: " src/renderer/components/workspace/Chat.tsx` returns ≥ 2 (D-64 / UI-SPEC verbatim)
    - `rtk grep -c "⚙ " src/renderer/components/workspace/Chat.tsx` returns ≥ 1 (glyph)
    - `rtk grep -c "var(--mono-font)" src/renderer/components/workspace/Chat.tsx` returns ≥ 1 (tool-call line)
    - `rtk grep -c "scrollTop = ref.current.scrollHeight" src/renderer/components/workspace/Chat.tsx` returns ≥ 1
    - `rtk grep -c "dangerouslySetInnerHTML\\|markdown-it\\|marked\\|hljs\\|shiki" src/renderer/components/workspace/Chat.tsx` returns 0 (D-64 invariant)
    - `rtk grep -c "aria-live=\"polite\"" src/renderer/components/workspace/Chat.tsx` returns ≥ 1
    - `rtk grep -c "whiteSpace: 'pre-wrap'" src/renderer/components/workspace/Chat.tsx` returns ≥ 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>Chat renders user bubbles right-aligned with --accent-soft, assistant text plain, tool-call indicators in mono with ⚙ glyph; auto-scrolls; NO markdown / copy / stop / pause logic per D-64; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 5: Viewer.tsx state machine + WorkspaceView.tsx + App.tsx wiring (D-65, D-66, D-69, VIEWER-03..04, SESSION-03)</name>
  <files>src/renderer/components/workspace/Viewer.tsx, src/renderer/components/workspace/WorkspaceView.tsx, src/renderer/App.tsx</files>

  <read_first>
    - src/renderer/components/workspace/{Splitter,Composer,Chat}.tsx (Tasks 2-4 outputs)
    - src/renderer/store/workspace-store.ts (Task 2 — viewerStateBySlug)
    - src/renderer/store/{viewer-store,session-status-store,app-shell}.ts
    - src/renderer/App.tsx (Plan 06 + Plan 07 — replace workspace placeholder)
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §"Interaction Contracts" (Viewer transitions), §Copywriting (Viewer EMPTY/ERROR copy)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-65, D-66
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/components/workspace/Viewer.tsx (D-65, D-66, VIEWER-03..04, SESSION-03)"
    - .planning/phases/02-transport-backbone/02-CONTEXT.md D-46 (DO NOT modify assets/viewer.html or assets/deck-stage.js)
  </read_first>

  <action>
    **1. Create `src/renderer/components/workspace/Viewer.tsx`:**
    ```typescript
    import { useCallback, useEffect, useRef } from 'react';
    import type { ReactElement } from 'react';
    import { useAppShellStore } from '../../store/app-shell';
    import { useViewerStore } from '../../store/viewer-store';
    import { useWorkspaceStore } from '../../store/workspace-store';
    import { useSessionStatusStore } from '../../store/session-status-store';

    const ONLOAD_WATCHDOG_MS = 5000;

    export function Viewer(): ReactElement {
      const slug = useAppShellStore((s) => s.activeSlug);
      const port = useViewerStore((s) => s.currentPort);
      const sessionState = useSessionStatusStore((s) => (slug ? s.stateBySlug[slug] : undefined));
      const viewerState = useWorkspaceStore((s) => (slug ? s.viewerStateBySlug[slug] : undefined) ?? 'EMPTY');
      const errorPath = useWorkspaceStore((s) => (slug ? s.viewerLastErrorPathBySlug[slug] : undefined));
      const setViewerState = useWorkspaceStore((s) => s.setViewerState);
      const iframeRef = useRef<HTMLIFrameElement | null>(null);
      const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

      const clearWatchdog = useCallback(() => {
        if (watchdogRef.current !== null) {
          clearTimeout(watchdogRef.current);
          watchdogRef.current = null;
        }
      }, []);

      const probeAndMaybeMount = useCallback(async () => {
        if (!slug) return;
        const result = await window.electronAPI.viewerProbe(slug);
        if (result.ok && result.status === 200) {
          setViewerState(slug, 'MOUNTED');
        } else if (viewerState === 'MOUNTED') {
          // Probe-fail post-mount = manual reload pressed against missing file → ERROR
          setViewerState(slug, 'ERROR', result.path);
        }
        // If still EMPTY and probe failed, stay EMPTY — the next viewer:reload will retry.
      }, [slug, viewerState, setViewerState]);

      // Subscribe to viewer:reload pushes
      useEffect(() => {
        if (!slug) return;
        const off = window.electronAPI.onViewerReload((payload) => {
          if (payload.slug !== slug) return;
          if (viewerState === 'EMPTY') {
            void probeAndMaybeMount();
          } else if (viewerState === 'MOUNTED' && iframeRef.current && port !== null) {
            iframeRef.current.src = `http://127.0.0.1:${port}/${encodeURIComponent(slug)}/presentation.html?_=${payload.ts}`;
          }
        });
        return off;
      }, [slug, viewerState, port, probeAndMaybeMount]);

      // On mount and when slug changes, kick an initial probe (handles late-arrival)
      useEffect(() => {
        if (!slug) return;
        // Reset state on slug change
        setViewerState(slug, 'EMPTY');
        void probeAndMaybeMount();
      }, [slug, setViewerState, probeAndMaybeMount]);

      // 5s onload watchdog (D-65) — fires when state transitions to MOUNTED
      useEffect(() => {
        if (viewerState !== 'MOUNTED' || !slug) return;
        clearWatchdog();
        watchdogRef.current = setTimeout(() => {
          // onLoad never fired → ERROR
          setViewerState(slug, 'ERROR', `/${slug}/presentation.html`);
        }, ONLOAD_WATCHDOG_MS);
        return clearWatchdog;
      }, [viewerState, slug, setViewerState, clearWatchdog]);

      const onIframeLoad = (): void => {
        clearWatchdog();
      };

      const onReloadClick = useCallback(() => {
        if (!slug) return;
        setViewerState(slug, 'EMPTY');
        void probeAndMaybeMount();
      }, [slug, setViewerState, probeAndMaybeMount]);

      if (!slug) {
        return (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--paper)', color: 'var(--muted-soft)', font: '400 14px var(--sans-font)' }}>
            Send a prompt to start a deck.
          </div>
        );
      }

      const isSpawning = sessionState === 'SPAWNING';
      const emptyCopy = isSpawning ? 'Spawning agent…' : 'Generating your deck…';

      return (
        <div style={{ flex: 1, position: 'relative', background: 'var(--paper)', overflow: 'hidden' }}>
          {viewerState === 'EMPTY' && (
            <div
              role="status"
              aria-live="polite"
              style={{
                position: 'absolute', inset: 0,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                gap: 16,
                color: 'var(--muted)',
                font: '400 14px var(--sans-font)',
                background: 'var(--paper)',
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  width: 16, height: 16, borderRadius: '50%',
                  border: '1px solid var(--muted)', borderTopColor: 'transparent',
                  animation: 'spin 1s linear infinite',
                }}
              />
              {emptyCopy}
            </div>
          )}
          {viewerState === 'MOUNTED' && port !== null && (
            <iframe
              ref={iframeRef}
              src={`http://127.0.0.1:${port}/${encodeURIComponent(slug)}/presentation.html`}
              onLoad={onIframeLoad}
              title={`Deck ${slug}`}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              style={{
                width: '100%', height: '100%', border: 'none', display: 'block',
                background: 'var(--paper)',
              }}
            />
          )}
          {viewerState === 'ERROR' && (
            <div
              role="alert"
              style={{
                position: 'absolute', inset: 0,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                gap: 16,
                background: 'var(--paper)',
                color: 'var(--ink)',
                padding: 32,
              }}
            >
              <h2 style={{ font: '600 20px var(--display-font)', margin: 0 }}>
                Couldn't load the deck.
              </h2>
              <code style={{ font: '400 12px var(--mono-font)', color: 'var(--err)' }}>
                {errorPath ?? `/${slug}/presentation.html`}
              </code>
              <button
                type="button"
                onClick={onReloadClick}
                style={{
                  font: '600 14px var(--sans-font)',
                  color: '#fff',
                  background: 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
                  border: 'none',
                  borderRadius: 8,
                  padding: '10px 24px',
                  cursor: 'pointer',
                }}
              >
                Reload
              </button>
            </div>
          )}
        </div>
      );
    }
    ```

    **Add `@keyframes spin`** to `src/renderer/theme.css` if not present (Plan 01 may not have included a generic spinner keyframe):
    ```css
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    ```
    Reduced-motion media query already nullifies via Plan 01.

    **2. Create `src/renderer/components/workspace/WorkspaceView.tsx`:**
    ```typescript
    import { useEffect, useLayoutEffect, useRef, useState } from 'react';
    import type { ReactElement } from 'react';
    import { useWorkspaceStore } from '../../store/workspace-store';
    import { Splitter } from './Splitter';
    import { Composer } from './Composer';
    import { Chat } from './Chat';
    import { Viewer } from './Viewer';

    export function WorkspaceView(): ReactElement {
      const ratio = useWorkspaceStore((s) => s.workspaceSplit);
      const setRatio = useWorkspaceStore((s) => s.setWorkspaceSplit);
      const containerRef = useRef<HTMLDivElement | null>(null);
      const [containerWidth, setContainerWidth] = useState(0);

      // Hydrate ratio from disk on mount
      useEffect(() => {
        void window.electronAPI.appGetWorkspaceSplit().then((r) => {
          if (typeof r === 'number' && Number.isFinite(r)) setRatio(r);
        });
      }, [setRatio]);

      // Track container width via ResizeObserver
      useLayoutEffect(() => {
        const node = containerRef.current;
        if (!node) return;
        const ro = new ResizeObserver((entries) => {
          for (const entry of entries) {
            setContainerWidth(entry.contentRect.width);
          }
        });
        ro.observe(node);
        setContainerWidth(node.getBoundingClientRect().width);
        return () => ro.disconnect();
      }, []);

      const chatPx = Math.round(containerWidth * ratio);
      const viewerPx = Math.max(0, containerWidth - chatPx - 8 /* splitter */);

      return (
        <div
          ref={containerRef}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'row',
            overflow: 'hidden',
            background: 'var(--paper)',
          }}
        >
          <div style={{ width: chatPx, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <Chat />
            <Composer />
          </div>
          <Splitter containerWidth={containerWidth} />
          <div style={{ width: viewerPx, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <Viewer />
          </div>
        </div>
      );
    }
    ```

    **3. Update `src/renderer/App.tsx`** — replace the workspace placeholder with `WorkspaceView`:

    Add import:
    ```typescript
    import { WorkspaceView } from './components/workspace/WorkspaceView';
    ```

    Replace the workspace placeholder div with:
    ```jsx
    <WorkspaceView />
    ```

    **4. Composer first-message tracking initialization:** in App.tsx, when transitioning to workspace via `onCreateNewDeck` (defined in Plan 07 Task 3), set the first-message flag for the next slug. The flag's default is already keyed on `'__NEW__'` in Composer's selector when activeSlug is null, so the explicit init may be unnecessary. Review during execution; add explicit `setIsFirstMessage(slug, true)` at slug-acquisition time inside Composer if needed (Composer's submit method already does this implicitly: `setIsFirstMessage(slug, false)` after first send means a fresh slug starts in `isFirstMessage = true` because Plan 04 Task 4 stub default returns `true` when no entry exists — this is satisfied).

    **5. D-46 invariant spot check:** `rtk grep -c "assets/viewer.html\\|assets/deck-stage.js" src/renderer/components/workspace` returns 0 — viewer mounts presentation.html directly, error UI is React-side.
  </action>

  <acceptance_criteria>
    - File `src/renderer/components/workspace/Viewer.tsx` exists, exports `Viewer`
    - `rtk grep -c "ONLOAD_WATCHDOG_MS = 5000" src/renderer/components/workspace/Viewer.tsx` returns 1
    - `rtk grep -c "viewerProbe" src/renderer/components/workspace/Viewer.tsx` returns ≥ 2
    - `rtk grep -c "onViewerReload" src/renderer/components/workspace/Viewer.tsx` returns ≥ 1
    - `rtk grep -c "Generating your deck…" src/renderer/components/workspace/Viewer.tsx` returns 1
    - `rtk grep -c "Spawning agent…" src/renderer/components/workspace/Viewer.tsx` returns 1
    - `rtk grep -c "Couldn't load the deck" src/renderer/components/workspace/Viewer.tsx` returns 1
    - `rtk grep -c "EMPTY\\|MOUNTED\\|ERROR" src/renderer/components/workspace/Viewer.tsx` returns ≥ 6 (state strings + transitions)
    - `rtk grep -c "encodeURIComponent" src/renderer/components/workspace/Viewer.tsx` returns ≥ 1
    - `rtk grep -c "setTimeout(.*ONLOAD_WATCHDOG_MS\\|setTimeout((.*) => {.*ERROR" src/renderer/components/workspace/Viewer.tsx` returns ≥ 1
    - `rtk grep -c "sandbox=" src/renderer/components/workspace/Viewer.tsx` returns ≥ 1 (iframe sandbox attr)
    - File `src/renderer/components/workspace/WorkspaceView.tsx` exists, exports `WorkspaceView`
    - `rtk grep -c "ResizeObserver" src/renderer/components/workspace/WorkspaceView.tsx` returns ≥ 1
    - `rtk grep -c "appGetWorkspaceSplit" src/renderer/components/workspace/WorkspaceView.tsx` returns ≥ 1
    - `rtk grep -c "<Splitter\\|<Composer\\|<Chat\\|<Viewer" src/renderer/components/workspace/WorkspaceView.tsx` returns 4
    - `rtk grep -c "import { WorkspaceView }" src/renderer/App.tsx` returns 1
    - `rtk grep -c "Workspace placeholder" src/renderer/App.tsx` returns 0 (placeholder gone)
    - `rtk grep -c "<WorkspaceView" src/renderer/App.tsx` returns ≥ 1
    - `rtk grep -c "@keyframes spin" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "assets/viewer.html\\|assets/deck-stage.js" src/renderer/components/workspace 2>/dev/null` returns 0 (D-46 invariant)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>Viewer state machine implemented (EMPTY → MOUNTED → ERROR with onload watchdog and SESSION-03 cold-start copy swap); WorkspaceView composes the 2-pane split with hydrated workspaceSplit and ResizeObserver; App.tsx replaces workspace placeholder; D-46 invariant honored; lint+build green.</done>
</task>

<task type="checkpoint:human-verify" gate="blocking">
  <name>Task 6: End-to-end UAT — full Phase-3 round trip</name>
  <what-built>
    All eight Phase-3 plans together produce the round-trip described in ROADMAP §Phase 3:
    - Bootstrap → Gallery → Create new → Composer → Workspace → Viewer renders the deck
    - Aurora chrome + native titlebar
    - Live reload via Phase-2 backbone
    - Warm dot + cold-start indicator driven by session:status
    - Splitter persists ratio across launches
  </what-built>
  <how-to-verify>
    Run the five Success Criteria from ROADMAP §Phase 3:

    **SC #1 (clean install end-to-end):**
    1. On a clean machine (or after `rtk pnpm uninstall -g uv` to simulate missing dep), run `rtk pnpm start`.
    2. Bootstrap should appear with the missing dep flagged.
    3. Click Install on the missing required dep. Watch logs stream into the row's log pane.
    4. After install completes, the bullet should turn green; the next required row's Install button should unlock (D-52 left-to-right).
    5. Once all required deps are green, the "Continue to gallery" button appears.
    6. Click Continue → land on the empty gallery (with "No presentations yet" + "Create your first deck" CTA).

    **SC #2 (create new round-trip):**
    1. From an empty gallery, click "Create your first deck" (or the titlebar "Create new" if there's already a deck).
    2. Workspace should appear: chat pane left, viewer pane right with EMPTY state ("Generating your deck…" or "Spawning agent…" depending on session state).
    3. Composer placeholder reads "What do you want to present?".
    4. Type a prompt (e.g., "a 5-slide pitch about analytics"). Verify the live preview line below shows `→ /deck a 5-slide pitch about analytics`.
    5. Toggle "Include speaker notes" — preview should change to `→ /deck --use-speak-notes a 5-slide pitch about analytics`.
    6. Click Send. The viewer EMPTY state may change to "Spawning agent…" briefly, then back to "Generating your deck…".
    7. As the agent writes files into `output/<slug>/`, the viewer should transition to MOUNTED and render the deck.
    8. The chat pane should show your user message (right-aligned bubble), assistant text streaming in (plain text, left), and tool-call indicators (mono "⚙ Running tool: Write" etc.).

    **SC #3 (warm badge across launches):**
    1. With at least one deck, navigate back to gallery (titlebar back arrow).
    2. The deck card should show a 6px green dot at top-right (warm session, within 120s TTL).
    3. Quit the app within the warm window → relaunch → gallery should show the deck card. (The warm dot may NOT persist across actual process restarts — main-side warm session is in-memory; document if the implementation does/doesn't preserve warmth across full quit.)

    **SC #4 (regressed dep returns to bootstrap):**
    1. With a deck open, quit the app.
    2. Move/delete a required dep (e.g., `mv $(which python3) $(which python3).bak`).
    3. Relaunch. You should land on bootstrap with the python3 row flagged "missing" or "regressed". Restore the binary to recover.

    **SC #5 (visual chrome matches design):**
    1. Compare side-by-side with `design/app.html` rendered in a browser.
    2. Aurora gradient should match (radial blooms + linear base + noise grain).
    3. Titlebar should be glass-strong with native traffic lights (mac) or native overlay (win).
    4. Accent color `#6e8aff` should appear on the Send button gradient + Create new button.
    5. Glass cards in gallery should have the same blur + edge highlights as `.glass-strong` in the prototype.

    **Splitter test:**
    1. In workspace, drag the splitter left and right. Cursor should change to col-resize on hover.
    2. Release mouse. Quit app and relaunch — splitter should restore to the dragged ratio.
    3. Try keyboard: tab to splitter, press ArrowLeft/Right — ratio should adjust.

    **Viewer error test:**
    1. In workspace with a mounted deck, manually delete `output/<slug>/presentation.html` from a terminal.
    2. The chokidar watcher fires `viewer:reload` → re-probe; if EMPTY (state machine doesn't flicker MOUNTED→EMPTY per D-66), the iframe stays mounted on the cached content.
    3. Click the in-renderer reload pathway (if exposed) or simply wait — the next manual probe (or restoration of the file) tests the ERROR → MOUNTED transition.

    Approve only if SC #1, #2, #5, and Splitter test all pass. Note any failures with specifics.
  </how-to-verify>
  <resume-signal>
    Type "approved" if the round-trip works end-to-end. Type a description of any failures (e.g., "viewer never mounts", "splitter doesn't persist", "warm dot doesn't appear", "chat doesn't render assistant chunks"). Phase-3 verification (separate gsd-verifier run) will exercise these criteria more rigorously, but this checkpoint validates the implementation before that gate.
  </resume-signal>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Renderer → main `viewer:probe(slug)` | Slug crosses contextIsolation; main validates with regex + delegates to Phase-2 path-traversal guard |
| Renderer → localhost HTTP server (iframe src) | Iframe URL constructed renderer-side; server enforces path containment |
| Renderer → main `acpSend(slug, msg)` | User prompt crosses to ACP child as a JSON-RPC message; main does not interpret prompt content |
| Iframe → renderer | Iframe's deck-stage.js can postMessage to renderer (Phase 4 Tweaks); Phase 3 does not subscribe to those messages |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-03-42 | Tampering | Renderer probes a slug containing `../etc/passwd` | mitigate | `viewer-probe.ts` SLUG_RE rejects anything not matching `^[a-z0-9][a-z0-9-]*$`; HTTP server's path-traversal guard (Phase 2 D-38) re-validates on the URL path; resolved path is asserted within `outputRoot`. |
| T-03-43 | Tampering | Renderer constructs hostile iframe src bypassing probe | mitigate | Iframe `sandbox="allow-scripts allow-same-origin allow-forms allow-popups"` constrains the deck's capabilities. CSP set on the HTTP server (Phase 2 D-39) restricts what the iframe can connect to. The deck content itself is generated by the agent in user-controlled `output/`; trust transferred to the agent. |
| T-03-44 | Spoofing | Slug-collision client-side check is racy with another window/concurrent agent | mitigate | The check is best-effort; main-side `session:acquire` is the authoritative gate (Phase 2 D-34: single live session, slug-keyed map). If two clients both pick the same slug at almost the same moment, main rejects the second; renderer surfaces the error message ("A deck with this name exists. Try a slightly different prompt."). For Phase 3 single-window v1, this is moot. |
| T-03-45 | Tampering | User pastes `/deck` directly in subsequent messages and bypasses our /deck-only-on-first wrapping | accept | The user can already drive the agent with arbitrary slash commands; preventing this would require interpreting message content. NEW-02 only obligates the FIRST send to be `/deck`-prefixed; subsequent raw text is by design. |
| T-03-46 | Resource exhaustion | Onload watchdog leaks if user navigates away mid-mount | mitigate | `clearWatchdog` cleanup function returned from useEffect; ref-tracked timer ID. Splitter cleanup also handles drag listeners. |
| T-03-47 | Information disclosure | Iframe loads stale deck content from a previous run | accept | Cache-buster query param `?_=${ts}` is added on every reload (D-66 reload payload includes timestamp); stale content avoided by design. Initial mount may load cached `presentation.html` once; live-reload picks up changes immediately. |
| T-03-48 | Tampering | Renderer-side splitter dispatches arbitrary `appSetWorkspaceSplit(NaN)` | mitigate | Plan 06's main-side handler validates `Number.isFinite(ratio) && ratio >= 0.20 && ratio <= 0.70`; rejects otherwise. Splitter also clamps client-side. |
| T-03-49 | Spoofing | Composer's `acpSend(slug, prompt)` could fire BEFORE `sessionAcquire` resolves | mitigate | Composer awaits `sessionAcquire` first, then awaits `acpSend`. If acquire fails, send is skipped. Sequential awaits — no race. |

</threat_model>

<verification>
- `rtk pnpm lint` exits 0
- `rtk pnpm build` exits 0
- 5 new components in src/renderer/components/workspace/ + 1 new store + 1 new main module
- Viewer state machine implements EMPTY → MOUNTED → ERROR with watchdog
- Composer NEW-02 wraps first message in /deck (with optional --use-speak-notes)
- Slug generation client-side with collision retry to -50
- Chat: no markdown, no copy, no stop, no auto-scroll-pause (D-64 invariant)
- Splitter clamps to chat≥320 / viewer≥640 / ratio [0.20, 0.70]; persists on mouseup
- assets/viewer.html and assets/deck-stage.js untouched (D-46)
- Manual UAT approved
</verification>

<success_criteria>
- viewer-probe.ts performs HTTP HEAD on 127.0.0.1:PORT/<slug>/presentation.html with 2s timeout + slug regex
- Splitter: drag + arrow keys + clamps + persistence; ResizeObserver tracks container width
- Composer: NEW-01 placeholder, COMPOSER-01 live preview, COMPOSER-02 toggle, NEW-02 /deck-prefix on first message; D-68 slug generation + collision retry; sessionAcquire → acpSend ordering
- Chat: minimal stream per D-64; user/assistant/tool-call differentiation; auto-scroll
- Viewer: EMPTY → MOUNTED → ERROR with onload watchdog; SESSION-03 cold-start copy swap; ERROR copy + Reload action
- WorkspaceView: 2-pane split with hydrated ratio
- App.tsx replaces workspace placeholder
- D-46 invariant: no edits to assets/
- D-64 documented scope deviation in summary
- pnpm lint + build green
- End-to-end UAT approved by developer
</success_criteria>

<output>
After completion, create `.planning/phases/03-end-to-end-path/03-08-workspace-composer-viewer-SUMMARY.md` summarizing: components added, viewer state machine semantics + onload watchdog timing, slug generation + collision strategy, splitter persistence model, **D-64 deliberate scope deviation noting CHAT-01..04 are Phase 4**, D-46 invariant honored, UAT outcome.
</output>
