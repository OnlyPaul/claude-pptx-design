---
phase: 03-end-to-end-path
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - src/renderer/theme.css
  - src/renderer/index.html
  - src/main/index.ts
  - src/renderer/App.tsx
  - src/renderer/components/chrome/Titlebar.tsx
  - src/renderer/components/chrome/BackToGalleryButton.tsx
  - src/renderer/components/chrome/CreateNewButton.tsx
autonomous: true
requirements: [SHELL-02, SHELL-03]
tags: [electron, theme, chrome, titlebar]

must_haves:
  truths:
    - "Aurora gradient + glass tokens are declared verbatim in src/renderer/theme.css per design/app.html (D-56)"
    - "Glass tokens (--glass, --glass-strong, --glass-deep, --glass-edge, --glass-shadow) and accent palette (--accent, --accent-soft, --accent-edge, --accent-deep) and status colors (--ok, --warn, --err) are present at :root (D-57)"
    - "BrowserWindow uses titleBarStyle: 'hiddenInset' + trafficLightPosition: { x: 14, y: 14 } on macOS, titleBarOverlay: { color: '#0a0d18', symbolColor: '#f5f6f9', height: 44 } on Windows (D-55, D-58)"
    - "A custom React Titlebar renders inside the OS window drag region, hosting a back-to-gallery button and a Create new button (D-58, D-62, SHELL-03)"
    - "Phase 2 stub markers and the three stub sections are removed from src/renderer/App.tsx (D-70)"
    - "App.tsx renders an .aurora-desktop background div as the interior background of the window (NOT the OS desktop wallpaper) (D-55, D-56)"
    - "Aurora is static — no @keyframes, no JS animation (D-56)"
    - "session:kill-debug IPC remains compiled-out of production via process.env.NODE_ENV gate (D-70)"
  artifacts:
    - path: "src/renderer/theme.css"
      provides: "Full token block lifted from design/app.html :root + .desktop"
      contains: "--paper: #f5f6f9; --ink: #0e1119; --accent: #6e8aff; --glass-strong: rgba(255,255,255,0.16); --display-font: 'Bricolage Grotesque'"
    - path: "src/renderer/components/chrome/Titlebar.tsx"
      provides: "Custom titlebar React component with drag region"
      exports: ["Titlebar"]
    - path: "src/renderer/components/chrome/BackToGalleryButton.tsx"
      provides: "Back-to-gallery affordance per SHELL-03"
      exports: ["BackToGalleryButton"]
    - path: "src/renderer/components/chrome/CreateNewButton.tsx"
      provides: "'Create new' titlebar CTA per D-62"
      exports: ["CreateNewButton"]
    - path: "src/main/index.ts"
      provides: "BrowserWindow with platform-specific titleBar config (D-55, D-58)"
      contains: "titleBarStyle: 'hiddenInset', trafficLightPosition"
    - path: "src/renderer/App.tsx"
      provides: "Stub-stripped App shell skeleton with .aurora-desktop background"
      contains: "<div className=\"aurora-desktop\""
  key_links:
    - from: "src/renderer/App.tsx"
      to: "src/renderer/theme.css"
      via: "@import 'tailwindcss' + tokens"
      pattern: "var\\(--accent\\)|var\\(--glass-strong\\)"
    - from: "src/renderer/components/chrome/Titlebar.tsx"
      to: "src/renderer/App.tsx"
      via: "rendered inside App outermost shell"
      pattern: "<Titlebar"
    - from: "src/main/index.ts"
      to: "BrowserWindow"
      via: "titleBarStyle/titleBarOverlay platform branch"
      pattern: "titleBarStyle:.*hiddenInset|titleBarOverlay:"
---

<objective>
Land the Phase-3 visual chrome: extend `src/renderer/theme.css` with the aurora gradient stack + the full token block from `design/app.html` (D-56, D-57); reconfigure `BrowserWindow` for an edge-to-edge OS-managed window with native traffic lights / Windows overlay (D-55, D-58); add the React titlebar primitives (`Titlebar`, `BackToGalleryButton`, `CreateNewButton`) per D-58 / D-62 / SHELL-03; rewrite `src/renderer/App.tsx` to a stub-free skeleton that hosts the aurora-desktop interior background and the titlebar (D-70). This plan does NOT add routing — Plan 06 wires the view-switcher store. App.tsx renders only a placeholder (`<main>{view name as text}</main>`) inside the desktop until Plan 06 imports the views.

Purpose: SHELL-02 (visual chrome) and SHELL-03 (back-to-gallery affordance + window controls) are the foundational layer every Phase-3 surface inherits. Tokens-and-shell first means downstream plans (gallery, bootstrap, workspace) consume `var(--paper)`, `var(--ink)`, etc. directly — no rework when later plans land.
Output: Tokenized renderer + native-style window chrome + skeleton App tree, ready for Plan 06 to plug in views.
</objective>

<execution_context>
@/Users/onlypaul/Workspace/claude-pptx-design/.claude/get-shit-done/workflows/execute-plan.md
@/Users/onlypaul/Workspace/claude-pptx-design/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/STATE.md
@.planning/phases/03-end-to-end-path/03-CONTEXT.md
@.planning/phases/03-end-to-end-path/03-UI-SPEC.md
@.planning/phases/03-end-to-end-path/03-PATTERNS.md
@.planning/phases/01-foundation/01-CONTEXT.md
@.planning/phases/02-transport-backbone/02-CONTEXT.md
@CLAUDE.md
@design/app.html
@src/renderer/App.tsx
@src/renderer/theme.css
@src/main/index.ts

<interfaces>
<!-- Lift verbatim from design/app.html :root (lines 14-45) and .desktop (lines 49-73). -->
<!-- These are the exact tokens that go into src/renderer/theme.css. -->

From design/app.html :root:
```css
--paper: #f5f6f9;
--ink: #0e1119;
--ink-soft: #1a1f2c;
--muted: #6a7188;
--muted-soft: #9098ad;
--rule: rgba(14, 17, 25, 0.08);
--rule-strong: rgba(14, 17, 25, 0.16);
--accent: #6e8aff;
--accent-soft: rgba(110, 138, 255, 0.14);
--accent-edge: rgba(110, 138, 255, 0.34);
--accent-deep: #4d6bef;
--ok: #46c08a;
--warn: #e0a84a;
--err: #e26a6a;
--glass: rgba(255, 255, 255, 0.10);
--glass-strong: rgba(255, 255, 255, 0.16);
--glass-deep: rgba(255, 255, 255, 0.26);
--glass-edge: rgba(255, 255, 255, 0.28);
--glass-shadow: 0 1px 0 rgba(255,255,255,0.18) inset, 0 0 0 1px rgba(255,255,255,0.06), 0 12px 40px rgba(0,0,0,0.35), 0 2px 8px rgba(0,0,0,0.20);
--display-font: 'Bricolage Grotesque', system-ui, sans-serif;
--sans-font: 'Inter', system-ui, sans-serif;
--mono-font: 'IBM Plex Mono', ui-monospace, monospace;
```

From src/main/index.ts (current Phase 2 BrowserWindow constructor — replace with platform-branched config):
```typescript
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
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <name>Task 1: Extend theme.css with aurora + glass + accent token block (D-56, D-57)</name>
  <files>src/renderer/theme.css, src/renderer/index.html</files>

  <read_first>
    - design/app.html (lines 1-100 for :root + .desktop CSS)
    - src/renderer/theme.css (current Phase-1 contents — extend, do not replace; preserve `@import "tailwindcss"` and any existing tokens)
    - src/renderer/index.html (current — add Google Fonts <link> tags for Bricolage Grotesque 400/600, Inter 400/600, IBM Plex Mono 400/600)
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §Color, §Typography, §"Aurora layers", §"Glass tokens"
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/theme.css (extend)"
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-56, D-57
  </read_first>

  <action>
    Open `src/renderer/theme.css`. Preserve the existing `@import "tailwindcss";` line and any Phase-1 tokens. Inside the same `:root { ... }` block (or extend it), add the **complete** token block lifted verbatim from `design/app.html` `:root` (see <interfaces> above). Specifically:

    1. **Color tokens** — add `--paper`, `--ink`, `--ink-soft`, `--muted`, `--muted-soft`, `--rule`, `--rule-strong`, `--accent`, `--accent-soft`, `--accent-edge`, `--accent-deep`, `--ok`, `--warn`, `--err` with the exact values listed in <interfaces>. If a Phase-1 token clashes (e.g., older `--ink: #e7e9f3`), **overwrite** with the Phase-3 value (`--ink: #0e1119`) — Phase-1 was a placeholder; UI-SPEC §Color is now authoritative. Also overwrite the older `--glass-strong: rgba(255,255,255,0.16)` / `--glass-bg` values with the Phase-3 set.

    2. **Glass tokens** — add `--glass`, `--glass-strong`, `--glass-deep`, `--glass-edge`, `--glass-shadow` with the exact values in <interfaces>.

    3. **Font families** — add `--display-font: 'Bricolage Grotesque', system-ui, sans-serif;`, `--sans-font: 'Inter', system-ui, sans-serif;`, `--mono-font: 'IBM Plex Mono', ui-monospace, monospace;`. Do not declare `--serif-font` (Fraunces is reserved per UI-SPEC and not used in Phase 3).

    4. **Aurora desktop class** — outside `:root`, add a new `.aurora-desktop { ... }` rule lifted verbatim from `design/app.html .desktop` (lines 59-73): `position: fixed; inset: 0;` plus the four-stop background gradient stack:
       ```css
       background:
         radial-gradient(ellipse 70% 60% at 18% 22%, rgba(110, 138, 255, 0.42), transparent 60%),
         radial-gradient(ellipse 60% 50% at 82% 78%, rgba(176, 102, 220, 0.30), transparent 60%),
         radial-gradient(ellipse 50% 40% at 60% 50%, rgba(70, 200, 220, 0.10), transparent 70%),
         linear-gradient(135deg, #060914 0%, #0e1224 50%, #050810 100%);
       ```
       Add the `.aurora-desktop::before` pseudo-element with the inline SVG-noise data URL from `design/app.html` (`feTurbulence` filter), `opacity: 0.55`, `mix-blend-mode: overlay`, `pointer-events: none`. **NO `@keyframes`** — aurora is static per D-56.

    5. **Body baseline** — set `body { color: var(--ink); background: var(--paper); font-family: var(--sans-font); font-size: 14px; line-height: 1.5; -webkit-font-smoothing: antialiased; }`. The aurora-desktop div will paint over `body` per D-55 (window is OS-managed, aurora is the interior).

    6. **`@theme` block** — preserve any Phase-1 Tailwind v4 `@theme` declarations. If the existing block sets `--color-accent`, update its value to `#6e8aff` (matches `--accent`). Do not add a `tailwind.config.js`.

    7. **Reduced motion** — add `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.001ms !important; transition-duration: 0.001ms !important; } }` per UI-SPEC §"Loading & Motion".

    Open `src/renderer/index.html`. Inside `<head>` (before `<link rel="stylesheet">` or `<script>` tags), add Google Fonts `<link>` tags:
    ```html
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;600&family=Inter:wght@400;600&family=IBM+Plex+Mono:wght@400;600&display=swap" rel="stylesheet">
    ```
    Phase 2 D-39 already permits `font-src 'self' https://fonts.gstatic.com https://fonts.googleapis.com` in the localhost-server CSP; renderer-side index.html is served by Vite/Forge and is not behind that CSP — no CSP edits needed in this file.

    **Discretion:** UI-SPEC explicitly leaves Google-Fonts-vs-local-bundle as executor discretion; Google Fonts is the simpler choice and matches the design prototype. If `pnpm build` fails because Google Fonts is unreachable in the build environment, switch to a `@fontsource/*` package install — but preserve the same family + weight set.
  </action>

  <acceptance_criteria>
    - `rtk grep -c "^[[:space:]]*--paper:[[:space:]]*#f5f6f9" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "^[[:space:]]*--ink:[[:space:]]*#0e1119" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "^[[:space:]]*--accent:[[:space:]]*#6e8aff" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "^[[:space:]]*--accent-soft:[[:space:]]*rgba(110, 138, 255, 0.14)" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "^[[:space:]]*--glass-strong:[[:space:]]*rgba(255, 255, 255, 0.16)" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "^[[:space:]]*--ok:[[:space:]]*#46c08a" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "^[[:space:]]*--err:[[:space:]]*#e26a6a" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "^[[:space:]]*--display-font:" src/renderer/theme.css` returns ≥ 1 and the line contains `'Bricolage Grotesque'`
    - `rtk grep -c "\.aurora-desktop[[:space:]]*{" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "radial-gradient(ellipse 70% 60% at 18% 22%" src/renderer/theme.css` returns ≥ 1 (verbatim aurora layer 1 present)
    - `rtk grep -c "@keyframes" src/renderer/theme.css` returns 0 (D-56 — aurora is static)
    - `rtk grep -c "prefers-reduced-motion" src/renderer/theme.css` returns ≥ 1
    - `rtk grep -c "Bricolage+Grotesque" src/renderer/index.html` returns ≥ 1
    - `rtk grep -c "Inter:wght@400;600" src/renderer/index.html` returns ≥ 1
    - `rtk grep -c "IBM+Plex+Mono:wght@400;600" src/renderer/index.html` returns ≥ 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0 (Vite renderer build picks up the theme without errors)
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>theme.css contains the verbatim aurora + glass + accent + status token block from design/app.html; index.html preloads the three Phase-3 font families at weights 400/600 only; aurora is static; reduced-motion respected.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 2: Configure platform-native titlebar in BrowserWindow (D-55, D-58)</name>
  <files>src/main/index.ts</files>

  <read_first>
    - src/main/index.ts (lines 1-100 — current `createMainWindow` and the rest of the boot sequence)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-55, D-58
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/main/index.ts (extend)" (lines 717-790 — exact platform-branched BrowserWindow config to lift)
    - .planning/phases/01-foundation/01-CONTEXT.md D-10 (security defaults — preserve `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`)
  </read_first>

  <action>
    In `src/main/index.ts`, modify `createMainWindow()` to add platform-specific titleBar config. Lift the exact pattern from PATTERNS.md §"src/main/index.ts (extend)":

    1. Add platform branches at the top of `createMainWindow`:
       ```typescript
       const isMac = process.platform === 'darwin';
       const isWin = process.platform === 'win32';
       ```

    2. Update the `BrowserWindow` constructor:
       - Change `backgroundColor: '#0b0d18'` to `backgroundColor: '#0a0d18'` (matches D-55 titleBarOverlay color and aurora base).
       - On macOS only, add `titleBarStyle: 'hiddenInset' as const` and `trafficLightPosition: { x: 14, y: 14 }`.
       - On Windows only, add `titleBarStyle: 'hidden' as const` and `titleBarOverlay: { color: '#0a0d18', symbolColor: '#f5f6f9', height: 44 }`.
       - On Linux (else branch), do NOT set titleBarStyle — leave OS default (D-58 fallback; not validated in v1).
       - Preserve all existing `webPreferences` (nodeIntegration, contextIsolation, sandbox, preload path).
       - Preserve the existing `width`, `height`, `show: false` settings.

    3. The `did-finish-load` handler stays as-is for now; Plan 06 extends it with the bootstrap-status push.

    4. Do NOT modify any other module in this task; channel additions are in Plan 03, bootstrap probe wiring is in Plan 06.
  </action>

  <acceptance_criteria>
    - `rtk grep -c "titleBarStyle: 'hiddenInset'" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "trafficLightPosition: { x: 14, y: 14 }" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "titleBarOverlay:" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "color: '#0a0d18'" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "symbolColor: '#f5f6f9'" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "height: 44" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "process.platform === 'darwin'" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "process.platform === 'win32'" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "nodeIntegration: false" src/main/index.ts` returns ≥ 1 (Phase 1 D-10 invariant preserved)
    - `rtk grep -c "contextIsolation: true" src/main/index.ts` returns ≥ 1
    - `rtk grep -c "sandbox: true" src/main/index.ts` returns ≥ 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>BrowserWindow uses platform-native titleBar config on macOS and Windows; security defaults preserved; aurora-base background color matches the OS chrome.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 3: Add Titlebar + BackToGalleryButton + CreateNewButton; rewrite App.tsx skeleton (D-58, D-62, D-70, SHELL-03)</name>
  <files>src/renderer/components/chrome/Titlebar.tsx, src/renderer/components/chrome/BackToGalleryButton.tsx, src/renderer/components/chrome/CreateNewButton.tsx, src/renderer/App.tsx</files>

  <read_first>
    - src/renderer/App.tsx (full file — currently three Phase-2 stub sections; this task removes them per D-70)
    - src/renderer/main.tsx (entry point — confirm it imports App)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-55, D-58, D-62, D-70
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §"Component Inventory" (titlebar height 38px mac / 44px win), §Typography (Titlebar deck title 12 · 400 · Plex Mono uppercase tracked; titlebar buttons 14 · 600 · Inter), §Color (titlebar uses `--glass-strong` overlay), §"Interaction Contracts" (back-to-gallery)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/App.tsx (rewrite — view router, D-69, D-70)" — note: this plan only writes the SKELETON shell; the view-switcher import is left as a placeholder for Plan 06.
  </read_first>

  <action>
    Create three new React components under `src/renderer/components/chrome/` and rewrite `src/renderer/App.tsx`. All components are **functional, typed, no implicit any**, and pass biome lint (2-space indent, line width 100, trailing commas).

    **1. `src/renderer/components/chrome/BackToGalleryButton.tsx`:**
    ```typescript
    import type { ReactElement } from 'react';

    export interface BackToGalleryButtonProps {
      onClick: () => void;
      visible: boolean; // hidden when in gallery view
    }

    export function BackToGalleryButton({ onClick, visible }: BackToGalleryButtonProps): ReactElement | null {
      if (!visible) return null;
      return (
        <button
          type="button"
          onClick={onClick}
          aria-label="Back to gallery"
          className="..." // inline style or Tailwind utilities; see specs below
          style={{
            font: '600 14px var(--sans-font)',
            color: 'var(--ink)',
            background: 'transparent',
            border: 'none',
            padding: '4px 8px',
            cursor: 'pointer',
            // 36px hit area via outer transparent padding per UI-SPEC accessibility
          }}
        >
          ← Gallery
        </button>
      );
    }
    ```

    **2. `src/renderer/components/chrome/CreateNewButton.tsx`:**
    ```typescript
    import type { ReactElement } from 'react';

    export interface CreateNewButtonProps {
      onClick: () => void;
      // Always visible in gallery + workspace per D-62; Bootstrap view doesn't render the Titlebar's right side at all
    }

    export function CreateNewButton({ onClick }: CreateNewButtonProps): ReactElement {
      return (
        <button
          type="button"
          onClick={onClick}
          className=""
          style={{
            font: '600 14px var(--sans-font)',
            color: '#fff',
            background: 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
            border: 'none',
            borderRadius: '8px',
            padding: '6px 14px',
            cursor: 'pointer',
            boxShadow: '0 1px 0 rgba(255,255,255,0.18) inset',
          }}
        >
          Create new
        </button>
      );
    }
    ```

    **3. `src/renderer/components/chrome/Titlebar.tsx`:**
    ```typescript
    import type { ReactElement } from 'react';
    import { BackToGalleryButton } from './BackToGalleryButton';
    import { CreateNewButton } from './CreateNewButton';

    export interface TitlebarProps {
      view: 'bootstrap' | 'gallery' | 'workspace';
      deckTitle?: string; // shown center when view==='workspace'
      onBackToGallery: () => void;
      onCreateNew: () => void;
    }

    export function Titlebar({ view, deckTitle, onBackToGallery, onCreateNew }: TitlebarProps): ReactElement {
      const isMac = navigator.userAgent.includes('Mac');
      const height = isMac ? 38 : 44; // matches BrowserWindow titleBarOverlay.height for win
      const showBack = view === 'workspace';
      const showCreate = view === 'gallery' || view === 'workspace';
      // Drag region: most of the titlebar is draggable; buttons opt out via -webkit-app-region: no-drag
      return (
        <header
          style={{
            height,
            display: 'flex',
            alignItems: 'center',
            // 80px left padding on mac to clear traffic lights (positioned at x:14, ~70px wide); 0 on win/linux (overlay handles its own gutter)
            padding: isMac ? '0 16px 0 80px' : '0 16px',
            background: 'var(--glass-strong)',
            backdropFilter: 'blur(20px) saturate(1.4)',
            WebkitBackdropFilter: 'blur(20px) saturate(1.4)',
            borderBottom: '1px solid var(--glass-edge)',
            // entire bar drag-region; children opt out
            // @ts-expect-error vendor prop
            WebkitAppRegion: 'drag',
          }}
        >
          <div style={{ /* @ts-expect-error vendor prop */ WebkitAppRegion: 'no-drag' }}>
            <BackToGalleryButton onClick={onBackToGallery} visible={showBack} />
          </div>
          <div
            style={{
              flex: 1,
              textAlign: 'center',
              font: '400 12px var(--mono-font)',
              color: 'var(--muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }}
          >
            {view === 'workspace' && deckTitle ? deckTitle : 'claude-pptx-design'}
          </div>
          <div style={{ /* @ts-expect-error vendor prop */ WebkitAppRegion: 'no-drag' }}>
            {showCreate && <CreateNewButton onClick={onCreateNew} />}
          </div>
        </header>
      );
    }
    ```

    **4. Rewrite `src/renderer/App.tsx`:**
    DELETE everything currently in the file (the three Phase-2 stub sections marked `// PHASE-2-STUB: remove in Phase 3 (SHELL-02)` plus the bracketing comments). Replace with this skeleton:
    ```typescript
    import type { ReactElement } from 'react';
    import { Titlebar } from './components/chrome/Titlebar';

    /**
     * App shell — Phase 3 SHELL-02 / SHELL-03.
     *
     * View routing is wired in Plan 06 (`src/renderer/store/app-shell.ts`).
     * This file currently renders the chrome + an aurora-desktop interior background
     * with a placeholder content area. Plan 06 swaps the placeholder for the
     * BootstrapView / GalleryView / WorkspaceView switch.
     */
    export default function App(): ReactElement {
      // PLAN-06-PLACEHOLDER: replace with Zustand view selector.
      const view = 'gallery' as const;
      const deckTitle: string | undefined = undefined;

      const onBackToGallery = (): void => {
        /* PLAN-06-PLACEHOLDER: useAppShellStore.getState().setView('gallery') */
      };
      const onCreateNew = (): void => {
        /* PLAN-06-PLACEHOLDER: open composer */
      };

      return (
        <>
          <div className="aurora-desktop" aria-hidden="true" />
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              minHeight: '100vh',
              color: 'var(--ink)',
            }}
          >
            <Titlebar
              view={view}
              deckTitle={deckTitle}
              onBackToGallery={onBackToGallery}
              onCreateNew={onCreateNew}
            />
            <main
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--paper)',
              }}
            >
              {/* PLAN-06-PLACEHOLDER: <BootstrapView/> | <GalleryView/> | <WorkspaceView/> */}
              <span style={{ font: '400 14px var(--sans-font)', color: 'var(--muted)' }}>
                Phase 3 shell ready — views wired in Plan 06
              </span>
            </main>
          </div>
        </>
      );
    }
    ```

    **5. PHASE-2-STUB cleanup (D-70):** verify by grep that no `// PHASE-2-STUB:` markers remain in `src/renderer/`. They were limited to `src/renderer/App.tsx` per Plan 02-08; the rewrite above removes all five matches.

    **6. session:kill-debug gating (D-70):** the channel itself stays declared in `src/main/ipc.ts` (Phase 2) for testing; production gating is enforced by `process.env.NODE_ENV` checks in `src/preload/index.ts` (Plan 03). NO change in this task — just confirmed in acceptance criteria.

    **Discretion:** UI-SPEC §"Loading & Motion" gives 200ms ease-out as the default; titlebar buttons may add a 100ms hover transition for the `Create new` gradient (omit if it complicates lint). The exact `onClick` handlers are placeholders — Plan 06 supplies real Zustand-backed handlers.
  </action>

  <acceptance_criteria>
    - File `src/renderer/components/chrome/Titlebar.tsx` exists and exports `Titlebar`
    - File `src/renderer/components/chrome/BackToGalleryButton.tsx` exists and exports `BackToGalleryButton`
    - File `src/renderer/components/chrome/CreateNewButton.tsx` exists and exports `CreateNewButton`
    - `rtk grep -c "PHASE-2-STUB" src/renderer` returns 0 (D-70 — markers fully removed)
    - `rtk grep -c "AcpTestSection\|ViewerTestSection\|SessionTestSection" src/renderer/App.tsx` returns 0 (stubs removed)
    - `rtk grep -c "import { Titlebar }" src/renderer/App.tsx` returns ≥ 1
    - `rtk grep -c "aurora-desktop" src/renderer/App.tsx` returns ≥ 1
    - `rtk grep -c "WebkitAppRegion: 'drag'" src/renderer/components/chrome/Titlebar.tsx` returns ≥ 1
    - `rtk grep -c "WebkitAppRegion: 'no-drag'" src/renderer/components/chrome/Titlebar.tsx` returns ≥ 2 (two opt-out wrappers around the buttons)
    - `rtk grep -c "trafficLightPosition\|titleBarOverlay" src/main/index.ts` returns ≥ 2 (Task 2 invariants still hold)
    - Titlebar renders mono uppercase 12 · 400 caption text — `rtk grep -c "var(--mono-font)" src/renderer/components/chrome/Titlebar.tsx` returns ≥ 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>App.tsx is stub-free; titlebar primitives exist and use platform-aware drag regions; Phase-2 markers are gone; chrome reads correct tokens from theme.css.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| OS → renderer | Window controls drawn by OS (mac traffic lights, win overlay) — no renderer code involved |
| Vite/Forge build → renderer index.html | Google Fonts CDN fetched by renderer over HTTPS at first paint |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-03-01 | Tampering | Google Fonts CDN delivers altered CSS | accept | First-party CDN, HTTPS, no embedded JS in font CSS. UI-SPEC §"Discretion" allows local-bundle fallback if executor judges the network fetch a risk. |
| T-03-02 | Information disclosure | `WebkitAppRegion: 'drag'` allows window drag from titlebar — does not expose any data | accept | Cosmetic, no data crosses boundary. |
| T-03-03 | Elevation of privilege | Renderer JS in App.tsx runs in sandboxed contextIsolation:true context | mitigate | `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true` preserved verbatim from Phase 1 D-10 (Task 2 acceptance criteria). |
| T-03-04 | Spoofing | Custom titlebar mimics OS chrome | accept | OS draws window controls themselves (mac traffic lights, win overlay) — only the React drag-region is custom; mismatch impossible by design (D-58). |

</threat_model>

<verification>
- `rtk pnpm lint` exits 0
- `rtk pnpm build` exits 0
- `rtk grep -c "PHASE-2-STUB" src/renderer` returns 0
- `rtk grep -c "^[[:space:]]*--paper:" src/renderer/theme.css` ≥ 1
- BrowserWindow config contains both `titleBarStyle` and `titleBarOverlay` branches
- Titlebar component exports compile cleanly
</verification>

<success_criteria>
- Theme tokens lifted verbatim from design/app.html land in src/renderer/theme.css
- BrowserWindow uses native traffic lights (mac) and titleBarOverlay (win)
- Custom React Titlebar with drag region + back/Create buttons exists
- App.tsx skeleton ready for Plan 06 to wire the view-switcher
- Phase-2 stub markers fully removed
- pnpm lint + pnpm build green
</success_criteria>

<output>
After completion, create `.planning/phases/03-end-to-end-path/03-01-theme-chrome-SUMMARY.md` summarizing: token block lifted, BrowserWindow platform branches added, three chrome components exported, App.tsx skeleton with PLAN-06-PLACEHOLDER markers, lint+build green.
</output>
