---
phase: 03-end-to-end-path
plan: 03
type: execute
wave: 1
depends_on: []
files_modified:
  - src/main/ipc.ts
  - src/preload/index.ts
  - src/main/session-store.ts
  - src/main/acp-manager.ts
autonomous: true
requirements: [SESSION-03, SESSION-04]
tags: [ipc, preload, session-status, channel-registry]

must_haves:
  truths:
    - "src/main/ipc.ts CHANNELS const includes all Phase-3 channels: bootstrap:probe, bootstrap:install, bootstrap:cancel-install, bootstrap:get-help, viewer:probe, app:get-workspace-split, app:set-workspace-split (request/response) and bootstrap:status, bootstrap:install-line, bootstrap:install-done, session:status (push) (D-51..D-54, D-61, D-63, D-65, D-67, D-69)"
    - "src/main/ipc.ts IpcDeps adds optional handler fields for every new request/response channel; registerIpc wires fall-through { ok: false } when handlers are missing (matches Phase 2 pattern)"
    - "src/preload/index.ts exposes typed Pattern A and Pattern B helpers for every Phase-3 channel; subscribers return their own unsubscribe (Pattern B)"
    - "src/preload/index.ts gates session:kill-debug behind process.env.NODE_ENV !== 'production' (D-70 — preserved Phase-2 invariant)"
    - "src/main/session-store.ts (or acp-manager.ts) emits session:status push events on every state transition (SPAWNING|IDLE|STREAMING|TOOL_PENDING|TTL_PENDING|KILLED) with payload { slug, state } (D-61)"
    - "session:status emit is double-written: pushToRenderer + logLine('INFO', '[acp:<slug>]', ...)"
    - "Channel additions do NOT change activity-state.ts (D-61: 'No state-machine changes')"
    - "Phase-2 channels (acp:send, session:acquire, session:release, session:kill-debug, server:get-port, acp:chunk, acp:error, acp:crash, viewer:reload, server:ready) remain registered and untouched"
  artifacts:
    - path: "src/main/ipc.ts"
      provides: "Extended CHANNELS const + IpcDeps interface + registerIpc handler additions"
      contains: "bootstrapProbe: 'bootstrap:probe', sessionStatus: 'session:status', viewerProbe: 'viewer:probe'"
    - path: "src/preload/index.ts"
      provides: "Typed electronAPI surface for Phase-3 channels with Pattern B unsubscribe"
      contains: "bootstrapProbe, viewerProbe, onBootstrapStatus, onBootstrapInstallLine, onBootstrapInstallDone, onSessionStatus"
    - path: "src/main/session-store.ts"
      provides: "session:status push emit on every state transition (D-61)"
      contains: "pushToRenderer(CHANNELS.sessionStatus,"
  key_links:
    - from: "src/main/ipc.ts CHANNELS"
      to: "src/preload/index.ts"
      via: "string literal channel names match"
      pattern: "'bootstrap:probe'|'session:status'|'viewer:probe'"
    - from: "src/main/session-store.ts"
      to: "renderer"
      via: "pushToRenderer(CHANNELS.sessionStatus, { slug, state }, getMainWebContents)"
      pattern: "pushToRenderer\\(.*sessionStatus"
    - from: "src/preload/index.ts onSessionStatus"
      to: "Pattern B subscriber"
      via: "on('session:status', cb) returns unsubscribe"
      pattern: "onSessionStatus:.*\\(p:.*=>.*on\\('session:status'"
---

<objective>
Land the typed IPC surface that every other Phase-3 plan depends on. Extend `src/main/ipc.ts` with the full Phase-3 channel registry (`bootstrap:*`, `viewer:probe`, `session:status`, `app:get/set-workspace-split`); extend `src/preload/index.ts` with the symmetrical typed surface (Pattern A request/response, Pattern B push-with-unsubscribe per Phase 2 D-47); add `session:status` emission on every state transition in `src/main/session-store.ts` (or its acp-manager callsites) so the renderer can drive warm-badge UI (D-61, SESSION-04) and the cold-start indicator (D-66, SESSION-03).

Purpose: Plans 04, 05, 06, 07, 08 all consume these channels. Declaring the full surface in one Wave-1 plan means downstream plans never re-touch the registry. The fall-through `{ ok: false }` pattern from Phase 2 D-47 means handlers can land in later waves without breaking compilation.
Output: Phase-3-complete IPC channel surface, typed and lint-clean, ready for Plans 04+ to plug handler implementations and renderer subscribers.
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
@.planning/phases/03-end-to-end-path/03-PATTERNS.md
@.planning/phases/02-transport-backbone/02-CONTEXT.md
@CLAUDE.md
@src/main/ipc.ts
@src/preload/index.ts
@src/main/session-store.ts
@src/main/acp-manager.ts
@src/main/activity-state.ts

<interfaces>
<!-- Phase-2 contracts to preserve. -->

From src/main/ipc.ts (current Phase-2 CHANNELS — DO NOT remove):
```typescript
export const CHANNELS = {
  acpSend: 'acp:send',
  sessionAcquire: 'session:acquire',
  sessionRelease: 'session:release',
  sessionKillDebug: 'session:kill-debug',
  serverGetPort: 'server:get-port',
  acpChunk: 'acp:chunk',
  acpError: 'acp:error',
  acpCrash: 'acp:crash',
  viewerReload: 'viewer:reload',
  serverReady: 'server:ready',
} as const;

export interface IpcDeps {
  port: number;
  getMainWebContents: () => WebContents | null;
  acpSend?: (slug: string, msg: string) => Promise<{ ok: boolean }>;
  sessionAcquire?: (slug: string) => Promise<{ ok: boolean }>;
  sessionRelease?: (slug: string) => Promise<{ ok: boolean }>;
  sessionKillDebug?: (slug: string) => Promise<{ ok: boolean }>;
}

export function pushToRenderer<T>(channel: ChannelName, payload: T, getMainWebContents: () => WebContents | null): boolean;
```

From src/preload/index.ts (current Phase-2 surface):
```typescript
function on<T>(channel: string, listener: (payload: T) => void): () => void { ... }

const electronAPI = Object.freeze({
  acpSend: (slug, msg) => ipcRenderer.invoke('acp:send', slug, msg),
  sessionAcquire: (slug) => ipcRenderer.invoke('session:acquire', slug),
  sessionRelease: (slug) => ipcRenderer.invoke('session:release', slug),
  sessionKillDebug: (slug) => ipcRenderer.invoke('session:kill-debug', slug),
  serverGetPort: () => ipcRenderer.invoke('server:get-port'),
  onAcpChunk: (cb) => on('acp:chunk', cb),
  onAcpError: (cb) => on('acp:error', cb),
  onAcpCrash: (cb) => on('acp:crash', cb),
  onViewerReload: (cb) => on('viewer:reload', cb),
  onServerReady: (cb) => on('server:ready', cb),
});
```

Phase-3 target additions:

```typescript
// CHANNELS additions:
bootstrapProbe: 'bootstrap:probe',
bootstrapInstall: 'bootstrap:install',
bootstrapCancelInstall: 'bootstrap:cancel-install',
bootstrapGetHelp: 'bootstrap:get-help',
viewerProbe: 'viewer:probe',
appGetWorkspaceSplit: 'app:get-workspace-split',
appSetWorkspaceSplit: 'app:set-workspace-split',
// Push events:
bootstrapStatus: 'bootstrap:status',
bootstrapInstallLine: 'bootstrap:install-line',
bootstrapInstallDone: 'bootstrap:install-done',
sessionStatus: 'session:status',

// IpcDeps additions (all optional — fall-through to { ok: false }):
bootstrapProbe?: () => Promise<BootstrapStatusPayload>;
bootstrapInstall?: (dep: string) => Promise<{ ok: boolean }>;
bootstrapCancelInstall?: (dep: string) => Promise<{ ok: boolean }>;
bootstrapGetHelp?: (dep: string) => Promise<string>;
viewerProbe?: (slug: string) => Promise<{ ok: boolean; status: number; path: string }>;
appGetWorkspaceSplit?: () => Promise<number>;
appSetWorkspaceSplit?: (ratio: number) => Promise<{ ok: boolean }>;

// Payload types:
export interface BootstrapStatusPayload {
  ok: boolean;
  missingRequired: DepName[];
  regressedOptional: DepName[];
  // Per-dep status snapshot for the UI:
  deps: Array<{ name: DepName; required: boolean; status: 'ok' | 'missing' | 'regressed'; pathOrFlag: string | boolean | null }>;
}
export type DepName = 'node' | 'pnpm' | 'python3' | 'uv' | 'playwrightChromium' | 'libreoffice';
export type SessionStatePayload = { slug: string; state: 'SPAWNING' | 'IDLE' | 'STREAMING' | 'TOOL_PENDING' | 'TTL_PENDING' | 'KILLED' };
```

From src/main/activity-state.ts (current — DO NOT modify per D-61):
```typescript
// state machine: SPAWNING → IDLE → STREAMING → TOOL_PENDING → IDLE → TTL_PENDING → SHUTTING_DOWN → KILLED
// transition() is the single mutator; emit session:status next to every transition() call site
```
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <name>Task 1: Extend CHANNELS + IpcDeps in src/main/ipc.ts (D-51..D-54, D-61, D-63, D-65, D-67, D-69)</name>
  <files>src/main/ipc.ts</files>

  <read_first>
    - src/main/ipc.ts (full file — current Phase-2 CHANNELS, IpcDeps, registerIpc, pushToRenderer)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/main/ipc.ts (extend ...)" — exact extension shape
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md "Files this phase rewrites or adds" (the bulleted IPC channel list)
    - .planning/phases/02-transport-backbone/02-CONTEXT.md D-26, D-47 (typed channel registry pattern, fall-through { ok: false })
  </read_first>

  <action>
    Open `src/main/ipc.ts`. Make these additions; preserve every Phase-2 channel + handler.

    1. **Define payload types** (top of file, before `CHANNELS`):
       ```typescript
       export type DepName = 'node' | 'pnpm' | 'python3' | 'uv' | 'playwrightChromium' | 'libreoffice';

       export interface BootstrapDepRow {
         name: DepName;
         required: boolean;
         status: 'ok' | 'missing' | 'regressed';
         pathOrFlag: string | boolean | null;
       }

       export interface BootstrapStatusPayload {
         ok: boolean;
         missingRequired: DepName[];
         regressedOptional: DepName[];
         deps: BootstrapDepRow[];
       }

       export type SessionState =
         | 'SPAWNING'
         | 'IDLE'
         | 'STREAMING'
         | 'TOOL_PENDING'
         | 'TTL_PENDING'
         | 'SHUTTING_DOWN'
         | 'KILLED';

       export interface SessionStatusPayload {
         slug: string;
         state: SessionState;
       }

       export interface BootstrapInstallLinePayload {
         dep: DepName;
         line: string;
         stream: 'stdout' | 'stderr';
       }

       export interface BootstrapInstallDonePayload {
         dep: DepName;
         ok: boolean;
         exitCode: number;
       }

       export interface ViewerProbeResult {
         ok: boolean;
         status: number;
         path: string;
       }
       ```

    2. **Extend `CHANNELS`** — add after the existing `serverReady: 'server:ready'`:
       ```typescript
       // Phase 3 — request/response
       bootstrapProbe: 'bootstrap:probe',
       bootstrapInstall: 'bootstrap:install',
       bootstrapCancelInstall: 'bootstrap:cancel-install',
       bootstrapGetHelp: 'bootstrap:get-help',
       viewerProbe: 'viewer:probe',
       appGetWorkspaceSplit: 'app:get-workspace-split',
       appSetWorkspaceSplit: 'app:set-workspace-split',
       // Phase 3 — push
       bootstrapStatus: 'bootstrap:status',
       bootstrapInstallLine: 'bootstrap:install-line',
       bootstrapInstallDone: 'bootstrap:install-done',
       sessionStatus: 'session:status',
       ```
       Keep `as const`. The `ChannelName` type updates automatically.

    3. **Extend `IpcDeps`** — add optional handler fields after the existing `sessionKillDebug?:` line:
       ```typescript
       bootstrapProbe?: () => Promise<BootstrapStatusPayload>;
       bootstrapInstall?: (dep: DepName) => Promise<{ ok: boolean }>;
       bootstrapCancelInstall?: (dep: DepName) => Promise<{ ok: boolean }>;
       bootstrapGetHelp?: (dep: DepName) => Promise<string>;
       viewerProbe?: (slug: string) => Promise<ViewerProbeResult>;
       appGetWorkspaceSplit?: () => Promise<number>;
       appSetWorkspaceSplit?: (ratio: number) => Promise<{ ok: boolean }>;
       ```

    4. **Extend `registerIpc`** — add fall-through handlers, mirroring the Phase-2 pattern (lines 66-81):
       ```typescript
       ipcMain.handle(CHANNELS.bootstrapProbe, async () => {
         if (deps.bootstrapProbe) return deps.bootstrapProbe();
         return { ok: false, missingRequired: [], regressedOptional: [], deps: [] } satisfies BootstrapStatusPayload;
       });
       ipcMain.handle(CHANNELS.bootstrapInstall, async (_e, dep: DepName) => {
         if (deps.bootstrapInstall) return deps.bootstrapInstall(dep);
         return { ok: false };
       });
       ipcMain.handle(CHANNELS.bootstrapCancelInstall, async (_e, dep: DepName) => {
         if (deps.bootstrapCancelInstall) return deps.bootstrapCancelInstall(dep);
         return { ok: false };
       });
       ipcMain.handle(CHANNELS.bootstrapGetHelp, async (_e, dep: DepName) => {
         if (deps.bootstrapGetHelp) return deps.bootstrapGetHelp(dep);
         return '';
       });
       ipcMain.handle(CHANNELS.viewerProbe, async (_e, slug: string) => {
         if (deps.viewerProbe) return deps.viewerProbe(slug);
         return { ok: false, status: 0, path: '' } satisfies ViewerProbeResult;
       });
       ipcMain.handle(CHANNELS.appGetWorkspaceSplit, async () => {
         if (deps.appGetWorkspaceSplit) return deps.appGetWorkspaceSplit();
         return 0.38; // D-63 default
       });
       ipcMain.handle(CHANNELS.appSetWorkspaceSplit, async (_e, ratio: number) => {
         if (deps.appSetWorkspaceSplit) return deps.appSetWorkspaceSplit(ratio);
         return { ok: false };
       });
       ```

    5. **DO NOT** remove or modify `sessionKillDebug` registration — it stays declared (D-70 keeps the channel for in-development testing; production gating is in preload, not main).

    6. **Comment update:** the file header currently references Phase 2 plan numbers. Add a short note: `// Phase 3 (Plan 03) extends with bootstrap:*, viewer:probe, session:status, app:*-workspace-split.`
  </action>

  <acceptance_criteria>
    - `rtk grep -c "bootstrapProbe: 'bootstrap:probe'" src/main/ipc.ts` returns 1
    - `rtk grep -c "bootstrapInstall: 'bootstrap:install'" src/main/ipc.ts` returns 1
    - `rtk grep -c "bootstrapCancelInstall: 'bootstrap:cancel-install'" src/main/ipc.ts` returns 1
    - `rtk grep -c "bootstrapGetHelp: 'bootstrap:get-help'" src/main/ipc.ts` returns 1
    - `rtk grep -c "viewerProbe: 'viewer:probe'" src/main/ipc.ts` returns 1
    - `rtk grep -c "appGetWorkspaceSplit: 'app:get-workspace-split'" src/main/ipc.ts` returns 1
    - `rtk grep -c "appSetWorkspaceSplit: 'app:set-workspace-split'" src/main/ipc.ts` returns 1
    - `rtk grep -c "bootstrapStatus: 'bootstrap:status'" src/main/ipc.ts` returns 1
    - `rtk grep -c "bootstrapInstallLine: 'bootstrap:install-line'" src/main/ipc.ts` returns 1
    - `rtk grep -c "bootstrapInstallDone: 'bootstrap:install-done'" src/main/ipc.ts` returns 1
    - `rtk grep -c "sessionStatus: 'session:status'" src/main/ipc.ts` returns 1
    - `rtk grep -c "export interface BootstrapStatusPayload" src/main/ipc.ts` returns 1
    - `rtk grep -c "export interface SessionStatusPayload" src/main/ipc.ts` returns 1
    - `rtk grep -c "export type DepName" src/main/ipc.ts` returns 1
    - `rtk grep -c "ipcMain.handle(CHANNELS.bootstrapProbe" src/main/ipc.ts` returns 1
    - `rtk grep -c "ipcMain.handle(CHANNELS.viewerProbe" src/main/ipc.ts` returns 1
    - `rtk grep -c "ipcMain.handle(CHANNELS.appSetWorkspaceSplit" src/main/ipc.ts` returns 1
    - `rtk grep -c "acpSend: 'acp:send'" src/main/ipc.ts` returns 1 (Phase-2 invariant)
    - `rtk grep -c "viewerReload: 'viewer:reload'" src/main/ipc.ts` returns 1 (Phase-2 invariant)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>ipc.ts has all 11 new channels, all 7 new IpcDeps fields, all 7 new fall-through handlers, all payload types exported. Phase-2 channels untouched.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 2: Extend preload electronAPI with Phase-3 typed surface (D-47, D-70)</name>
  <files>src/preload/index.ts</files>

  <read_first>
    - src/preload/index.ts (full file — current Phase-2 typed surface, `on<T>` helper, NODE_ENV gate for sessionKillDebug)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/preload/index.ts (extend — typed surface for Phase 3 IPC, D-47)"
    - .planning/phases/02-transport-backbone/02-CONTEXT.md D-47 (Pattern A invoke + Pattern B subscriber-with-unsubscribe)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-70 (session:kill-debug behind process.env.NODE_ENV gate — preserved Phase-2 behavior)
  </read_first>

  <action>
    Open `src/preload/index.ts`. Add Phase-3 entries to the `electronAPI` object; do not remove any Phase-2 entries.

    1. **Import payload types** from `../main/ipc`:
       ```typescript
       import type {
         BootstrapStatusPayload,
         SessionStatusPayload,
         BootstrapInstallLinePayload,
         BootstrapInstallDonePayload,
         ViewerProbeResult,
         DepName,
       } from '../main/ipc';
       ```
       (Type-only import — no runtime dep on main bundle. Verify the existing tsconfig.preload.json allows this; current Phase-2 preload likely already imports types from main. If it does NOT, define the same types inline in preload — but prefer the import to keep a single source of truth.)

    2. **Extend the `electronAPI` `Object.freeze({...})` literal** with Pattern A entries:
       ```typescript
       bootstrapProbe: () =>
         ipcRenderer.invoke('bootstrap:probe') as Promise<BootstrapStatusPayload>,
       bootstrapInstall: (dep: DepName) =>
         ipcRenderer.invoke('bootstrap:install', dep) as Promise<{ ok: boolean }>,
       bootstrapCancelInstall: (dep: DepName) =>
         ipcRenderer.invoke('bootstrap:cancel-install', dep) as Promise<{ ok: boolean }>,
       bootstrapGetHelp: (dep: DepName) =>
         ipcRenderer.invoke('bootstrap:get-help', dep) as Promise<string>,
       viewerProbe: (slug: string) =>
         ipcRenderer.invoke('viewer:probe', slug) as Promise<ViewerProbeResult>,
       appGetWorkspaceSplit: () =>
         ipcRenderer.invoke('app:get-workspace-split') as Promise<number>,
       appSetWorkspaceSplit: (ratio: number) =>
         ipcRenderer.invoke('app:set-workspace-split', ratio) as Promise<{ ok: boolean }>,
       ```

    3. **Add Pattern B subscriber entries** using the existing `on<T>` helper (current line ~57-64):
       ```typescript
       onBootstrapStatus: (cb: (p: BootstrapStatusPayload) => void): (() => void) =>
         on<BootstrapStatusPayload>('bootstrap:status', cb),
       onBootstrapInstallLine: (cb: (p: BootstrapInstallLinePayload) => void): (() => void) =>
         on<BootstrapInstallLinePayload>('bootstrap:install-line', cb),
       onBootstrapInstallDone: (cb: (p: BootstrapInstallDonePayload) => void): (() => void) =>
         on<BootstrapInstallDonePayload>('bootstrap:install-done', cb),
       onSessionStatus: (cb: (p: SessionStatusPayload) => void): (() => void) =>
         on<SessionStatusPayload>('session:status', cb),
       ```

    4. **Preserve Phase-2 invariants:**
       - `sessionKillDebug` already gated behind `process.env.NODE_ENV !== 'production'` per D-47/D-70 — confirm via grep; do not modify.
       - Every Pattern B subscriber returns its own unsubscribe per Phase-2 D-47.
       - Never expose `ipcRenderer` itself via `contextBridge`.
       - The `on<T>` helper signature stays unchanged.

    5. **Update the `ElectronAPI` type** if the file declares an explicit interface (current preload may inline the type via `typeof electronAPI`; either pattern is fine — just keep it consistent). If a `globalThis` augmentation declares `window.electronAPI`, ensure it remains assignable to the new (extended) `typeof electronAPI`.

    6. **Lint pass:** the file must pass `pnpm lint`. Biome enforces 2-space indent, line width 100, trailing commas, double quotes.
  </action>

  <acceptance_criteria>
    - `rtk grep -c "bootstrapProbe:" src/preload/index.ts` returns 1
    - `rtk grep -c "bootstrapInstall:" src/preload/index.ts` returns 1
    - `rtk grep -c "bootstrapCancelInstall:" src/preload/index.ts` returns 1
    - `rtk grep -c "bootstrapGetHelp:" src/preload/index.ts` returns 1
    - `rtk grep -c "viewerProbe:" src/preload/index.ts` returns 1
    - `rtk grep -c "appGetWorkspaceSplit:" src/preload/index.ts` returns 1
    - `rtk grep -c "appSetWorkspaceSplit:" src/preload/index.ts` returns 1
    - `rtk grep -c "onBootstrapStatus:" src/preload/index.ts` returns 1
    - `rtk grep -c "onBootstrapInstallLine:" src/preload/index.ts` returns 1
    - `rtk grep -c "onBootstrapInstallDone:" src/preload/index.ts` returns 1
    - `rtk grep -c "onSessionStatus:" src/preload/index.ts` returns 1
    - `rtk grep -c "process.env.NODE_ENV" src/preload/index.ts` returns ≥ 1 (D-70 invariant — sessionKillDebug gating)
    - `rtk grep -c "ipcRenderer.invoke('bootstrap:probe')" src/preload/index.ts` returns 1
    - `rtk grep -c "ipcRenderer.invoke('viewer:probe', slug)" src/preload/index.ts` returns 1
    - `rtk grep -c "BootstrapStatusPayload" src/preload/index.ts` returns ≥ 2 (import + usage)
    - Phase-2 entries preserved: `rtk grep -c "acpSend:" src/preload/index.ts` returns 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>preload exposes all 11 Phase-3 entries (7 Pattern A + 4 Pattern B), each typed against ipc.ts payloads, each Pattern B subscriber returns unsubscribe; Phase-2 surface untouched.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 3: Emit session:status push events on every state transition (D-61)</name>
  <files>src/main/session-store.ts, src/main/acp-manager.ts</files>

  <read_first>
    - src/main/session-store.ts (full file — current Map<slug, ActivityState> + helpers)
    - src/main/acp-manager.ts (full file — every callsite of `transition()` from `activity-state.ts`; these are where session:status emits piggyback)
    - src/main/activity-state.ts (DO NOT modify per D-61 "No state-machine changes" — read-only to confirm `transition()` signature and possible states)
    - src/main/file-watcher.ts (lines 95-109 — analog `pushToRenderer` shape per PATTERNS.md §"src/main/session-store.ts")
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-61
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/main/session-store.ts (extend — emit `session:status` push event, D-61)"
  </read_first>

  <action>
    Implement the `session:status` push so renderer surfaces (gallery warm dot per SESSION-04, viewer cold-start indicator per SESSION-03 / D-66) react to state changes.

    Two implementation options — pick the simpler one that matches the existing acp-manager structure:

    **Option A (recommended):** add the emit at every callsite of `transition(activity, NEW_STATE)` inside `src/main/acp-manager.ts`. After each `transition` call, append:
    ```typescript
    pushToRenderer(
      CHANNELS.sessionStatus,
      { slug, state: activity.state },
      getMainWebContents,
    );
    void logLine('INFO', `[acp:${slug}]`, `session:status emitted state=${activity.state}`);
    ```

    **Option B:** add a small helper in `src/main/session-store.ts`:
    ```typescript
    export function setSessionStateAndPush(
      slug: string,
      activity: ActivityState,
      newState: SessionStateName,
      deps: { getMainWebContents: () => WebContents | null }
    ): void {
      transition(activity, newState);
      pushToRenderer(
        CHANNELS.sessionStatus,
        { slug, state: activity.state },
        deps.getMainWebContents,
      );
      void logLine('INFO', `[acp:${slug}]`, `session:status emitted state=${activity.state}`);
    }
    ```
    then refactor every `transition(activity, X)` call in acp-manager to `setSessionStateAndPush(slug, activity, X, deps)`.

    **Pick Option A** unless the call-site count exceeds ~6 (Option B's helper-extraction overhead is justified beyond that). Either way:

    1. **Required emit points** (must fire `session:status` for every state transition):
       - On spawn start → `state: 'SPAWNING'`
       - When the ACP child reports `initialize` complete + the bridge is ready → `state: 'IDLE'`
       - When `acp:send` is called → `state: 'STREAMING'`
       - When the agent issues a tool call → `state: 'TOOL_PENDING'`
       - When the tool resolves → `state: 'IDLE'` (back to idle)
       - When the renderer fires `session:released` and TTL starts → `state: 'TTL_PENDING'`
       - On TTL fire + active-work-clear → `state: 'SHUTTING_DOWN'`
       - On clean exit → `state: 'KILLED'`
       - On crash before respawn-attempt → `state: 'KILLED'` (renderer treats as terminal; respawn re-emits `'SPAWNING'`)

       If acp-manager already groups some of these (e.g., the SPAWNING→IDLE handoff is in a single bridge.onReady callback), that's fine — emit at the single point that mutates `activity.state`.

    2. **Imports:** in `acp-manager.ts`, ensure `CHANNELS`, `pushToRenderer`, and `SessionStatusPayload` are imported from `./ipc`. `logLine` is already imported from `./log-sink` per Phase 2.

    3. **getMainWebContents access:** the `acp-manager` module already receives a `deps` object (or similar) that includes `getMainWebContents` (used elsewhere for `acp:chunk` / `acp:error` / `acp:crash` pushes). Reuse the same accessor — do NOT introduce a new global.

    4. **DO NOT modify `activity-state.ts`.** D-61: "No state-machine changes." Only callsites mutate. The state machine's `transition()` function and its enum stay byte-identical.

    5. **DO NOT modify `session-store.ts`'s public API surface for Phase-2 callers.** If you add `setSessionStateAndPush`, it's an addition; existing exports remain. Phase-2 SC verification still passes.

    6. **Bounded log noise:** every emit logs once per transition. If state churn (IDLE↔STREAMING during a chatty stream) becomes log-spammy, it's still bounded by the state machine — no unbounded loop. Acceptable.

    7. **Edge case — session not yet started:** if the renderer subscribes before any session exists, `onSessionStatus` simply receives no events. That's correct (gallery cards default to "no warm dot" until they hear from a slug). No special replay logic needed in Phase 3.
  </action>

  <acceptance_criteria>
    - `rtk grep -c "pushToRenderer(CHANNELS.sessionStatus" src/main/acp-manager.ts` returns ≥ 4 (covers SPAWNING, IDLE, STREAMING, TOOL_PENDING transitions at minimum; ideally ≥ 6 for the full set)
    - `rtk grep -c "pushToRenderer(CHANNELS.sessionStatus\\|setSessionStateAndPush" src/main/acp-manager.ts` returns ≥ 6
    - `rtk grep -c "session:status emitted" src/main/acp-manager.ts src/main/session-store.ts` returns ≥ 1 (logLine confirms emit)
    - `rtk grep -c "transition(activity\\|transition(this.activity" src/main/activity-state.ts` returns same count as before this task (state machine untouched — verify by `git diff` showing 0 line changes in `activity-state.ts`)
    - `rtk git diff src/main/activity-state.ts | wc -l` returns 0 (D-61 invariant)
    - `rtk grep -c "import.*CHANNELS.*from.*ipc" src/main/acp-manager.ts` returns ≥ 1
    - `rtk grep -c "SessionStatusPayload\\|state: activity.state" src/main/acp-manager.ts src/main/session-store.ts` returns ≥ 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build && rtk git diff --stat src/main/activity-state.ts</automated>
  </verify>

  <done>session:status emits at every state transition with payload { slug, state }; activity-state.ts unchanged; logLine double-write present; lint+build green.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Renderer → main (IPC invoke) | Every `ipcRenderer.invoke` arg crosses the contextIsolation boundary; main handlers must validate |
| Main → renderer (push events) | `webContents.send` payloads carry main-process state; renderer cannot tamper |
| Preload → renderer | `contextBridge.exposeInMainWorld('electronAPI', ...)` — the only escape hatch for IPC |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-03-10 | Tampering | Renderer sends arbitrary `dep` string to `bootstrap:install` (e.g., `'sudo rm -rf'` or path traversal) | mitigate | Plan 04 (handler implementation) MUST validate `dep` against the closed `DepName` union before any spawn. This plan declares the typed surface; the runtime guard belongs to Plan 04 and is reiterated there. |
| T-03-11 | Tampering | Renderer sends arbitrary `slug` to `viewer:probe` (e.g., `'../../etc/passwd'`) | mitigate | Plan 04 / 06 (handler implementation) MUST reuse the Phase-2 D-38 path-traversal guard regex (`^[a-z0-9-]+$` or whatever the existing watcher uses) before assembling the URL. Declared here; enforced where the handler lives. |
| T-03-12 | Tampering | Renderer sends out-of-range `ratio` to `app:set-workspace-split` | mitigate | Phase 3 Plan 08 handler clamps to [0.20, 0.70]; Plan 02 config validator double-checks the persisted value. |
| T-03-13 | Information disclosure | `session:status` reveals slug + state to renderer | accept | Slug + state are already known to the renderer that triggered the session. No cross-tenant leak (single-user desktop app). |
| T-03-14 | Spoofing | Malicious renderer extension/JS forges a `session:status` event | accept | Electron contextIsolation prevents direct `ipcRenderer` access; only the preload's typed surface is exposed. Renderer cannot inject events. |
| T-03-15 | Repudiation | session:status emits not logged | mitigate | Every emit calls `logLine('INFO', '[acp:<slug>]', 'session:status emitted state=...')` — Phase 2 D-48 sink captures with rotation. |
| T-03-16 | Elevation of privilege | session:kill-debug exposed in production | mitigate | `process.env.NODE_ENV !== 'production'` gate in preload (Phase-2 invariant; verified by acceptance criterion). |

</threat_model>

<verification>
- `rtk pnpm lint` exits 0
- `rtk pnpm build` exits 0
- All 11 new channels registered in CHANNELS const
- Preload surface mirrors the channel set with proper types
- session:status fires on every state transition (≥ 6 emit points in acp-manager)
- activity-state.ts byte-identical (0 lines changed)
</verification>

<success_criteria>
- ipc.ts: 11 new channels + 7 IpcDeps fields + 7 fall-through handlers + 5 payload types exported
- preload: 7 Pattern A + 4 Pattern B Phase-3 entries; sessionKillDebug NODE_ENV gate preserved
- acp-manager: session:status pushed on every state transition; activity-state.ts untouched
- pnpm lint + pnpm build green
- Phase-2 channels and behaviors fully preserved
</success_criteria>

<output>
After completion, create `.planning/phases/03-end-to-end-path/03-03-ipc-channels-SUMMARY.md` summarizing: 11 channels added, 5 payload types exported, preload surface extended, session:status emit count and call-sites, activity-state.ts byte-unchanged.
</output>
