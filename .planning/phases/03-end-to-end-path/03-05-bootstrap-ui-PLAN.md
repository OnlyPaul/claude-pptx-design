---
phase: 03-end-to-end-path
plan: 05
type: execute
wave: 2
depends_on: ["03-01", "03-03", "03-04"]
files_modified:
  - src/renderer/components/bootstrap/BootstrapView.tsx
  - src/renderer/components/bootstrap/BootstrapRow.tsx
  - src/renderer/components/bootstrap/InstallLogPane.tsx
  - src/renderer/components/bootstrap/HelpText.tsx
  - src/renderer/store/bootstrap-store.ts
  - package.json
autonomous: true
requirements: [BOOT-01, BOOT-04, BOOT-05, BOOT-08]
tags: [renderer, bootstrap, react, markdown, zustand]

must_haves:
  truths:
    - "BootstrapView renders all six dep rows in BOOT-03 order: node, pnpm, python3, uv, playwrightChromium, libreoffice (D-52, BOOT-03)"
    - "Required deps render with solid bullet (`--err` if missing) and disable downstream Install buttons until prereq is green (D-52)"
    - "Optional deps render with ringed bullet (`--warn` if missing); their Install button is never blocked by other rows"
    - "Each row has a 'what is this?' caret that expands inline help text rendered from sanitized markdown (D-54, BOOT-08)"
    - "Each row has a per-row InstallLogPane that auto-expands while installing and auto-scrolls to bottom on every new line (D-51)"
    - "When all required deps are green, a 'Continue to gallery' CTA appears and clicking it routes via app-shell store (D-53, BOOT-04)"
    - "BootstrapView subscribes once to onBootstrapStatus, onBootstrapInstallLine, onBootstrapInstallDone (Pattern B); all subscribers return their unsubscribe in cleanup (D-47)"
    - "BootstrapView is rendered inside opaque --paper background (D-57 forbids glass on bootstrap pane)"
    - "Markdown is rendered with markdown-it (or marked) with HTML disabled — no embedded scripts can run (T-03-21 mitigation)"
    - "There is no 'skip setup' path for required deps (BOOT-04)"
    - "Returning launches that find required regressions land on bootstrap with the failing rows pre-flagged (BOOT-05) — visual treatment per UI-SPEC 'regressed required' banner copy"
  artifacts:
    - path: "src/renderer/store/bootstrap-store.ts"
      provides: "Zustand slice — bootstrap status, per-dep install status, per-dep log ring buffer (~200 lines)"
      exports: ["useBootstrapStore"]
    - path: "src/renderer/components/bootstrap/BootstrapView.tsx"
      provides: "Container — subscribes to IPC pushes, renders rows, gates Continue button"
      exports: ["BootstrapView"]
    - path: "src/renderer/components/bootstrap/BootstrapRow.tsx"
      provides: "Per-dep row — bullet, name, status text, Install/Try-again button, what-is-this caret"
      exports: ["BootstrapRow"]
    - path: "src/renderer/components/bootstrap/InstallLogPane.tsx"
      provides: "Live install log — Plex Mono 12 lines, auto-scroll, ring buffer"
      exports: ["InstallLogPane"]
    - path: "src/renderer/components/bootstrap/HelpText.tsx"
      provides: "Markdown renderer — sanitized, no HTML, --paper background"
      exports: ["HelpText"]
    - path: "package.json"
      provides: "Adds markdown-it@^14 (or marked@^14) + DOMPurify if executor opts in for defense-in-depth"
      contains: "markdown-it"
  key_links:
    - from: "src/renderer/components/bootstrap/BootstrapView.tsx"
      to: "window.electronAPI.onBootstrapStatus / onBootstrapInstallLine / onBootstrapInstallDone"
      via: "subscribe-on-mount with returned unsubscribe (Pattern B)"
      pattern: "onBootstrapStatus|onBootstrapInstallLine|onBootstrapInstallDone"
    - from: "src/renderer/components/bootstrap/HelpText.tsx"
      to: "markdown-it / marked"
      via: "render with html: false (D-54 / T-03-21 mitigation)"
      pattern: "html:\\s*false|html:\\s*0"
    - from: "src/renderer/components/bootstrap/InstallLogPane.tsx"
      to: "useBootstrapStore"
      via: "selector reads installLogByDep[dep]"
      pattern: "installLogByDep\\["
---

<objective>
Build the renderer half of the bootstrap surface. Adds a Zustand slice (`bootstrap-store.ts`) for install status + per-dep log ring buffer, and four React components (`BootstrapView`, `BootstrapRow`, `InstallLogPane`, `HelpText`) per UI-SPEC §"Component Inventory". Subscribes once to the three Plan-3 push channels and dispatches IPC invokes for `bootstrap:install`, `bootstrap:cancel-install`, `bootstrap:get-help`. Adds a Markdown library to package.json for help-text rendering with HTML disabled (D-54 sanitization).

Purpose: BOOT-01 (first-launch blocking checklist UI), BOOT-04 (no skip path), BOOT-05 (returning launches with required regressions return user to bootstrap), BOOT-08 (per-dep "what is this?" help). Plan 06 wires `useBootstrapStore` into the app-shell view-switcher.
Output: 4 new components + 1 new store + 1 dependency installed; all reading from Plan-04 main-process bootstrap modules via the Plan-03 IPC surface.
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
@src/preload/index.ts
@src/renderer/store/acp-store.ts
@src/renderer/store/viewer-store.ts
@src/renderer/App.tsx

<interfaces>
<!-- After Plan 03 (preload) and Plan 04 (main), these are the contracts available. -->

From window.electronAPI (preload, Plan 03):
```typescript
bootstrapProbe: () => Promise<BootstrapStatusPayload>;
bootstrapInstall: (dep: DepName) => Promise<{ ok: boolean }>;
bootstrapCancelInstall: (dep: DepName) => Promise<{ ok: boolean }>;
bootstrapGetHelp: (dep: DepName) => Promise<string>;
onBootstrapStatus: (cb: (p: BootstrapStatusPayload) => void) => (() => void);
onBootstrapInstallLine: (cb: (p: BootstrapInstallLinePayload) => void) => (() => void);
onBootstrapInstallDone: (cb: (p: BootstrapInstallDonePayload) => void) => (() => void);

type DepName = 'node' | 'pnpm' | 'python3' | 'uv' | 'playwrightChromium' | 'libreoffice';
interface BootstrapStatusPayload { ok, missingRequired, regressedOptional, deps: BootstrapDepRow[] };
interface BootstrapDepRow { name: DepName; required: boolean; status: 'ok'|'missing'|'regressed'; pathOrFlag: string|boolean|null }
interface BootstrapInstallLinePayload { dep: DepName; line: string; stream: 'stdout'|'stderr' }
interface BootstrapInstallDonePayload { dep: DepName; ok: boolean; exitCode: number }
```

From src/renderer/store/acp-store.ts (Phase 2 — bounded ring-buffer-per-key analog):
```typescript
const MAX_LOG_PER_SLUG = 500;
function pushBounded<T>(list: T[], entry: T, max: number): T[] {
  const next = list.length >= max ? list.slice(-(max - 1)) : list.slice();
  next.push(entry);
  return next;
}
```

UI-SPEC required strings (verbatim — copy into JSX):
- Headings: "Set up claude-pptx-design"
- Buttons: "Install" / "Installing…" / "Try again" / "I installed it, recheck" / "Continue to gallery"
- Errors: "{Dep name} is required to continue. Install it to proceed." / "{Dep name} is optional. PPTX export still works without it via Playwright." / "Install failed. See log below for details, or run the command manually."
- "What is this?" caret label: "What is this?"
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <name>Task 1: Add markdown-it dep + write Zustand bootstrap-store.ts (D-51, D-54)</name>
  <files>package.json, src/renderer/store/bootstrap-store.ts</files>

  <read_first>
    - package.json (current deps — add markdown-it without disturbing other entries)
    - src/renderer/store/acp-store.ts (lines 37-67 — exact bounded ring-buffer-per-key pattern to mirror)
    - src/renderer/store/viewer-store.ts (lines 10-29 — Zustand 5 create<>() shape)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/store/bootstrap-store.ts"
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-51 (install log = ring buffer fed via IPC)
  </read_first>

  <action>
    **1. Install markdown-it dep.** From the repo root:
    ```bash
    rtk pnpm add markdown-it@^14
    rtk pnpm add -D @types/markdown-it@^14
    ```

    Choose `markdown-it` over `marked` for two reasons: (a) explicit `html: false` flag makes the sanitization stance unambiguous and is part of CONTEXT D-54's expectation; (b) types ship via `@types/markdown-it`. If `markdown-it` is unavailable in the registry mirror, fall back to `marked@^14` + `marked` ships its own types. Either is acceptable; `markdown-it` is preferred.

    **2. Create `src/renderer/store/bootstrap-store.ts`:**
    ```typescript
    // src/renderer/store/bootstrap-store.ts
    //
    // D-51: per-dep install status + bounded log ring buffer; subscribes to
    // bootstrap:status / bootstrap:install-line / bootstrap:install-done in the
    // BootstrapView component.

    import { create } from 'zustand';
    import type {
      BootstrapStatusPayload,
      BootstrapInstallLinePayload,
      BootstrapInstallDonePayload,
      DepName,
    } from '../../main/ipc';

    export type InstallStatus = 'idle' | 'installing' | 'installed' | 'failed';

    export interface InstallLogLine {
      ts: number;
      line: string;
      stream: 'stdout' | 'stderr';
    }

    export interface BootstrapState {
      status: BootstrapStatusPayload | null;
      installStatusByDep: Partial<Record<DepName, InstallStatus>>;
      installLogByDep: Partial<Record<DepName, InstallLogLine[]>>;
      expandedDeps: Set<DepName>; // which "what is this?" carets are open

      setStatus: (s: BootstrapStatusPayload) => void;
      setInstallStatus: (dep: DepName, s: InstallStatus) => void;
      appendInstallLine: (p: BootstrapInstallLinePayload) => void;
      clearInstallLog: (dep: DepName) => void;
      onInstallDone: (p: BootstrapInstallDonePayload) => void;
      toggleExpanded: (dep: DepName) => void;
    }

    const MAX_LOG_PER_DEP = 200;

    function pushBounded(list: InstallLogLine[], entry: InstallLogLine): InstallLogLine[] {
      const next = list.length >= MAX_LOG_PER_DEP ? list.slice(-(MAX_LOG_PER_DEP - 1)) : list.slice();
      next.push(entry);
      return next;
    }

    export const useBootstrapStore = create<BootstrapState>((set) => ({
      status: null,
      installStatusByDep: {},
      installLogByDep: {},
      expandedDeps: new Set<DepName>(),

      setStatus: (s) => set({ status: s }),
      setInstallStatus: (dep, st) =>
        set((state) => ({
          installStatusByDep: { ...state.installStatusByDep, [dep]: st },
        })),
      appendInstallLine: (p) =>
        set((state) => ({
          installLogByDep: {
            ...state.installLogByDep,
            [p.dep]: pushBounded(state.installLogByDep[p.dep] ?? [], {
              ts: Date.now(),
              line: p.line,
              stream: p.stream,
            }),
          },
        })),
      clearInstallLog: (dep) =>
        set((state) => ({
          installLogByDep: { ...state.installLogByDep, [dep]: [] },
        })),
      onInstallDone: (p) =>
        set((state) => ({
          installStatusByDep: {
            ...state.installStatusByDep,
            [p.dep]: p.ok ? 'installed' : 'failed',
          },
        })),
      toggleExpanded: (dep) =>
        set((state) => {
          const next = new Set(state.expandedDeps);
          if (next.has(dep)) next.delete(dep);
          else next.add(dep);
          return { expandedDeps: next };
        }),
    }));
    ```

    **Notes:**
    - The store does NOT auto-subscribe to IPC — `BootstrapView` does that on mount and calls store mutators. Keeps the store synchronous and testable in isolation.
    - `expandedDeps` is a `Set<DepName>` for O(1) toggles; Zustand handles the immutability contract via the new-Set copy.
    - Type-imports from `'../../main/ipc'` — preload already does this in Plan 03; confirm the renderer tsconfig allows the cross-process type import (Phase 1 D-02 split tsconfigs may need a project reference). If the import fails to resolve, copy the same payload types inline (less ideal — but the renderer has no runtime dep on main).
  </action>

  <acceptance_criteria>
    - `rtk grep -c "\"markdown-it\":" package.json` returns 1 (or `\"marked\":` if executor chose marked fallback)
    - `rtk grep -c "\"@types/markdown-it\":" package.json` returns 1 (only if markdown-it chosen)
    - `pnpm-lock.yaml` updated (verified by `rtk git status` showing modification)
    - File `src/renderer/store/bootstrap-store.ts` exists, exports `useBootstrapStore`
    - `rtk grep -c "import { create } from 'zustand'" src/renderer/store/bootstrap-store.ts` returns 1
    - `rtk grep -c "InstallStatus = 'idle' | 'installing' | 'installed' | 'failed'" src/renderer/store/bootstrap-store.ts` returns 1
    - `rtk grep -c "MAX_LOG_PER_DEP = 200" src/renderer/store/bootstrap-store.ts` returns 1
    - `rtk grep -c "pushBounded" src/renderer/store/bootstrap-store.ts` returns ≥ 2
    - `rtk grep -c "appendInstallLine\\|onInstallDone\\|setInstallStatus\\|toggleExpanded" src/renderer/store/bootstrap-store.ts` returns ≥ 4
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>markdown-it added to deps; bootstrap-store.ts exports the typed slice with bounded log ring buffer + expandable-deps Set; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 2: Implement HelpText.tsx + InstallLogPane.tsx + BootstrapRow.tsx (D-51, D-54, BOOT-08)</name>
  <files>src/renderer/components/bootstrap/HelpText.tsx, src/renderer/components/bootstrap/InstallLogPane.tsx, src/renderer/components/bootstrap/BootstrapRow.tsx</files>

  <read_first>
    - src/renderer/store/bootstrap-store.ts (Task 1 output — for selector usage)
    - src/renderer/App.tsx (Phase-2 stub log scroller pattern; current Plan 01 may have removed it — read git history if needed)
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §Color (--paper, --ink, --muted, --rule, --err, --warn, --ok, --accent), §Typography (sizes 12, 14, 20, 28; weights 400, 600), §"Bootstrap row" rows in the typography table, §"Bootstrap" copywriting section, §"Interaction Contracts" (row states, locked/installing/complete/failed)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/components/bootstrap/HelpText.tsx", §"src/renderer/components/bootstrap/InstallLogPane.tsx", §"Subscribe-on-mount with returned unsubscribe (Pattern B)"
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-51 (one-click install + parsed progress + cancel), D-54 (Markdown render sanitized)
  </read_first>

  <action>
    Create three components. Use inline `style={{}}` for color/font tokens (`var(--paper)`, etc.); avoid Tailwind classes for things UI-SPEC explicitly tokenizes — keeps the contract auditable. Tailwind utilities are fine for layout (flex, gap, padding) where UI-SPEC didn't specify a token.

    **1. `src/renderer/components/bootstrap/HelpText.tsx`** (D-54, BOOT-08):
    ```typescript
    import { useEffect, useState } from 'react';
    import type { ReactElement } from 'react';
    import MarkdownIt from 'markdown-it';
    import type { DepName } from '../../../main/ipc';

    // Sanitization stance: html: false (no embedded HTML), no inline event handlers,
    // links open externally via main-process shell.openExternal — but Phase 3 just
    // renders link text; opening links is a Phase 4 affordance. Keep links inert here
    // (rendered as plain `<a>` with target="_blank" rel="noopener noreferrer" — Electron
    // sandbox + external-link policy is set in main; renderer cannot navigate).
    const md = new MarkdownIt({
      html: false, // D-54 sanitization invariant
      linkify: true,
      breaks: true,
    });
    md.disable('code'); // disable indented code blocks; tightens surface
    // markdown-it does not have an HTML mode by default — html:false ensures any
    // raw <html> in source is escaped, not rendered.

    interface HelpTextProps { dep: DepName; }

    const cache = new Map<DepName, string>();

    export function HelpText({ dep }: HelpTextProps): ReactElement {
      const [html, setHtml] = useState<string | null>(cache.get(dep) ?? null);
      useEffect(() => {
        if (cache.has(dep)) return;
        let cancelled = false;
        void window.electronAPI.bootstrapGetHelp(dep).then((source) => {
          if (cancelled) return;
          const rendered = md.render(source);
          cache.set(dep, rendered);
          setHtml(rendered);
        });
        return () => { cancelled = true; };
      }, [dep]);
      return (
        <div
          style={{
            background: 'var(--paper)',
            color: 'var(--ink-soft)',
            font: '400 14px var(--sans-font)',
            lineHeight: 1.55,
            padding: '12px 16px',
            borderTop: '1px solid var(--rule)',
            borderRadius: 0,
          }}
        >
          {/* dangerouslySetInnerHTML is the markdown-it idiom; safe here because html:false
              + linkify-only, no script/iframe/onerror parsing. T-03-21 threat in plan. */}
          {html === null ? (
            <span style={{ color: 'var(--muted)' }}>Loading…</span>
          ) : (
            <div dangerouslySetInnerHTML={{ __html: html }} />
          )}
        </div>
      );
    }
    ```

    **Important note on `dangerouslySetInnerHTML`:** justified because (a) `html: false` in markdown-it means any literal `<` in source is escaped to `&lt;`, (b) Task 3 of Plan 04 acceptance grep enforces no embedded HTML in the source .md files. The renderer-side guard is markdown-it's `html: false`. If the executor wants belt-and-suspenders, add `dompurify@^3` and `DOMPurify.sanitize(rendered)` before setting state — optional but UI-SPEC accessibility / CONTEXT D-54 are satisfied without it.

    **2. `src/renderer/components/bootstrap/InstallLogPane.tsx`** (D-51):
    ```typescript
    import { useEffect, useRef } from 'react';
    import type { ReactElement } from 'react';
    import { useBootstrapStore } from '../../store/bootstrap-store';
    import type { DepName } from '../../../main/ipc';

    interface InstallLogPaneProps { dep: DepName; }

    export function InstallLogPane({ dep }: InstallLogPaneProps): ReactElement {
      const lines = useBootstrapStore((s) => s.installLogByDep[dep] ?? []);
      const ref = useRef<HTMLDivElement | null>(null);
      // auto-scroll to bottom on every new line
      useEffect(() => {
        if (ref.current) {
          ref.current.scrollTop = ref.current.scrollHeight;
        }
      }, [lines]);
      return (
        <div
          ref={ref}
          aria-label={`Install log for ${dep}`}
          style={{
            background: 'var(--paper)',
            color: 'var(--muted)',
            font: '400 12px var(--mono-font)',
            lineHeight: 1.4,
            padding: '8px 16px',
            maxHeight: 200,
            overflowY: 'auto',
            borderTop: '1px solid var(--rule)',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {lines.length === 0 ? (
            <div style={{ color: 'var(--muted-soft)' }}>(no log yet)</div>
          ) : (
            lines.map((l, i) => (
              <div
                key={`${l.ts}-${i}`}
                style={{ color: l.stream === 'stderr' ? 'var(--warn)' : 'var(--muted)' }}
              >
                {l.line}
              </div>
            ))
          )}
        </div>
      );
    }
    ```

    **Important:** lines render as **plain text** inside `<div>{l.line}</div>` — no `dangerouslySetInnerHTML`, no eval, no string interpretation. T-03-20 mitigation (PM ANSI/control sequences in stdout). React text nodes auto-escape.

    **3. `src/renderer/components/bootstrap/BootstrapRow.tsx`** (D-52, BOOT-08):
    ```typescript
    import type { ReactElement } from 'react';
    import { useState } from 'react';
    import { useBootstrapStore, type InstallStatus } from '../../store/bootstrap-store';
    import { HelpText } from './HelpText';
    import { InstallLogPane } from './InstallLogPane';
    import type { DepName, BootstrapDepRow } from '../../../main/ipc';

    interface BootstrapRowProps {
      row: BootstrapDepRow;
      isLocked: boolean;       // any prior required dep not yet ok → row.disable Install
      lockedReason?: string;   // tooltip: "Install {prereq} first."
    }

    const DISPLAY_NAMES: Record<DepName, string> = {
      node: 'Node',
      pnpm: 'pnpm',
      python3: 'Python 3',
      uv: 'uv',
      playwrightChromium: 'Playwright Chromium',
      libreoffice: 'LibreOffice (optional)',
    };

    export function BootstrapRow({ row, isLocked, lockedReason }: BootstrapRowProps): ReactElement {
      const installStatus: InstallStatus = useBootstrapStore(
        (s) => s.installStatusByDep[row.name] ?? 'idle',
      );
      const expanded = useBootstrapStore((s) => s.expandedDeps.has(row.name));
      const toggleExpanded = useBootstrapStore((s) => s.toggleExpanded);
      const setInstallStatus = useBootstrapStore((s) => s.setInstallStatus);
      const clearInstallLog = useBootstrapStore((s) => s.clearInstallLog);

      const isInstalling = installStatus === 'installing';
      // log auto-expanded while installing OR after failure
      const showLog = isInstalling || installStatus === 'failed';

      const onInstall = async (): Promise<void> => {
        clearInstallLog(row.name);
        setInstallStatus(row.name, 'installing');
        const r = await window.electronAPI.bootstrapInstall(row.name);
        // bootstrap:install-done push will set 'installed' or 'failed' via store.onInstallDone
        if (!r.ok && installStatus === 'installing') {
          // immediate failure (PM not detected etc.) — flip to failed if push hasn't already
          setInstallStatus(row.name, 'failed');
        }
      };

      const onCancel = async (): Promise<void> => {
        await window.electronAPI.bootstrapCancelInstall(row.name);
      };

      // Bullet color per status (UI-SPEC §Color)
      const bulletColor =
        row.status === 'ok' ? 'var(--ok)'
        : row.required ? 'var(--err)'
        : 'var(--warn)';

      const description =
        row.status === 'ok' ? `Installed${typeof row.pathOrFlag === 'string' ? ` at ${row.pathOrFlag}` : ''}`
        : row.required ? `${DISPLAY_NAMES[row.name]} is required to continue. Install it to proceed.`
        : `${DISPLAY_NAMES[row.name]} is optional. PPTX export still works without it via Playwright.`;

      const buttonLabel: string =
        installStatus === 'installing' ? 'Installing…'
        : installStatus === 'failed' ? 'Try again'
        : row.status === 'ok' ? 'Installed'
        : 'Install';

      return (
        <div
          role="listitem"
          aria-busy={isInstalling}
          style={{
            background: 'var(--paper)',
            borderBottom: '1px solid var(--rule)',
            opacity: isLocked && row.status !== 'ok' ? 0.5 : 1,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', padding: '24px', gap: 16 }}>
            <span
              aria-hidden="true"
              style={{
                width: 12, height: 12,
                background: row.required ? bulletColor : 'transparent',
                border: `2px solid ${bulletColor}`,
                borderRadius: '50%',
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1 }}>
              <div style={{ font: '600 14px var(--sans-font)', color: 'var(--ink)' }}>
                {DISPLAY_NAMES[row.name]}
              </div>
              <div style={{ font: '400 14px var(--sans-font)', color: 'var(--muted)', marginTop: 4 }}>
                {description}
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleExpanded(row.name)}
              aria-expanded={expanded}
              aria-controls={`help-${row.name}`}
              style={{
                font: '400 12px var(--mono-font)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: 'var(--muted)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: '4px 8px',
              }}
            >
              {expanded ? '▾' : '▸'} What is this?
            </button>
            {row.status !== 'ok' && (
              <button
                type="button"
                onClick={isInstalling ? onCancel : onInstall}
                disabled={isLocked}
                title={isLocked ? lockedReason : undefined}
                style={{
                  font: '600 14px var(--sans-font)',
                  color: '#fff',
                  background: installStatus === 'failed'
                    ? 'transparent'
                    : 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
                  border: installStatus === 'failed' ? '1px solid var(--err)' : 'none',
                  ...(installStatus === 'failed' && { color: 'var(--err)' }),
                  borderRadius: 8,
                  padding: '8px 16px',
                  cursor: isLocked ? 'not-allowed' : 'pointer',
                  opacity: isLocked ? 0.5 : 1,
                }}
              >
                {buttonLabel}
              </button>
            )}
          </div>
          {expanded && (
            <div id={`help-${row.name}`}>
              <HelpText dep={row.name} />
            </div>
          )}
          {showLog && <InstallLogPane dep={row.name} />}
        </div>
      );
    }
    ```

    **Discretion areas (per CONTEXT):**
    - **Cancel-install confirmation:** UI-SPEC §"Cancel-install confirmation" suggests an inline confirm; Phase 3 ships single-click cancel for simplicity (no modal). Refine in Phase 4 if needed.
    - **Parsed progress regex:** UI-SPEC §"Discretion" leaves PM-specific output parsing to executor; for v1, all log lines render uniformly; no progress bar. Plan 06 verifier may flag this — note in summary.
    - **Bullet visual:** UI-SPEC says "required = solid bullet, optional = ringed bullet." Solid = filled circle; ringed = outline only. Above implementation uses `background: transparent` for optional and `background: bulletColor` for required.
  </action>

  <acceptance_criteria>
    - File `src/renderer/components/bootstrap/HelpText.tsx` exists, exports `HelpText`
    - `rtk grep -c "html: false" src/renderer/components/bootstrap/HelpText.tsx` returns 1
    - `rtk grep -c "MarkdownIt\\|markdown-it" src/renderer/components/bootstrap/HelpText.tsx` returns ≥ 2
    - `rtk grep -c "bootstrapGetHelp" src/renderer/components/bootstrap/HelpText.tsx` returns ≥ 1
    - File `src/renderer/components/bootstrap/InstallLogPane.tsx` exists, exports `InstallLogPane`
    - `rtk grep -c "dangerouslySetInnerHTML" src/renderer/components/bootstrap/InstallLogPane.tsx` returns 0 (T-03-20 — render lines as text)
    - `rtk grep -c "scrollTop = ref.current.scrollHeight\\|scrollHeight" src/renderer/components/bootstrap/InstallLogPane.tsx` returns ≥ 1 (auto-scroll)
    - `rtk grep -c "var(--mono-font)" src/renderer/components/bootstrap/InstallLogPane.tsx` returns ≥ 1
    - File `src/renderer/components/bootstrap/BootstrapRow.tsx` exists, exports `BootstrapRow`
    - `rtk grep -c "Installing…\\|Try again\\|Install" src/renderer/components/bootstrap/BootstrapRow.tsx` returns ≥ 3
    - `rtk grep -c "is required to continue\\|is optional\\." src/renderer/components/bootstrap/BootstrapRow.tsx` returns ≥ 2 (both copy strings)
    - `rtk grep -c "What is this?" src/renderer/components/bootstrap/BootstrapRow.tsx` returns ≥ 1
    - `rtk grep -c "role=\"listitem\"" src/renderer/components/bootstrap/BootstrapRow.tsx` returns ≥ 1 (a11y)
    - `rtk grep -c "aria-busy" src/renderer/components/bootstrap/BootstrapRow.tsx` returns ≥ 1
    - `rtk grep -c "DISPLAY_NAMES" src/renderer/components/bootstrap/BootstrapRow.tsx` returns ≥ 2
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>HelpText renders sanitized markdown (html:false), InstallLogPane streams lines as text with auto-scroll and stream-color differentiation, BootstrapRow displays bullet+description+buttons with locked state + expand caret + per-row log/help.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 3: Implement BootstrapView.tsx — container + Pattern B subscribers + Continue gate (BOOT-01, BOOT-04, BOOT-05)</name>
  <files>src/renderer/components/bootstrap/BootstrapView.tsx</files>

  <read_first>
    - src/renderer/store/bootstrap-store.ts (Task 1 output)
    - src/renderer/components/bootstrap/BootstrapRow.tsx (Task 2 output)
    - src/preload/index.ts (Plan 03 — onBootstrapStatus, onBootstrapInstallLine, onBootstrapInstallDone signatures)
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §"Bootstrap" (Heading "Set up claude-pptx-design", Continue copy "Continue to gallery", regressed-required + regressed-optional banner copy, auth-not-configured surface)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"Subscribe-on-mount with returned unsubscribe (Pattern B)" (canonical shape)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-52 (locked-row tooltip "Install {prereq dep} first."), D-53 (silent recheck), BOOT-04 (no skip path)
  </read_first>

  <action>
    Create `src/renderer/components/bootstrap/BootstrapView.tsx`:

    ```typescript
    import { useEffect } from 'react';
    import type { ReactElement } from 'react';
    import { useBootstrapStore } from '../../store/bootstrap-store';
    import { BootstrapRow } from './BootstrapRow';
    import type { DepName, BootstrapDepRow } from '../../../main/ipc';

    interface BootstrapViewProps {
      onAllRequiredGreen: () => void; // Plan 06 supplies the routing action
    }

    const DISPLAY_NAMES: Record<DepName, string> = {
      node: 'Node',
      pnpm: 'pnpm',
      python3: 'Python 3',
      uv: 'uv',
      playwrightChromium: 'Playwright Chromium',
      libreoffice: 'LibreOffice',
    };

    export function BootstrapView({ onAllRequiredGreen }: BootstrapViewProps): ReactElement {
      const status = useBootstrapStore((s) => s.status);
      const setStatus = useBootstrapStore((s) => s.setStatus);
      const appendInstallLine = useBootstrapStore((s) => s.appendInstallLine);
      const onInstallDone = useBootstrapStore((s) => s.onInstallDone);

      // Subscribe once to the three Plan-3 push channels; cleanup all on unmount.
      useEffect(() => {
        const offStatus = window.electronAPI.onBootstrapStatus(setStatus);
        const offLine = window.electronAPI.onBootstrapInstallLine(appendInstallLine);
        const offDone = window.electronAPI.onBootstrapInstallDone(onInstallDone);
        // Trigger an initial probe in case the renderer mounted after the main-side push fired.
        void window.electronAPI.bootstrapProbe().then(setStatus);
        return () => {
          offStatus();
          offLine();
          offDone();
        };
      }, [setStatus, appendInstallLine, onInstallDone]);

      const allRequiredGreen = status?.ok ?? false;
      const regressedRequired = status?.deps.filter((d) => d.required && d.status === 'regressed') ?? [];
      const regressedOptional = status?.deps.filter((d) => !d.required && d.status === 'regressed') ?? [];

      // BOOT-03 ordering: rows already arrive in REQUIRED_INSTALL_ORDER from main; we just render in array order.
      const rows: BootstrapDepRow[] = status?.deps ?? [];

      // D-52: a row is locked if any earlier REQUIRED row is not 'ok'.
      // This is a left-to-right gate; once all required deps before it are ok, the row unlocks.
      const isLocked = (idx: number): { locked: boolean; reason?: string } => {
        for (let i = 0; i < idx; i++) {
          const earlier = rows[i];
          if (!earlier) continue;
          if (earlier.required && earlier.status !== 'ok') {
            return { locked: true, reason: `Install ${DISPLAY_NAMES[earlier.name]} first.` };
          }
        }
        return { locked: false };
      };

      return (
        <main
          aria-labelledby="bootstrap-h1"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--paper)', // D-57: opaque, no glass
            color: 'var(--ink)',
            overflow: 'auto',
          }}
        >
          <div style={{ maxWidth: 720, width: '100%', margin: '0 auto', padding: '48px 32px 64px' }}>
            <h1
              id="bootstrap-h1"
              style={{
                font: '600 20px var(--display-font)',
                color: 'var(--ink)',
                marginBottom: 24,
              }}
            >
              Set up claude-pptx-design
            </h1>

            {regressedRequired.length > 0 && (
              <div
                role="alert"
                style={{
                  background: 'rgba(226, 106, 106, 0.08)',
                  border: '1px solid var(--err)',
                  borderRadius: 8,
                  padding: 16,
                  marginBottom: 24,
                  color: 'var(--err)',
                  font: '400 14px var(--sans-font)',
                }}
              >
                {regressedRequired.map((d) => `${DISPLAY_NAMES[d.name]} was removed since your last session. Reinstall to continue.`).join(' ')}
              </div>
            )}

            {regressedOptional.length > 0 && regressedRequired.length === 0 && (
              <div
                style={{
                  background: 'rgba(224, 168, 74, 0.10)',
                  border: '1px solid var(--warn)',
                  borderRadius: 8,
                  padding: 16,
                  marginBottom: 24,
                  color: 'var(--warn)',
                  font: '400 14px var(--sans-font)',
                }}
              >
                LibreOffice is missing — PPTX export still works via Playwright.
              </div>
            )}

            {status === null ? (
              <div style={{ color: 'var(--muted)', font: '400 14px var(--sans-font)' }}>
                Probing your environment…
              </div>
            ) : (
              <ul role="list" style={{ listStyle: 'none', padding: 0, margin: 0, border: '1px solid var(--rule)', borderRadius: 12, overflow: 'hidden' }}>
                {rows.map((row, idx) => {
                  const { locked, reason } = isLocked(idx);
                  return <BootstrapRow key={row.name} row={row} isLocked={locked} lockedReason={reason} />;
                })}
              </ul>
            )}

            {allRequiredGreen && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 32 }}>
                <button
                  type="button"
                  onClick={onAllRequiredGreen}
                  style={{
                    font: '600 14px var(--sans-font)',
                    color: '#fff',
                    background: 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
                    border: 'none',
                    borderRadius: 8,
                    padding: '12px 24px',
                    cursor: 'pointer',
                  }}
                >
                  Continue to gallery
                </button>
              </div>
            )}
          </div>
        </main>
      );
    }
    ```

    **Notes:**
    - `BOOT-04 (no skip path):** there is **no** "Skip setup" button anywhere in the JSX. The Continue button only renders when `status?.ok === true` (all required deps green). Verify by grep: zero matches for `'Skip'`.
    - **`auth-not-configured`** is a Phase-2 ACP error code surfaced via `acp:error`. Phase 3 BOOT-04 indirectly handles it: an ACP child failing to spawn during Workspace use is a separate concern from bootstrap-dep gating. The UI-SPEC §"Bootstrap auth-not-configured" copy is reserved for a future iteration where bootstrap also probes ACP auth. **Phase 3 ships without that surface** — the auth-not-configured event lives in workspace error UI (not in this plan). Document deviation in summary.
    - **D-52 locking:** the `isLocked(idx)` left-to-right walk respects BOOT-03 order because main-side `probe-status.ts` returns rows in `ALL_DEPS_IN_ORDER` (Plan 04 Task 1). Once a required row is `ok`, downstream required rows unlock; optional `libreoffice` is never locked.
    - **Initial probe call:** `void window.electronAPI.bootstrapProbe().then(setStatus)` runs once on mount. This is in addition to the push-event subscription — Plan 06's `did-finish-load` push may have fired before the renderer mounted; the initial invoke catches up.
  </action>

  <acceptance_criteria>
    - File `src/renderer/components/bootstrap/BootstrapView.tsx` exists, exports `BootstrapView`
    - `rtk grep -c "Set up claude-pptx-design" src/renderer/components/bootstrap/BootstrapView.tsx` returns 1
    - `rtk grep -c "Continue to gallery" src/renderer/components/bootstrap/BootstrapView.tsx` returns 1
    - `rtk grep -c "onBootstrapStatus" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 1
    - `rtk grep -c "onBootstrapInstallLine" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 1
    - `rtk grep -c "onBootstrapInstallDone" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 1
    - `rtk grep -c "bootstrapProbe" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 1 (initial invoke)
    - `rtk grep -c "return () => {" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 1 (cleanup with all three offs)
    - `rtk grep -c "offStatus()\\|offLine()\\|offDone()" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 3
    - `rtk grep -c "Skip" src/renderer/components/bootstrap/BootstrapView.tsx` returns 0 (BOOT-04 invariant)
    - `rtk grep -c "isLocked" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 2 (D-52 locking)
    - `rtk grep -c "Install .* first" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 1 (locked tooltip copy)
    - `rtk grep -c "regressedRequired\\|regressedOptional" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 4
    - `rtk grep -c "background: 'var(--paper)'" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 1 (D-57 opaque)
    - `rtk grep -c "role=\"alert\"" src/renderer/components/bootstrap/BootstrapView.tsx` returns ≥ 1 (regressed banner a11y)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>BootstrapView subscribes to all three push channels with cleanup, renders rows in BOOT-03 order with left-to-right locking, gates Continue button on allRequiredGreen, surfaces regressed banners; no skip path; opaque --paper background.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Renderer → main IPC | Renderer dispatches `bootstrapInstall(dep)` etc.; Plan 04 validates `dep` server-side |
| Main → renderer push | Help-text markdown source + install log lines arrive in renderer; renderer must sanitize/escape |
| Renderer DOM | `dangerouslySetInnerHTML` for help-text only — sanitization gate is markdown-it `html: false` |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-03-25 | Tampering | Help-text markdown contains `<script>` | mitigate | `markdown-it` configured with `html: false` — raw HTML escaped to text. Plan 04 Task 3 acceptance criterion grep enforces no embedded HTML in source files. Belt-and-suspenders: executor MAY add DOMPurify but is not required to. |
| T-03-26 | Injection | Install log line contains terminal control sequence (ANSI/VT100) that overwrites/clobbers DOM | mitigate | InstallLogPane renders lines via `<div>{l.line}</div>` — React text node auto-escaping prevents HTML injection. ANSI sequences render as inert text characters. |
| T-03-27 | Denial of service | Misbehaving installer floods stdout, log array grows unbounded | mitigate | `MAX_LOG_PER_DEP = 200` ring buffer in `bootstrap-store.ts` (Task 1). Old lines drop oldest; UI memory bounded. |
| T-03-28 | Tampering | Renderer malicious code replaces `window.electronAPI` to forge BootstrapStatusPayload | accept | contextIsolation + frozen `Object.freeze({...})` in preload prevent override. Pure-renderer attacks have no useful target without the IPC bridge. |
| T-03-29 | Spoofing | Help cache returns wrong dep's text | mitigate | `Map<DepName, string>` keyed by closed union; cache populated via `bootstrapGetHelp(dep)` in HelpText useEffect with the same `dep` key. |
| T-03-30 | Information disclosure | Help text accidentally leaks user paths | accept | Help text is hand-authored and version-controlled (Plan 04 Task 3); no runtime data interpolated. |
| T-03-31 | Bypass | Renderer flips `view = 'gallery'` without all-required-green | mitigate | The Continue button only renders when `status?.ok === true` (acceptance criterion). Plan 06's app-shell store ALSO independently checks `status.ok` before allowing the bootstrap → gallery transition (defense in depth). |

</threat_model>

<verification>
- `rtk pnpm lint` exits 0
- `rtk pnpm build` exits 0
- All 5 new files exist (1 store + 4 components)
- markdown-it dependency added; pnpm-lock.yaml updated
- HTML rendering uses `html: false` (markdown-it init flag)
- Install log uses React text nodes (no `dangerouslySetInnerHTML`)
- No "Skip" affordance anywhere in BootstrapView (BOOT-04)
- Continue gate reads `status?.ok` (computed in main per missingRequired.length === 0)
</verification>

<success_criteria>
- markdown-it@^14 + @types/markdown-it added
- bootstrap-store.ts: typed Zustand slice with bounded log ring buffer + expanded-deps Set
- HelpText: sanitized markdown render; html:false; loads from bootstrap:get-help
- InstallLogPane: text-node line rendering; auto-scroll; stream-color differentiation
- BootstrapRow: bullet + name + description + Install/Cancel button with disabled lock + expandable help/log
- BootstrapView: Pattern B subscribers with cleanup; rows in BOOT-03 order; left-to-right lock; regressed banners; Continue gate
- No skip path (BOOT-04)
- pnpm lint + build green
</success_criteria>

<output>
After completion, create `.planning/phases/03-end-to-end-path/03-05-bootstrap-ui-SUMMARY.md` summarizing: deps added, 5 files written, sanitization stance (markdown-it html:false), bounded ring buffer size, locked-row gate semantics, deferred items (auth-not-configured surface and inline cancel-confirm — both Phase 4 polish).
</output>
