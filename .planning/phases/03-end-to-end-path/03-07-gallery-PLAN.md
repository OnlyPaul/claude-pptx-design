---
phase: 03-end-to-end-path
plan: 07
type: execute
wave: 3
depends_on: ["03-01", "03-03", "03-06"]
files_modified:
  - src/main/ipc.ts
  - src/main/index.ts
  - src/preload/index.ts
  - src/renderer/components/gallery/GalleryView.tsx
  - src/renderer/components/gallery/DeckCard.tsx
  - src/renderer/components/gallery/EmptyState.tsx
  - src/renderer/components/gallery/CoverFallback.tsx
  - src/renderer/store/gallery-store.ts
  - src/renderer/App.tsx
  - src/renderer/theme.css
autonomous: true
requirements: [GALLERY-01, GALLERY-02, SESSION-04]
tags: [gallery, decks, thumbnails, warm-badge, empty-state]

must_haves:
  truths:
    - "GalleryView lists every directory under output/<slug>/ that contains presentation.html (GALLERY-01)"
    - "Each DeckCard shows: humanized title (slug minus YYYY-MM-DD prefix if present), thumbnail (output/<slug>/screenshots/slide-01.png served via Phase-2 localhost server) OR CoverFallback SVG, relative timestamp from presentation.html mtime (D-59, D-60, GALLERY-01)"
    - "Cards are sorted by mtime descending (most-recently-edited first)"
    - "Each DeckCard renders a 6px warm dot (D-61) in --ok when sessionStatusStore reports state IDLE or STREAMING for that slug; pulsing when SPAWNING; nothing otherwise (SESSION-04)"
    - "Clicking a card calls useAppShellStore.openWorkspaceForSlug(slug) (D-69)"
    - "When zero decks exist, EmptyState renders with hero copy 'No presentations yet' and a 'Create your first deck' CTA (GALLERY-02, D-62)"
    - "When ≥1 deck exists, the titlebar's 'Create new' button is the sole entry point for new decks (D-62)"
    - "New main-side IPC `gallery:list` returns Array<{ slug; mtime; hasThumb }>; main-side filters to dirs containing presentation.html and reads mtime + screenshots/slide-01.png existence"
    - "CoverFallback renders an inline SVG with the deck slug as text over an aurora-themed gradient (D-59 fallback)"
    - "Clicking 'Create new' (titlebar OR empty-state) routes to a composer entry point — Phase 3 implementation: open workspace with slug=null (composer-first state managed in Plan 08); App.tsx wires the click"
  artifacts:
    - path: "src/renderer/components/gallery/GalleryView.tsx"
      provides: "Container — fetches deck list, subscribes to session-status-store, renders grid or empty"
      exports: ["GalleryView"]
    - path: "src/renderer/components/gallery/DeckCard.tsx"
      provides: "Card with thumbnail + title + timestamp + warm dot"
      exports: ["DeckCard"]
    - path: "src/renderer/components/gallery/EmptyState.tsx"
      provides: "Centered hero + CTA when zero decks"
      exports: ["EmptyState"]
    - path: "src/renderer/components/gallery/CoverFallback.tsx"
      provides: "Inline SVG generator for missing thumbnails"
      exports: ["CoverFallback"]
    - path: "src/renderer/store/gallery-store.ts"
      provides: "Zustand slice — decks: Array<DeckMeta>, refresh()"
      exports: ["useGalleryStore"]
    - path: "src/main/ipc.ts"
      provides: "Adds CHANNELS.galleryList + IpcDeps.galleryList"
      contains: "galleryList: 'gallery:list'"
    - path: "src/main/index.ts"
      provides: "Implements galleryList handler reading output/<slug>/ dirs"
      contains: "galleryList:.*async"
  key_links:
    - from: "src/renderer/components/gallery/GalleryView.tsx"
      to: "window.electronAPI.galleryList"
      via: "fetch on mount + on view re-entry"
      pattern: "galleryList\\(\\)"
    - from: "src/renderer/components/gallery/DeckCard.tsx"
      to: "useSessionStatusStore"
      via: "selector reads stateBySlug[slug] for warm dot"
      pattern: "useSessionStatusStore"
    - from: "src/renderer/components/gallery/DeckCard.tsx"
      to: "Phase-2 localhost HTTP server"
      via: "<img src='http://127.0.0.1:{port}/{slug}/screenshots/slide-01.png'>"
      pattern: "127\\.0\\.0\\.1.*screenshots/slide-01"
---

<objective>
Build the gallery surface: list decks from `output/<slug>/`, render thumbnail cards with humanized titles, relative timestamps, and warm-session dots; show an empty state when no decks exist. Add a small main-process IPC handler (`gallery:list`) that scans the filesystem and returns deck metadata. The card click handler routes via the app-shell store to a workspace state where the slug is set; Plan 08 owns the workspace surface itself.

Purpose: GALLERY-01 (gallery cards with thumbnails + last-edited timestamps), GALLERY-02 (Open / Create new actions + empty state), SESSION-04 (warm badge on gallery cards). With Plan 06 routing into a placeholder gallery, this plan replaces the placeholder with the real surface.
Output: Real gallery view replacing Plan 06's placeholder; deck metadata IPC; Zustand slice for the deck list; warm-dot subscription; empty state; Create-new affordances.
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
@design/components/gallery.jsx
@design/components/deck-thumb.jsx

<interfaces>
<!-- Available after Plans 01-06. -->

From src/main/ipc.ts (Plan 03):
```typescript
export interface IpcDeps {
  // ... existing fields
  // Plan 07 will add: galleryList?: () => Promise<DeckMeta[]>;
}
```

From src/renderer/store/app-shell.ts (Plan 06):
```typescript
useAppShellStore: { view, activeSlug, setView, setActiveSlug, openWorkspaceForSlug, goToGallery };
```

From src/renderer/store/session-status-store.ts (Plan 06):
```typescript
useSessionStatusStore: {
  stateBySlug: Record<string, SessionState>,
  apply, getState
};
```

From src/main/http-server.ts (Phase 2 — Plan 02-05 D-37/D-38):
- Serves `output/` over `127.0.0.1:<port>` with path-traversal guard
- Path `<slug>/screenshots/slide-01.png` is fetchable from renderer

UI-SPEC required strings (verbatim):
- Empty hero: "No presentations yet"
- Empty body: "Click Create your first deck to start a guided session with the deck agent."
- Empty CTA: "Create your first deck"
- Warm-dot tooltip: "Session warm" / "Spawning agent…"

DeckMeta target shape:
```typescript
export interface DeckMeta {
  slug: string;        // directory name under output/
  mtime: number;       // unix-ms of presentation.html
  hasThumb: boolean;   // screenshots/slide-01.png exists
}
```
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <name>Task 1: Add gallery:list IPC + main-side handler + preload entry (D-59, D-60, GALLERY-01)</name>
  <files>src/main/ipc.ts, src/main/index.ts, src/preload/index.ts</files>

  <read_first>
    - src/main/ipc.ts (Plan 03 output — current CHANNELS, IpcDeps, registerIpc shape)
    - src/main/index.ts (Plan 06 output — current did-finish-load + IpcDeps wiring; this task only adds galleryList field)
    - src/main/http-server.ts (Phase 2 — confirm `output/` is the static root; we just read filesystem here, not via the HTTP server)
    - src/preload/index.ts (Plan 03 output — current Pattern A entries; mirror)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-59, D-60
    - .planning/phases/02-transport-backbone/02-CONTEXT.md D-38 (path-traversal guard in HTTP server — main-side filesystem read here MUST also resolve absolute paths and never allow `..` traversal — though slug is constrained to one segment by the directory iteration anyway)
  </read_first>

  <action>
    **1. Extend `src/main/ipc.ts`:**

    Add to `CHANNELS`:
    ```typescript
    galleryList: 'gallery:list',
    ```
    Add to `IpcDeps`:
    ```typescript
    galleryList?: () => Promise<DeckMeta[]>;
    ```
    Add the `DeckMeta` payload type at the top of the file:
    ```typescript
    export interface DeckMeta {
      slug: string;
      mtime: number;
      hasThumb: boolean;
    }
    ```
    Add the registration in `registerIpc`:
    ```typescript
    ipcMain.handle(CHANNELS.galleryList, async () => {
      if (deps.galleryList) return deps.galleryList();
      return [];
    });
    ```

    **2. Extend `src/preload/index.ts`:**

    Add to the typed `electronAPI` literal:
    ```typescript
    galleryList: () => ipcRenderer.invoke('gallery:list') as Promise<DeckMeta[]>,
    ```
    Import `DeckMeta` from `'../main/ipc'` (type-only import, mirroring Plan 03 pattern).

    **3. Implement the handler in `src/main/index.ts`:**

    Add an imports block:
    ```typescript
    import { promises as fsp } from 'node:fs';
    // path is already imported in Phase 2; reuse
    import type { DeckMeta } from './ipc';
    ```
    Add a helper:
    ```typescript
    async function listDecks(repoRoot: string): Promise<DeckMeta[]> {
      const outputRoot = path.join(repoRoot, 'output');
      let entries;
      try {
        entries = await fsp.readdir(outputRoot, { withFileTypes: true });
      } catch (err) {
        // output/ may not exist yet; return empty.
        void logLine('INFO', '[gallery]', `output/ not readable: ${String(err)}`);
        return [];
      }
      const decks: DeckMeta[] = [];
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const slug = entry.name;
        // Defense in depth: reject anything containing path separators or starting with '.'
        if (slug.startsWith('.') || slug.includes('/') || slug.includes('\\')) continue;
        const presentationPath = path.join(outputRoot, slug, 'presentation.html');
        try {
          const stat = await fsp.stat(presentationPath);
          if (!stat.isFile()) continue;
          let hasThumb = false;
          try {
            const thumbStat = await fsp.stat(path.join(outputRoot, slug, 'screenshots', 'slide-01.png'));
            hasThumb = thumbStat.isFile();
          } catch { /* no thumb is fine */ }
          decks.push({ slug, mtime: stat.mtimeMs, hasThumb });
        } catch {
          // No presentation.html — skip this directory (mid-generation deck or not a deck dir).
        }
      }
      // Sort by mtime descending (newest first).
      decks.sort((a, b) => b.mtime - a.mtime);
      return decks;
    }
    ```

    Wire the handler into `registerIpc`:
    ```typescript
    galleryList: async () => listDecks(repoRoot),
    ```
    (`repoRoot` is already in scope from Phase 2 wiring.)

    **4. Stub safety check:** confirm via `rtk grep -c "shell: true" src/main/index.ts` returns 0 — no shell expansion in this listing path.
  </action>

  <acceptance_criteria>
    - `rtk grep -c "galleryList: 'gallery:list'" src/main/ipc.ts` returns 1
    - `rtk grep -c "export interface DeckMeta" src/main/ipc.ts` returns 1
    - `rtk grep -c "ipcMain.handle(CHANNELS.galleryList" src/main/ipc.ts` returns 1
    - `rtk grep -c "galleryList:" src/preload/index.ts` returns 1
    - `rtk grep -c "ipcRenderer.invoke('gallery:list')" src/preload/index.ts` returns 1
    - `rtk grep -c "async function listDecks" src/main/index.ts` returns 1
    - `rtk grep -c "presentation.html" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "screenshots.*slide-01.png\\|'screenshots', 'slide-01.png'" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "slug.startsWith('.')\\|slug.includes('/')\\|slug.includes('\\\\\\\\')" src/main/index.ts` returns ≥ 1 (defense-in-depth slug guard)
    - `rtk grep -c "decks.sort((a, b) => b.mtime - a.mtime)" src/main/index.ts` returns 1
    - `rtk grep -c "galleryList: async () => listDecks" src/main/index.ts` returns 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>gallery:list channel declared, preload exposes typed invoke, main reads output/ filtering for presentation.html, sorts by mtime desc, includes defense-in-depth slug validation; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 2: Implement gallery-store.ts + CoverFallback.tsx + EmptyState.tsx + DeckCard.tsx (D-59, D-60, D-61, D-62)</name>
  <files>src/renderer/store/gallery-store.ts, src/renderer/components/gallery/CoverFallback.tsx, src/renderer/components/gallery/EmptyState.tsx, src/renderer/components/gallery/DeckCard.tsx</files>

  <read_first>
    - src/main/ipc.ts (DeckMeta type after Task 1)
    - src/renderer/store/viewer-store.ts (Phase 2 — for `currentPort` selector pattern; we need it for thumbnail URL construction)
    - src/renderer/store/session-status-store.ts (Plan 06 — `stateBySlug` for warm dot)
    - src/renderer/store/app-shell.ts (Plan 06 — `openWorkspaceForSlug` for click handler)
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §"Component Inventory" §"Interaction Contracts" (warm dot 6px, hover lift 120ms, focus ring 2px var(--accent-edge)), §Color (deck-card on glass-strong, hover shadow expands), §Typography (card title 14·600 ellipsis, timestamp 12·400 muted), §Copywriting (warm-dot tooltips)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/components/gallery/CoverFallback.tsx" (no analog)
    - design/components/gallery.jsx + design/components/deck-thumb.jsx (visual reference; do NOT copy classes verbatim — use UI-SPEC tokens)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-59 (thumb source), D-60 (card content), D-61 (warm dot mechanics), D-62 (Create new CTA)
  </read_first>

  <action>
    Create four new files.

    **1. `src/renderer/store/gallery-store.ts`:**
    ```typescript
    import { create } from 'zustand';
    import type { DeckMeta } from '../../main/ipc';

    export interface GalleryState {
      decks: DeckMeta[];
      isLoading: boolean;
      lastError: string | null;
      refresh: () => Promise<void>;
    }

    export const useGalleryStore = create<GalleryState>((set) => ({
      decks: [],
      isLoading: false,
      lastError: null,
      refresh: async () => {
        set({ isLoading: true, lastError: null });
        try {
          const decks = await window.electronAPI.galleryList();
          set({ decks, isLoading: false });
        } catch (err) {
          set({ isLoading: false, lastError: String(err) });
        }
      },
    }));
    ```

    **2. `src/renderer/components/gallery/CoverFallback.tsx`** (D-59 fallback):
    ```typescript
    import type { ReactElement } from 'react';

    interface CoverFallbackProps { slug: string }

    /**
     * Inline SVG generator for missing thumbnails. Renders the deck slug as
     * display-font text over an aurora-themed gradient. Pure render; no IPC.
     */
    export function CoverFallback({ slug }: CoverFallbackProps): ReactElement {
      const display = humanizeSlug(slug);
      // 1920x1080 viewBox matches verifier output dimensions for visual parity.
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 1920 1080"
          preserveAspectRatio="xMidYMid slice"
          style={{ width: '100%', height: '100%', display: 'block' }}
          aria-label={`Cover placeholder for ${display}`}
        >
          <defs>
            <linearGradient id={`grad-${slug}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#060914" />
              <stop offset="50%" stopColor="#0e1224" />
              <stop offset="100%" stopColor="#050810" />
            </linearGradient>
            <radialGradient id={`bloom-${slug}`} cx="22%" cy="30%" r="60%">
              <stop offset="0%" stopColor="rgba(110, 138, 255, 0.42)" />
              <stop offset="100%" stopColor="rgba(110, 138, 255, 0)" />
            </radialGradient>
          </defs>
          <rect width="1920" height="1080" fill={`url(#grad-${slug})`} />
          <rect width="1920" height="1080" fill={`url(#bloom-${slug})`} />
          <text
            x="960"
            y="540"
            textAnchor="middle"
            dominantBaseline="middle"
            fontFamily="Bricolage Grotesque, system-ui, sans-serif"
            fontWeight="600"
            fontSize="120"
            fill="#f5f6f9"
          >
            {display}
          </text>
        </svg>
      );
    }

    /** Drop a leading YYYY-MM-DD- date prefix and title-case the rest with hyphen→space. */
    export function humanizeSlug(slug: string): string {
      const noDate = slug.replace(/^\d{4}-\d{2}-\d{2}-/, '');
      const words = noDate.replace(/-/g, ' ').trim();
      return words.replace(/\b\w/g, (c) => c.toUpperCase());
    }
    ```

    **3. `src/renderer/components/gallery/EmptyState.tsx`** (D-62):
    ```typescript
    import type { ReactElement } from 'react';

    interface EmptyStateProps { onCreateNew: () => void; }

    export function EmptyState({ onCreateNew }: EmptyStateProps): ReactElement {
      return (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 24,
            padding: '48px 32px',
          }}
        >
          {/* Subtle illustration: small SVG of stacked slides; restrained. */}
          <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
            <rect x="14" y="20" width="68" height="48" rx="6" fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.28)" />
            <rect x="22" y="28" width="68" height="48" rx="6" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.28)" />
            <rect x="30" y="36" width="68" height="48" rx="6" fill="rgba(255,255,255,0.26)" stroke="rgba(255,255,255,0.28)" />
          </svg>
          <h1
            style={{
              font: '600 28px var(--display-font)',
              color: 'var(--paper)', // gallery is over the aurora desktop, not the light pane
              margin: 0,
              textAlign: 'center',
            }}
          >
            No presentations yet
          </h1>
          <p
            style={{
              font: '400 14px var(--sans-font)',
              color: 'var(--muted-soft)',
              maxWidth: 480,
              textAlign: 'center',
              margin: 0,
            }}
          >
            Click Create your first deck to start a guided session with the deck agent.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            style={{
              font: '600 14px var(--sans-font)',
              color: '#fff',
              background: 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
              border: 'none',
              borderRadius: 8,
              padding: '12px 24px',
              cursor: 'pointer',
              marginTop: 8,
            }}
          >
            Create your first deck
          </button>
        </div>
      );
    }
    ```

    **4. `src/renderer/components/gallery/DeckCard.tsx`** (D-59, D-60, D-61):
    ```typescript
    import { useState } from 'react';
    import type { ReactElement } from 'react';
    import { useViewerStore } from '../../store/viewer-store';
    import { useSessionStatusStore } from '../../store/session-status-store';
    import { CoverFallback, humanizeSlug } from './CoverFallback';
    import type { DeckMeta, SessionState } from '../../../main/ipc';

    interface DeckCardProps {
      deck: DeckMeta;
      onOpen: (slug: string) => void;
    }

    function relativeTime(mtime: number): string {
      const now = Date.now();
      const diff = (now - mtime) / 1000;
      if (diff < 60) return 'just now';
      if (diff < 3600) return `${Math.round(diff / 60)} minutes ago`;
      if (diff < 86400) return `${Math.round(diff / 3600)} hours ago`;
      if (diff < 86400 * 2) return 'yesterday';
      if (diff < 86400 * 7) return `${Math.round(diff / 86400)} days ago`;
      const d = new Date(mtime);
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }

    function dotForState(state: SessionState | undefined): { color: string; pulse: boolean; tooltip: string } | null {
      if (!state) return null;
      if (state === 'IDLE' || state === 'STREAMING' || state === 'TOOL_PENDING') {
        return { color: 'var(--ok)', pulse: false, tooltip: 'Session warm' };
      }
      if (state === 'SPAWNING') {
        return { color: 'var(--ok)', pulse: true, tooltip: 'Spawning agent…' };
      }
      // TTL_PENDING, SHUTTING_DOWN, KILLED — no dot
      return null;
    }

    export function DeckCard({ deck, onOpen }: DeckCardProps): ReactElement {
      const port = useViewerStore((s) => s.currentPort);
      const sessionState = useSessionStatusStore((s) => s.stateBySlug[deck.slug]);
      const dot = dotForState(sessionState);
      const [thumbErrored, setThumbErrored] = useState(false);

      const showThumb = deck.hasThumb && port !== null && !thumbErrored;
      const thumbUrl = port !== null
        ? `http://127.0.0.1:${port}/${encodeURIComponent(deck.slug)}/screenshots/slide-01.png`
        : null;

      return (
        <button
          type="button"
          onClick={() => onOpen(deck.slug)}
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--glass-strong)',
            backdropFilter: 'blur(20px) saturate(1.4)',
            WebkitBackdropFilter: 'blur(20px) saturate(1.4)',
            border: '1px solid var(--glass-edge)',
            borderRadius: 12,
            overflow: 'hidden',
            padding: 0,
            textAlign: 'left',
            cursor: 'pointer',
            color: 'var(--paper)',
            boxShadow: '0 1px 0 rgba(255,255,255,0.18) inset, 0 8px 24px rgba(0,0,0,0.35)',
            transition: 'box-shadow 120ms ease-out',
            minHeight: 240,
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.boxShadow =
              '0 1px 0 rgba(255,255,255,0.18) inset, 0 16px 40px rgba(0,0,0,0.45)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.boxShadow =
              '0 1px 0 rgba(255,255,255,0.18) inset, 0 8px 24px rgba(0,0,0,0.35)';
          }}
          onFocus={(e) => {
            (e.currentTarget as HTMLElement).style.outline = '2px solid var(--accent-edge)';
            (e.currentTarget as HTMLElement).style.outlineOffset = '2px';
          }}
          onBlur={(e) => {
            (e.currentTarget as HTMLElement).style.outline = 'none';
          }}
        >
          <div style={{ position: 'relative', aspectRatio: '16 / 9', background: '#0a0d18' }}>
            {showThumb && thumbUrl ? (
              <img
                src={thumbUrl}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                onError={() => setThumbErrored(true)}
              />
            ) : (
              <CoverFallback slug={deck.slug} />
            )}
            {dot && (
              <span
                role="img"
                aria-label={dot.tooltip}
                title={dot.tooltip}
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: dot.color,
                  animation: dot.pulse ? 'warm-dot-pulse 1.2s ease-in-out infinite' : 'none',
                }}
              />
            )}
          </div>
          <div style={{ padding: 16 }}>
            <div
              style={{
                font: '600 14px var(--sans-font)',
                color: 'var(--paper)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {humanizeSlug(deck.slug)}
            </div>
            <div
              style={{
                font: '400 12px var(--sans-font)',
                color: 'var(--muted-soft)',
                marginTop: 4,
              }}
            >
              {relativeTime(deck.mtime)}
            </div>
          </div>
        </button>
      );
    }
    ```

    **Add the pulse keyframe** to `src/renderer/theme.css` (small extension to Plan 01's theme — verify it doesn't already exist):
    ```css
    @keyframes warm-dot-pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }
    @media (prefers-reduced-motion: reduce) {
      @keyframes warm-dot-pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 1; }
      }
    }
    ```
    (Plan 01's reduced-motion media-query already nullifies the animation; the explicit override of the @keyframes block here is belt-and-suspenders.)
  </action>

  <acceptance_criteria>
    - File `src/renderer/store/gallery-store.ts` exists, exports `useGalleryStore` with `decks`, `isLoading`, `refresh`
    - File `src/renderer/components/gallery/CoverFallback.tsx` exists, exports `CoverFallback` and `humanizeSlug`
    - `rtk grep -c "viewBox=\"0 0 1920 1080\"" src/renderer/components/gallery/CoverFallback.tsx` returns ≥ 1
    - `rtk grep -c "Bricolage Grotesque" src/renderer/components/gallery/CoverFallback.tsx` returns ≥ 1
    - `rtk grep -c "humanizeSlug\\b" src/renderer/components/gallery/CoverFallback.tsx` returns ≥ 2
    - File `src/renderer/components/gallery/EmptyState.tsx` exists, exports `EmptyState`
    - `rtk grep -c "No presentations yet" src/renderer/components/gallery/EmptyState.tsx` returns 1
    - `rtk grep -c "Create your first deck" src/renderer/components/gallery/EmptyState.tsx` returns ≥ 2
    - File `src/renderer/components/gallery/DeckCard.tsx` exists, exports `DeckCard`
    - `rtk grep -c "screenshots/slide-01.png" src/renderer/components/gallery/DeckCard.tsx` returns ≥ 1
    - `rtk grep -c "useSessionStatusStore" src/renderer/components/gallery/DeckCard.tsx` returns ≥ 1
    - `rtk grep -c "encodeURIComponent" src/renderer/components/gallery/DeckCard.tsx` returns ≥ 1 (slug URL safety)
    - `rtk grep -c "Session warm\\|Spawning agent" src/renderer/components/gallery/DeckCard.tsx` returns ≥ 2
    - `rtk grep -c "warm-dot-pulse" src/renderer/components/gallery/DeckCard.tsx" src/renderer/theme.css | head` returns ≥ 2
    - `rtk grep -c "warm-dot-pulse" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "@keyframes warm-dot-pulse" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "aspect-ratio.*16 / 9\\|aspectRatio: '16 / 9'" src/renderer/components/gallery/DeckCard.tsx` returns ≥ 1
    - `rtk grep -c "onError={() => setThumbErrored" src/renderer/components/gallery/DeckCard.tsx` returns ≥ 1 (graceful fallback if thumb fetch fails)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>gallery-store + CoverFallback + EmptyState + DeckCard exist; warm dot reads sessionStatusStore with pulse-on-SPAWNING; thumb URL uses encoded slug; fallback renders SVG; copy matches UI-SPEC verbatim.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 3: Implement GalleryView.tsx + wire into App.tsx (GALLERY-01, GALLERY-02, D-69)</name>
  <files>src/renderer/components/gallery/GalleryView.tsx, src/renderer/App.tsx</files>

  <read_first>
    - src/renderer/store/gallery-store.ts (Task 2 output)
    - src/renderer/store/app-shell.ts (Plan 06 output — `openWorkspaceForSlug`)
    - src/renderer/components/gallery/{DeckCard,EmptyState,CoverFallback}.tsx (Task 2 outputs)
    - src/renderer/App.tsx (Plan 06 output — current view switcher with placeholder gallery div to replace)
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §"Spacing Scale" (gallery grid gutter 32px), §"Component Inventory", §"Interaction Contracts" (gallery card focus + hover lift)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-62, D-69
  </read_first>

  <action>
    **1. Create `src/renderer/components/gallery/GalleryView.tsx`:**
    ```typescript
    import { useEffect } from 'react';
    import type { ReactElement } from 'react';
    import { useGalleryStore } from '../../store/gallery-store';
    import { useAppShellStore } from '../../store/app-shell';
    import { DeckCard } from './DeckCard';
    import { EmptyState } from './EmptyState';

    interface GalleryViewProps {
      onCreateNew: () => void; // titlebar OR empty-state both call this
    }

    export function GalleryView({ onCreateNew }: GalleryViewProps): ReactElement {
      const decks = useGalleryStore((s) => s.decks);
      const isLoading = useGalleryStore((s) => s.isLoading);
      const refresh = useGalleryStore((s) => s.refresh);
      const openWorkspaceForSlug = useAppShellStore((s) => s.openWorkspaceForSlug);

      // Refresh on mount + every time the user returns to gallery from workspace.
      // Plan 06's view switcher remounts GalleryView on view changes, so a single
      // mount-effect catches both cases.
      useEffect(() => {
        void refresh();
      }, [refresh]);

      if (isLoading && decks.length === 0) {
        return (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted-soft)', font: '400 14px var(--sans-font)' }}>
            Loading decks…
          </div>
        );
      }

      if (decks.length === 0) {
        return <EmptyState onCreateNew={onCreateNew} />;
      }

      return (
        <main
          aria-label="Gallery"
          style={{
            flex: 1,
            overflow: 'auto',
            padding: '32px',
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 32,
              maxWidth: 1440,
              margin: '0 auto',
            }}
          >
            {decks.map((deck) => (
              <DeckCard key={deck.slug} deck={deck} onOpen={openWorkspaceForSlug} />
            ))}
          </div>
        </main>
      );
    }
    ```

    **2. Update `src/renderer/App.tsx`** — replace the gallery placeholder JSX with the real `GalleryView`:

    Imports:
    ```typescript
    import { GalleryView } from './components/gallery/GalleryView';
    ```

    In the JSX where `view === 'gallery'`, replace:
    ```jsx
    <div style={{ ... }}>Gallery placeholder — wired in Plan 07</div>
    ```
    with:
    ```jsx
    <GalleryView onCreateNew={onCreateNewDeck} />
    ```

    Add `onCreateNewDeck` handler at the top of the App component:
    ```typescript
    const onCreateNewDeck = (): void => {
      // Plan 08 owns the composer — until then, route to workspace with a null slug.
      // The Workspace view (Plan 08) renders the composer-first state when activeSlug is null.
      useAppShellStore.getState().setActiveSlug(null);
      useAppShellStore.getState().setView('workspace');
    };
    ```

    Update the `Titlebar`'s `onCreateNew` prop to use `onCreateNewDeck` instead of the Plan-06 stub.

    **3. Spot-check Phase-2 D-46 invariant:** `rtk grep -c "assets/viewer.html\\|assets/deck-stage.js" src/renderer/components/gallery` returns 0 — gallery does NOT touch the viewer contract.
  </action>

  <acceptance_criteria>
    - File `src/renderer/components/gallery/GalleryView.tsx` exists, exports `GalleryView`
    - `rtk grep -c "useGalleryStore" src/renderer/components/gallery/GalleryView.tsx` returns ≥ 1
    - `rtk grep -c "openWorkspaceForSlug" src/renderer/components/gallery/GalleryView.tsx` returns ≥ 1
    - `rtk grep -c "void refresh()" src/renderer/components/gallery/GalleryView.tsx` returns ≥ 1
    - `rtk grep -c "<EmptyState " src/renderer/components/gallery/GalleryView.tsx` returns ≥ 1
    - `rtk grep -c "<DeckCard " src/renderer/components/gallery/GalleryView.tsx` returns ≥ 1
    - `rtk grep -c "minmax(280px, 1fr)" src/renderer/components/gallery/GalleryView.tsx` returns ≥ 1 (responsive grid)
    - `rtk grep -c "import { GalleryView }" src/renderer/App.tsx` returns 1
    - `rtk grep -c "Gallery placeholder" src/renderer/App.tsx` returns 0 (placeholder gone)
    - `rtk grep -c "<GalleryView" src/renderer/App.tsx` returns ≥ 1
    - `rtk grep -c "onCreateNewDeck" src/renderer/App.tsx` returns ≥ 2
    - `rtk grep -c "assets/viewer.html\\|assets/deck-stage.js" src/renderer/components/gallery" 2>/dev/null` returns 0 (D-46 invariant)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>GalleryView fetches deck list on mount, renders responsive grid with DeckCards or EmptyState, wires Create-new through to App.tsx; App.tsx replaces Plan-06 placeholder with real GalleryView; lint+build green.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Renderer → main `gallery:list` | Renderer triggers a filesystem read; main controls scope |
| Main → renderer payload | Slug strings flow back; renderer assembles URLs to localhost server |
| Renderer → localhost HTTP server | Thumbnail `<img src="http://127.0.0.1:.../slug/screenshots/slide-01.png">` — server enforces path containment |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-03-37 | Tampering | Symlinked `output/<slug>` pointing outside `output/` could leak path | mitigate | `listDecks` only walks one level (`fsp.readdir` non-recursive) and matches against `path.join(outputRoot, slug, ...)`. Slug guard rejects path-separators and dotfiles (Task 1 acceptance criterion). The HTTP server's path-traversal guard (Phase 2 D-38) re-validates on the URL fetch path. |
| T-03-38 | Information disclosure | A non-deck directory under `output/` (e.g., a stray developer file) appears in gallery | mitigate | Filter requires `output/<slug>/presentation.html` to exist and be a regular file. Empty/scratch dirs are skipped. |
| T-03-39 | Tampering | Renderer constructs URL with malicious slug (e.g., from a hostile `gallery:list` mock) | mitigate | `encodeURIComponent(deck.slug)` in DeckCard — pathological characters get percent-escaped. Phase 2 D-38 path-traversal guard on the HTTP server is the trust anchor. |
| T-03-40 | Spoofing | Hostile thumbnail PNG triggers a renderer libpng exploit | accept | Renderer is sandboxed (`sandbox: true`, `contextIsolation: true`); Chromium's image loader is well-hardened. Image source is local user filesystem under `output/`; no remote resources. |
| T-03-41 | Resource exhaustion | output/ has 10 000 deck dirs, gallery list takes seconds | accept | Phase 3 ships without pagination/search (deferred to v2 per CONTEXT). For ≤ 200 decks, single readdir + 200 stats is well under 100ms; UI shows "Loading decks…" if needed. |

</threat_model>

<verification>
- `rtk pnpm lint` exits 0
- `rtk pnpm build` exits 0
- 4 new files in src/renderer/components/gallery/ + 1 new store + IPC additions
- listDecks filters by presentation.html existence + slug validation
- Cards sort by mtime descending
- Empty state copy matches UI-SPEC verbatim
- Warm dot reads sessionStatusStore with pulse on SPAWNING
- App.tsx replaces gallery placeholder with real GalleryView
</verification>

<success_criteria>
- gallery:list IPC + handler reads output/ filtered by presentation.html existence
- DeckCard renders thumbnail (Phase-2 server URL) or CoverFallback SVG, humanized title, relative timestamp, warm dot
- EmptyState shows hero + "Create your first deck" CTA when zero decks
- GalleryView responsive grid with 32px gutter; mounts trigger refresh
- App.tsx wires Create-new (titlebar + empty state) to workspace transition
- Slug URL safety via encodeURIComponent
- pnpm lint + build green
</success_criteria>

<output>
After completion, create `.planning/phases/03-end-to-end-path/03-07-gallery-SUMMARY.md` summarizing: gallery:list shape, slug guards (start-with-dot, contains-separator), DeckCard interaction map (click → openWorkspaceForSlug, hover lift, focus ring), warm-dot state mapping, EmptyState copy, deferred items (sort/filter/search are v2 per CONTEXT).
</output>
