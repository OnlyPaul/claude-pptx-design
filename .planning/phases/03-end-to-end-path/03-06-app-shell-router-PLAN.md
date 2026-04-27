---
phase: 03-end-to-end-path
plan: 06
type: execute
wave: 2
depends_on: ["03-01", "03-02", "03-03", "03-04", "03-05"]
files_modified:
  - src/renderer/store/app-shell.ts
  - src/renderer/store/session-status-store.ts
  - src/renderer/App.tsx
  - src/main/index.ts
  - src/main/bootstrap/help-loader.ts
  - forge.config.ts
autonomous: false
requirements: [BOOT-01, BOOT-04, BOOT-05]
tags: [routing, zustand, view-switcher, startup-wiring, ipc-deps]

must_haves:
  truths:
    - "src/renderer/store/app-shell.ts exports useAppShellStore with view: 'bootstrap'|'gallery'|'workspace', activeSlug: string|null, setView, setActiveSlug, openWorkspaceForSlug (D-69)"
    - "src/renderer/store/session-status-store.ts exports useSessionStatusStore with sessionStateBySlug: Record<slug, SessionState>; subscribes to onSessionStatus once at App level (D-61, SESSION-04, SESSION-03)"
    - "src/renderer/App.tsx switches between BootstrapView, GalleryView (placeholder until Plan 07), WorkspaceView (placeholder until Plan 08) based on useAppShellStore view"
    - "App.tsx subscribes to onBootstrapStatus and routes view = 'bootstrap' if !status.ok else 'gallery' (D-69 routing)"
    - "src/main/index.ts wires Plan-04 bootstrap modules into IpcDeps: bootstrapProbe, bootstrapInstall, bootstrapCancelInstall, bootstrapGetHelp"
    - "src/main/index.ts emits CHANNELS.bootstrapStatus push at did-finish-load (D-53), running computeBootstrapStatus() against the AppConfigV2 just persisted by resolveAndPersistPaths"
    - "forge.config.ts (or vite.main.config.ts) bundles src/main/bootstrap/help/*.md as readable resources from app.getAppPath() (Plan 04 Task 3 carryover)"
    - "src/main/index.ts wires app:get-workspace-split / app:set-workspace-split handlers backed by loadConfigV2/saveConfigV2 (D-63)"
    - "End-to-end verification: launch the app fresh; bootstrap renders OR gallery renders, depending on dep state; Continue-to-gallery transitions view"
    - "Phase-2 IPC handlers (acpSend, sessionAcquire, sessionRelease, sessionKillDebug) remain wired to their existing acp-manager methods"
  artifacts:
    - path: "src/renderer/store/app-shell.ts"
      provides: "View router + active-slug store"
      exports: ["useAppShellStore"]
    - path: "src/renderer/store/session-status-store.ts"
      provides: "Per-slug session state map (drives gallery warm dot + viewer cold-start indicator)"
      exports: ["useSessionStatusStore"]
    - path: "src/renderer/App.tsx"
      provides: "View-switcher shell with Pattern B subscribers"
      exports: ["default App"]
    - path: "src/main/index.ts"
      provides: "Phase-3 IpcDeps wiring + bootstrap-status emit at did-finish-load + workspaceSplit handlers"
      contains: "computeBootstrapStatus, INSTALL_HINTS, installDep, cancelInstall, getHelpText, CHANNELS.bootstrapStatus"
    - path: "forge.config.ts"
      provides: "extraResource (or equivalent) including src/main/bootstrap/help/ for packaged builds"
      contains: "extraResource\\|copy.*help"
  key_links:
    - from: "src/renderer/App.tsx"
      to: "src/renderer/store/app-shell.ts"
      via: "useAppShellStore selectors drive view switch"
      pattern: "useAppShellStore"
    - from: "src/main/index.ts"
      to: "src/main/bootstrap/{install,probe-status,help-loader}.ts"
      via: "IpcDeps fields delegate to imported functions"
      pattern: "installDep|computeBootstrapStatus|getHelpText"
    - from: "src/main/index.ts did-finish-load"
      to: "renderer onBootstrapStatus subscriber"
      via: "pushToRenderer(CHANNELS.bootstrapStatus, ...)"
      pattern: "pushToRenderer\\(CHANNELS\\.bootstrapStatus"
---

<objective>
Wire all Wave-1 + Wave-2 modules together at the app boundary. Adds two Zustand stores (`app-shell.ts` for view routing, `session-status-store.ts` for the warm-dot/cold-start dataset). Rewrites `src/renderer/App.tsx` to switch between the three views based on store state and Pattern-B subscribers. Extends `src/main/index.ts` to plug Plan-04's bootstrap modules into the IpcDeps surface declared in Plan 03, fires the initial `bootstrap:status` push at `did-finish-load`, and persists `ui.workspaceSplit` via Plan 02's config v2. Adds Forge config to bundle the `help/*.md` files into packaged builds.

Purpose: This plan is the **end-to-end glue** — it turns the foundational Wave-1 + feature-Wave-2 plans into a launchable app with a working bootstrap → gallery (placeholder) transition. End-of-plan checkpoint: developer launches the app, observes bootstrap UI on a clean machine OR placeholder gallery on a fully-configured machine, clicks Continue, and lands on a placeholder gallery view (real gallery is Plan 07).
Output: Cohesive app that boots through bootstrap and reaches the routing endpoints. Plan 07 + 08 will replace the gallery/workspace placeholders with real surfaces.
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
@.planning/phases/01-foundation/01-CONTEXT.md
@.planning/phases/02-transport-backbone/02-CONTEXT.md
@CLAUDE.md
@src/main/index.ts
@src/main/ipc.ts
@src/main/paths.ts
@src/main/config.ts
@src/main/bootstrap/install.ts
@src/main/bootstrap/probe-status.ts
@src/main/bootstrap/help-loader.ts
@src/preload/index.ts
@src/renderer/App.tsx
@src/renderer/store/viewer-store.ts
@src/renderer/components/bootstrap/BootstrapView.tsx
@src/renderer/components/chrome/Titlebar.tsx
@forge.config.ts

<interfaces>
<!-- After Wave 1 (Plans 01-03) and Wave 2 Plans 04-05, these are the contracts available. -->

From src/main/ipc.ts (Plan 03):
```typescript
export const CHANNELS = { /* incl. bootstrapProbe, bootstrapInstall, bootstrapCancelInstall, bootstrapGetHelp, viewerProbe, appGetWorkspaceSplit, appSetWorkspaceSplit, bootstrapStatus, sessionStatus, ... */ };
export interface IpcDeps {
  port, getMainWebContents,
  acpSend?, sessionAcquire?, sessionRelease?, sessionKillDebug?,
  bootstrapProbe?, bootstrapInstall?, bootstrapCancelInstall?, bootstrapGetHelp?,
  viewerProbe?, appGetWorkspaceSplit?, appSetWorkspaceSplit?,
}
export function registerIpc(deps: IpcDeps): void;
export function pushToRenderer<T>(channel, payload, getMainWebContents): boolean;
```

From src/main/bootstrap/install.ts (Plan 04):
```typescript
export async function installDep(dep, deps: { getMainWebContents }): Promise<{ ok; exitCode }>;
export function cancelInstall(dep): { ok };
export function isInstalling(dep): boolean;
```
From src/main/bootstrap/probe-status.ts (Plan 04):
```typescript
export function computeBootstrapStatus(config: AppConfigV2 | null, previousStatus?: BootstrapStatusPayload | null): BootstrapStatusPayload;
```
From src/main/bootstrap/help-loader.ts (Plan 04):
```typescript
export async function getHelpText(dep): Promise<string>;
```
From src/main/config.ts (Plan 02):
```typescript
export function loadConfigV2(userDataDir): AppConfigV2 | null;
export async function saveConfigV2(userDataDir, c: AppConfigV2): Promise<void>;
```
From src/main/paths.ts (Plan 02):
```typescript
export async function resolveAndPersistPaths(userDataDir): Promise<AppConfigV2>;
```

From src/renderer/components/bootstrap/BootstrapView.tsx (Plan 05):
```typescript
export interface BootstrapViewProps { onAllRequiredGreen: () => void; }
export function BootstrapView(props): ReactElement;
```
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <name>Task 1: Create app-shell.ts + session-status-store.ts; rewrite App.tsx with view switcher (D-69, D-61)</name>
  <files>src/renderer/store/app-shell.ts, src/renderer/store/session-status-store.ts, src/renderer/App.tsx</files>

  <read_first>
    - src/renderer/App.tsx (current — Plan 01 left a skeleton with PLAN-06-PLACEHOLDER markers)
    - src/renderer/store/viewer-store.ts (Zustand 5 shape analog)
    - src/renderer/components/bootstrap/BootstrapView.tsx (Plan 05 — confirm `BootstrapViewProps.onAllRequiredGreen` callback contract)
    - src/renderer/components/chrome/Titlebar.tsx (Plan 01 — read `TitlebarProps`)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-69 (routing model), D-61 (session:status push)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/renderer/store/app-shell.ts" §"src/renderer/App.tsx (rewrite)"
  </read_first>

  <action>
    **1. Create `src/renderer/store/app-shell.ts`:**
    ```typescript
    import { create } from 'zustand';

    export type AppView = 'bootstrap' | 'gallery' | 'workspace';

    export interface AppShellState {
      view: AppView;
      activeSlug: string | null;
      setView: (v: AppView) => void;
      setActiveSlug: (slug: string | null) => void;
      openWorkspaceForSlug: (slug: string) => void;
      goToGallery: () => void;
    }

    export const useAppShellStore = create<AppShellState>((set) => ({
      view: 'bootstrap', // safe default; main-process bootstrap:status push will flip to 'gallery' if all green
      activeSlug: null,
      setView: (view) => set({ view }),
      setActiveSlug: (activeSlug) => set({ activeSlug }),
      openWorkspaceForSlug: (slug) => set({ view: 'workspace', activeSlug: slug }),
      goToGallery: () => set({ view: 'gallery' }), // does NOT release ACP session per D-69 / Phase 2 D-36
    }));
    ```

    **2. Create `src/renderer/store/session-status-store.ts`:**
    ```typescript
    import { create } from 'zustand';
    import type { SessionState, SessionStatusPayload } from '../../main/ipc';

    export interface SessionStatusState {
      stateBySlug: Record<string, SessionState>;
      apply: (payload: SessionStatusPayload) => void;
      getState: (slug: string) => SessionState | undefined;
    }

    export const useSessionStatusStore = create<SessionStatusState>((set, get) => ({
      stateBySlug: {},
      apply: ({ slug, state }) =>
        set((s) => ({ stateBySlug: { ...s.stateBySlug, [slug]: state } })),
      getState: (slug) => get().stateBySlug[slug],
    }));
    ```

    **3. Rewrite `src/renderer/App.tsx`:**
    Remove all PLAN-06-PLACEHOLDER markers from Plan 01. Replace with the production view-switcher:
    ```typescript
    import { useEffect } from 'react';
    import type { ReactElement } from 'react';
    import { Titlebar } from './components/chrome/Titlebar';
    import { BootstrapView } from './components/bootstrap/BootstrapView';
    import { useAppShellStore } from './store/app-shell';
    import { useSessionStatusStore } from './store/session-status-store';

    /**
     * App shell — Phase 3.
     * Routing per D-69. View-switcher reads from useAppShellStore.
     * Subscribes once to onBootstrapStatus (drives initial bootstrap-vs-gallery
     * routing) and onSessionStatus (drives warm-dot + cold-start UI in Plans 07/08).
     */
    export default function App(): ReactElement {
      const view = useAppShellStore((s) => s.view);
      const activeSlug = useAppShellStore((s) => s.activeSlug);
      const setView = useAppShellStore((s) => s.setView);
      const goToGallery = useAppShellStore((s) => s.goToGallery);
      const openWorkspaceForSlug = useAppShellStore((s) => s.openWorkspaceForSlug);
      const applySessionStatus = useSessionStatusStore((s) => s.apply);

      // D-69 routing: bootstrap:status push decides bootstrap-vs-gallery on cold start
      // and on returning launches with regressed required deps (BOOT-05).
      useEffect(() => {
        const offBoot = window.electronAPI.onBootstrapStatus((payload) => {
          // If a required dep is missing or regressed, force the user back to bootstrap.
          // Otherwise, only switch FROM bootstrap → gallery (don't yank a user out of
          // workspace mid-session because of a probe blip).
          if (!payload.ok && view === 'workspace') return;
          setView(payload.ok ? 'gallery' : 'bootstrap');
        });
        const offSession = window.electronAPI.onSessionStatus(applySessionStatus);
        return () => {
          offBoot();
          offSession();
        };
      }, [view, setView, applySessionStatus]);

      // Continue button in BootstrapView — main-side state will be re-pushed when probes confirm green
      const onAllRequiredGreen = (): void => setView('gallery');

      // For workspace view's titlebar deck title (Plan 08 will improve this)
      const deckTitle = activeSlug ?? undefined;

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
              onBackToGallery={goToGallery}
              onCreateNew={() => {
                // Plan 07/08 will route to a composer; for now jump to workspace via a stub slug.
                // Conservative: just go to gallery — real "create new" is Plan 07.
                setView('gallery');
              }}
            />
            <main
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                background: view === 'bootstrap' ? 'var(--paper)' : 'transparent',
              }}
            >
              {view === 'bootstrap' && <BootstrapView onAllRequiredGreen={onAllRequiredGreen} />}
              {view === 'gallery' && (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--paper)', font: '400 14px var(--sans-font)' }}>
                  Gallery placeholder — wired in Plan 07
                </div>
              )}
              {view === 'workspace' && (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--paper)', font: '400 14px var(--sans-font)' }}>
                  Workspace placeholder for slug={activeSlug ?? '(none)'} — wired in Plan 08
                </div>
              )}
            </main>
          </div>
        </>
      );
    }

    // Expose openWorkspaceForSlug as a stable reference for Plan 07/08 (no-op suppression of unused warning)
    void useAppShellStore.getState().openWorkspaceForSlug;
    ```

    **Notes:**
    - `view = 'bootstrap'` is the safe default until the main-side push arrives. If the main-side push happens to fire before the renderer's effect runs (race condition), the BootstrapView's own `bootstrapProbe()` initial invoke (Plan 05 Task 3) will reconcile.
    - Returning-launch BOOT-05: when the user is at `view = 'bootstrap'` and the push reports `ok: true`, the effect flips to `view = 'gallery'`. Conversely, if the user has already advanced to `'gallery'` and a probe regression fires (`ok: false`), they get yanked back to bootstrap (BOOT-05 invariant). Workspace view is intentionally protected from being yanked — protects active work per the never-kill-active-work spirit (Phase 2 SESSION-02).
    - Plans 07/08 will replace the placeholder JSX with real `GalleryView` and `WorkspaceView` imports.
  </action>

  <acceptance_criteria>
    - File `src/renderer/store/app-shell.ts` exists, exports `useAppShellStore`
    - `rtk grep -c "openWorkspaceForSlug" src/renderer/store/app-shell.ts` returns ≥ 2
    - `rtk grep -c "goToGallery" src/renderer/store/app-shell.ts` returns ≥ 2
    - File `src/renderer/store/session-status-store.ts` exists, exports `useSessionStatusStore`
    - `rtk grep -c "stateBySlug" src/renderer/store/session-status-store.ts` returns ≥ 2
    - `rtk grep -c "PLAN-06-PLACEHOLDER" src/renderer/App.tsx` returns 0 (placeholders gone)
    - `rtk grep -c "import { BootstrapView }" src/renderer/App.tsx` returns 1
    - `rtk grep -c "useAppShellStore\\|useSessionStatusStore" src/renderer/App.tsx` returns ≥ 2
    - `rtk grep -c "onBootstrapStatus\\|onSessionStatus" src/renderer/App.tsx` returns ≥ 2
    - `rtk grep -c "view === 'bootstrap'\\|view === 'gallery'\\|view === 'workspace'" src/renderer/App.tsx` returns ≥ 3
    - `rtk grep -c "if (!payload.ok && view === 'workspace') return" src/renderer/App.tsx` returns ≥ 1 (workspace protection)
    - `rtk grep -c "Plan 07\\|Plan 08" src/renderer/App.tsx` returns ≥ 2 (placeholder markers point to next plans)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>app-shell.ts + session-status-store.ts exported; App.tsx switches between Bootstrap/Gallery/Workspace via Zustand; subscribes to onBootstrapStatus + onSessionStatus with cleanup; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 2: Wire Plan-4 modules into IpcDeps + emit bootstrap:status at did-finish-load (D-53, D-69)</name>
  <files>src/main/index.ts</files>

  <read_first>
    - src/main/index.ts (full file — current Phase-2 boot sequence to preserve; Plan 01 added titleBar config)
    - src/main/bootstrap/install.ts, probe-status.ts, help-loader.ts (Plan 04)
    - src/main/config.ts (Plan 02 — loadConfigV2, saveConfigV2)
    - src/main/paths.ts (Plan 02 — resolveAndPersistPaths returns AppConfigV2)
    - src/main/ipc.ts (Plan 03 — IpcDeps interface, CHANNELS const)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/main/index.ts (extend — bootstrap-gate routing, D-53, D-69)"
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-53 (recheck cadence: once at app.whenReady() only)
    - .planning/phases/02-transport-backbone/02-CONTEXT.md D-47 (existing IpcDeps wiring pattern)
  </read_first>

  <action>
    Extend `src/main/index.ts` to plug Plan-4 modules into the `registerIpc` call and emit the initial bootstrap-status push.

    1. **Imports** (top of file):
       ```typescript
       import { installDep, cancelInstall, isInstalling } from './bootstrap/install';
       import { computeBootstrapStatus } from './bootstrap/probe-status';
       import { getHelpText } from './bootstrap/help-loader';
       import { loadConfigV2, saveConfigV2, type AppConfigV2 } from './config';
       import type { BootstrapStatusPayload, DepName } from './ipc';
       ```

    2. **Track previousStatus in module scope** (for missing-vs-regressed semantics in `computeBootstrapStatus`):
       ```typescript
       let lastBootstrapStatus: BootstrapStatusPayload | null = null;
       ```

    3. **Helper for current snapshot:**
       ```typescript
       function snapshotBootstrapStatus(): BootstrapStatusPayload {
         const userDataDir = app.getPath('userData');
         const config = loadConfigV2(userDataDir);
         const status = computeBootstrapStatus(config, lastBootstrapStatus);
         lastBootstrapStatus = status;
         return status;
       }
       ```

    4. **Wire registerIpc deps** — extend the existing `registerIpc({ ... })` call (Phase 2's call site that wires `acpSend`, `sessionAcquire`, etc.) with:
       ```typescript
       bootstrapProbe: async () => snapshotBootstrapStatus(),
       bootstrapInstall: async (dep: DepName) => {
         const result = await installDep(dep, { getMainWebContents });
         // Trigger a re-probe + push so the renderer status updates after install completes.
         // installDep returns once the child exits; re-resolve all paths to refresh AppConfigV2.
         await resolveAndPersistPaths(app.getPath('userData'));
         const fresh = snapshotBootstrapStatus();
         pushToRenderer(CHANNELS.bootstrapStatus, fresh, getMainWebContents);
         return { ok: result.ok };
       },
       bootstrapCancelInstall: async (dep: DepName) => cancelInstall(dep),
       bootstrapGetHelp: async (dep: DepName) => getHelpText(dep),
       appGetWorkspaceSplit: async () => {
         const config = loadConfigV2(app.getPath('userData'));
         return config?.ui.workspaceSplit ?? 0.38;
       },
       appSetWorkspaceSplit: async (ratio: number) => {
         if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio < 0.20 || ratio > 0.70) {
           return { ok: false };
         }
         const userDataDir = app.getPath('userData');
         const config = loadConfigV2(userDataDir);
         if (!config) return { ok: false };
         const next: AppConfigV2 = { ...config, ui: { ...config.ui, workspaceSplit: ratio } };
         await saveConfigV2(userDataDir, next);
         return { ok: true };
       },
       // viewerProbe wiring — Plan 08 will provide the implementation; leave undefined here so Plan 03's
       // fall-through { ok: false, status: 0, path: '' } is returned until Plan 08 lands.
       ```
       **Note:** `viewerProbe` is intentionally omitted — Plan 08's workspace surface adds it. The fall-through in `registerIpc` keeps the renderer-side `viewerProbe` invokes returning `{ ok: false }` until then.

    5. **Emit initial bootstrap:status at did-finish-load** — extend the existing `mainWindow.webContents.on('did-finish-load', () => { ... })` callback to push the initial snapshot:
       ```typescript
       mainWindow.webContents.on('did-finish-load', () => {
         pushToRenderer(CHANNELS.serverReady, { port }, getMainWebContents); // existing Phase-2 emit
         // Phase 3 D-53: emit initial bootstrap status once probes have completed.
         const status = snapshotBootstrapStatus();
         pushToRenderer(CHANNELS.bootstrapStatus, status, getMainWebContents);
         void logLine('INFO', '[main]', `bootstrap:status emitted ok=${status.ok} missingRequired=${status.missingRequired.join(',')}`);
       });
       ```

    6. **Keep Phase-2 wiring intact** — `acpSend`, `sessionAcquire`, `sessionRelease`, `sessionKillDebug` continue to delegate to their existing acp-manager methods. Do not modify those handler bodies.

    7. **Defer-friendly:** if the `acp-manager` integration in Plan 03 (session:status emit) needs `getMainWebContents` to be wired through to its callsites, ensure the existing `getMainWebContents` reference in `index.ts` is passed where Plan 03 needs it. (Plan 03 Task 3 should already have done this; Task 2 here verifies and patches if needed.)
  </action>

  <acceptance_criteria>
    - `rtk grep -c "import { installDep, cancelInstall, isInstalling } from './bootstrap/install'" src/main/index.ts` returns 1
    - `rtk grep -c "import { computeBootstrapStatus } from './bootstrap/probe-status'" src/main/index.ts` returns 1
    - `rtk grep -c "import { getHelpText } from './bootstrap/help-loader'" src/main/index.ts` returns 1
    - `rtk grep -c "lastBootstrapStatus" src/main/index.ts` returns ≥ 2 (declaration + use)
    - `rtk grep -c "snapshotBootstrapStatus" src/main/index.ts` returns ≥ 3 (helper + 2+ call sites)
    - `rtk grep -c "bootstrapProbe:" src/main/index.ts` returns 1
    - `rtk grep -c "bootstrapInstall:" src/main/index.ts` returns 1
    - `rtk grep -c "bootstrapCancelInstall:" src/main/index.ts` returns 1
    - `rtk grep -c "bootstrapGetHelp:" src/main/index.ts` returns 1
    - `rtk grep -c "appGetWorkspaceSplit:" src/main/index.ts` returns 1
    - `rtk grep -c "appSetWorkspaceSplit:" src/main/index.ts` returns 1
    - `rtk grep -c "ratio < 0.20 || ratio > 0.70" src/main/index.ts` returns ≥ 1 (range guard, T-03-12 mitigation)
    - `rtk grep -c "pushToRenderer(CHANNELS.bootstrapStatus" src/main/index.ts` returns ≥ 2 (initial emit + post-install emit)
    - `rtk grep -c "did-finish-load" src/main/index.ts` returns ≥ 1
    - Phase-2 wiring preserved: `rtk grep -c "acpSend:\\|sessionAcquire:\\|sessionRelease:" src/main/index.ts` returns ≥ 3
    - `rtk grep -c "viewerProbe:" src/main/index.ts` returns 0 (intentionally NOT wired — Plan 08 owns)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>index.ts wires Plan-4 modules into IpcDeps; emits bootstrap:status at did-finish-load and post-install; appSetWorkspaceSplit clamps + persists; Phase-2 wiring untouched; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 3: Bundle help/*.md into packaged builds via Forge config</name>
  <files>forge.config.ts</files>

  <read_first>
    - forge.config.ts (full file — current Phase-1 packaging config: makers, plugins, hooks)
    - src/main/bootstrap/help-loader.ts (Plan 04 — uses `app.getAppPath()` to locate help files)
    - .planning/research/STACK.md §1 (Electron Forge) §8 (Packaging)
  </read_first>

  <action>
    The `getHelpText` in Plan 04 reads `path.join(app.getAppPath(), 'src', 'main', 'bootstrap', 'help', '<dep>.md')`. In a Forge-packaged build, `app.getAppPath()` returns the unpacked-asar path which only includes files Forge bundles. Add Forge config to ensure the help/ directory ships.

    Choose **one** of these approaches; pick the one that matches the existing forge.config.ts structure:

    **Approach A (preferred — packagerConfig.extraResource):**
    ```typescript
    // forge.config.ts
    import type { ForgeConfig } from '@electron-forge/shared-types';
    // ... existing imports

    const config: ForgeConfig = {
      packagerConfig: {
        // ... existing entries
        extraResource: [
          // Bundles src/main/bootstrap/help/ into <Resources>/help/ at build time.
          // help-loader.ts must use app.getAppPath() in dev and process.resourcesPath in prod;
          // OR keep app.getAppPath() and add asarUnpack pattern (Approach B).
        ],
      },
      // ...
    };
    ```

    **Approach B (preferred if Vite copies source — simpler):** the Forge Vite plugin already includes the entire `src/main/` tree because `tsconfig.main.json` references it. The .md files travel through Vite's import graph if they're imported as raw text. Modify `help-loader.ts` to use Vite's `?raw` import pattern OR rely on `extraResource` to copy them as files.

    **Recommended implementation (Approach A with help-loader-update):**

    1. Update `forge.config.ts` `packagerConfig`:
       ```typescript
       packagerConfig: {
         // ... existing entries (asar config, app metadata, code-signing, etc.)
         extraResource: ['src/main/bootstrap/help'],
       },
       ```
       Forge copies the directory verbatim into the packaged app's resources path. The path inside the packaged app becomes `<Contents/Resources>/help/<dep>.md` on macOS, `resources/help/<dep>.md` on Windows.

    2. Update `src/main/bootstrap/help-loader.ts` (modify Plan 04's output): change `helpDir()` to detect production vs development:
       ```typescript
       function helpDir(): string {
         // In dev (Forge plugin-vite serves source), source path works.
         // In production-packaged builds, files live under process.resourcesPath/help.
         if (app.isPackaged) {
           return path.join(process.resourcesPath, 'help');
         }
         return path.join(app.getAppPath(), 'src', 'main', 'bootstrap', 'help');
       }
       ```

       (This is a small post-Plan-4 patch; flag in summary so reviewers see the cross-plan touch.)

    3. **Verify in a packaged build:** run `rtk pnpm package` (NOT `pnpm start` — that's dev mode with `app.isPackaged === false`). Inspect the produced bundle to confirm the help directory exists. `rtk find` or `rtk ls` against `out/<app-name>-darwin-arm64/<App>.app/Contents/Resources/help/` (mac) or `out/<app-name>-win32-x64/resources/help/` (win) should list the six .md files.

    4. **Linter:** Forge config is TS; `pnpm lint` covers it.

    **Discretion:**
    - If `extraResource` syntax in the current Forge version differs (some versions accept arrays, some objects), match the existing forge.config.ts pattern. If Phase 1 already declared an `extraResource` array, just append to it.
    - If the executor finds `pnpm package` failing for unrelated Phase-1 reasons (e.g., signing creds), the lint+build acceptance is sufficient; flag the package gap in summary.
  </action>

  <acceptance_criteria>
    - `rtk grep -c "extraResource" forge.config.ts` returns ≥ 1
    - `rtk grep -c "src/main/bootstrap/help" forge.config.ts` returns ≥ 1
    - `rtk grep -c "app.isPackaged" src/main/bootstrap/help-loader.ts` returns ≥ 1 (production-vs-dev branch)
    - `rtk grep -c "process.resourcesPath" src/main/bootstrap/help-loader.ts` returns ≥ 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
    - **Packaging spot-check (best-effort; may be skipped if signing credentials unavailable):** `rtk pnpm package` exits 0 and the produced bundle contains the help directory. If signing is unavailable on the dev machine, the unsigned-but-installable warning from Phase 1 D-14 is acceptable; just confirm the .md files end up in the resources path.
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>forge.config.ts includes help/ in extraResource; help-loader.ts branches on app.isPackaged; lint+build green; packaging spot-check confirms .md files ship.</done>
</task>

<task type="checkpoint:human-verify" gate="blocking">
  <name>Task 4: Manual end-to-end smoke test — bootstrap → gallery transition</name>
  <what-built>
    Wave-1 + Wave-2 plans together produce a launchable app with:
    - Aurora-desktop chrome and platform-native titlebar (Plan 01)
    - Schema v2 config + libreoffice / playwright probes (Plan 02)
    - Phase-3 IPC channels declared and session:status emitting (Plan 03)
    - Bootstrap installer dispatches PM commands and pipes logs (Plan 04)
    - Bootstrap UI rendering rows + help + log panes (Plan 05)
    - View-switcher routing bootstrap → gallery on probe-ok (this plan)
  </what-built>
  <how-to-verify>
    1. Run `rtk pnpm start` from the repo root. Wait for the Electron window to appear.

    2. **If your machine has all required deps installed** (node 20+, pnpm, python3, uv, Playwright Chromium):
       - You should land directly on the Gallery placeholder ("Gallery placeholder — wired in Plan 07").
       - The titlebar should be visible with a "Create new" button on the right.
       - On macOS, traffic lights should appear at top-left (positioned at x=14,y=14).
       - On Windows, the close/min/max buttons should match `#0a0d18` background, `#f5f6f9` symbol color.

    3. **If your machine is missing a required dep** (or you simulate a missing dep by moving the binary aside):
       - You should land on the Bootstrap view with the heading "Set up claude-pptx-design".
       - You should see six rows in this order: Node, pnpm, Python 3, uv, Playwright Chromium, LibreOffice (optional).
       - Each row should have a status bullet (green check / red filled / amber outline).
       - Clicking the "What is this?" caret should expand a help-text block with hand-authored markdown.
       - The "Continue to gallery" button should NOT be present until all required deps go green.
       - There should be no "Skip" button anywhere (BOOT-04 invariant).

    4. **Bootstrap install attempt** (do this only if you have a non-required missing dep — e.g., LibreOffice — to avoid actually breaking your environment):
       - Click "Install" on the LibreOffice row.
       - The button should change to "Installing…" and the install log pane should auto-expand below the row.
       - Lines from `brew install --cask libreoffice` (or `winget install ...`) should stream into the log pane in real time, in mono font.
       - On exit-success, the bullet should turn green, the button should disappear/become "Installed".
       - If install fails, the button should change to "Try again" and the log should remain visible.

    5. **Returning-launch BOOT-05 test** (optional):
       - Quit the app.
       - Move a required dep aside (e.g., `mv $(which uv) $(which uv).bak`).
       - Relaunch with `rtk pnpm start`.
       - You should see the Bootstrap view with the uv row flagged. (Whether it shows as "regressed" with the banner copy depends on the previousStatus tracking; first-launch-after-mv may show "missing" instead — both are acceptable for Phase 3.)
       - Restore the dep: `mv $(which uv).bak $(which uv)`.

    6. **Verify titlebar regions:** click and drag the empty space in the titlebar — the window should drag. Click the "Create new" button — it should not drag the window (drag-region opt-out).

    Note any deviations from the above. Approve only if the flow works end-to-end without crashes.
  </how-to-verify>
  <resume-signal>
    Type "approved" if the bootstrap → gallery flow works end-to-end. Type a description of issues encountered if anything fails (e.g., "App crashes on launch", "Install button doesn't trigger PM spawn", "Help text doesn't render", "Continue button visible when deps are missing"). The next plan (07) only runs after approval.
  </resume-signal>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Renderer subscribers → store mutators | `applySessionStatus` writes any payload into the store; payload type-checked at compile time |
| Renderer dispatchers → main IPC | `bootstrapProbe`, `appSetWorkspaceSplit` etc. — main validates ratio range; closed `DepName` union prevents arbitrary args |
| Forge build → packaged app | `extraResource` copies hand-authored .md files; help-loader reads them at runtime |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-03-32 | Tampering | Renderer dispatches `appSetWorkspaceSplit(99)` to corrupt config | mitigate | Range guard in `index.ts` Task 2 (`ratio < 0.20 || ratio > 0.70` returns `{ ok: false }`); Plan 02 validator double-checks on read. |
| T-03-33 | Tampering | Renderer flips `view = 'workspace'` to bypass bootstrap when deps missing | mitigate | `App.tsx` effect always honors `payload.ok` from the trusted main-side push when transitioning *into* gallery. The renderer-only bypass is detectable at the next probe; main process never trusts renderer's `view` state — bootstrap probe is server-authoritative. |
| T-03-34 | Tampering | Packaged build doesn't include help files; `getHelpText` returns empty string | mitigate | `extraResource` ensures inclusion; Task 3 acceptance criterion verifies the directory ships. Empty-string return is graceful (HelpText shows "Loading…" forever — visible UI bug, not a security issue). |
| T-03-35 | Spoofing | Returning launch could be stuck in inconsistent regressed state if previousStatus is wiped | accept | `lastBootstrapStatus` is module-scope memory — wiped on every app launch. First-launch-after-regression shows "missing" (not "regressed") which is still correct UX. The regressed surface is a nice-to-have, not BOOT-05's primary requirement. |
| T-03-36 | Race condition | Initial `bootstrap:status` push fires before renderer subscribes | mitigate | `BootstrapView` (Plan 05) calls `bootstrapProbe()` on mount as a catchup; race resolves within one tick. |

</threat_model>

<verification>
- `rtk pnpm lint` exits 0
- `rtk pnpm build` exits 0
- `rtk pnpm start` launches; bootstrap or gallery shows depending on dep state
- Continue button gates on all-required-green
- `rtk grep -c "Skip" src/renderer/components/bootstrap/BootstrapView.tsx src/renderer/App.tsx` returns 0 (BOOT-04)
- forge.config.ts ships help/ under extraResource
- help-loader uses `app.isPackaged` branch
- Manual smoke test approved by developer
</verification>

<success_criteria>
- app-shell.ts + session-status-store.ts wired into App.tsx view switcher
- App.tsx subscribes to onBootstrapStatus + onSessionStatus with cleanup; routes correctly
- index.ts plugs install/probe-status/help-loader into IpcDeps
- bootstrap:status emitted at did-finish-load AND after every install completes
- workspaceSplit handlers clamp [0.20, 0.70] and persist via saveConfigV2
- forge.config.ts ships help/ via extraResource; help-loader detects packaged-vs-dev
- Manual smoke test confirms bootstrap → gallery flow works end-to-end
- pnpm lint + build green
</success_criteria>

<output>
After completion, create `.planning/phases/03-end-to-end-path/03-06-app-shell-router-SUMMARY.md` summarizing: stores added, App.tsx routing semantics (workspace protection from yank-back, bootstrap-priority on regressed required), index.ts IpcDeps wiring (and viewerProbe gap reserved for Plan 08), Forge bundling approach + dev/prod help-loader branch, smoke test outcome.
</output>
