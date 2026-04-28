// src/main/ipc.ts
//
// Typed IPC channel registry (D-26, D-47).
//
// Single source of truth for every ipcMain.handle / webContents.send name
// used between main and the preload bridge. Preload (src/preload/index.ts)
// imports the same CHANNELS constant so any rename here is a compile error
// in the renderer-side wiring - the contract stays symmetrical.
//
// In Phase 2:
//   - request/response handlers (ipcMain.handle) are filled in by Plan 04
//     (acp:send, session:*) and Plan 05 (server:get-port).
//   - push events (webContents.send) are emitted from acp-manager (Plan 04),
//     http-server (Plan 05), and file-watcher (Plan 06).
// This plan only declares the names + the registerIpc() shell.
// Phase 3 (Plan 03) extends with bootstrap:*, viewer:probe, session:status,
// and app:*-workspace-split.

import { ipcMain, type WebContents } from 'electron';

export type DepName =
  | 'node'
  | 'pnpm'
  | 'python3'
  | 'uv'
  | 'playwrightChromium'
  | 'libreoffice';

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

export interface DeckMeta {
  slug: string;
  mtime: number;
  hasThumb: boolean;
  /** Consecutive screenshots from slide-01.png up (max 3). Used for gallery fan-out. */
  previewLayers: number;
  slideCount: number | null;
  hasNotes: boolean;
  designSystem: string | null;
}

export interface TranscriptSnapshot {
  schema: 'v1';
  turns: unknown[];
}

/** 04-05 (D-120) — payload pushed to renderer when an export completes. */
export interface ExportDetectedPayload {
  slug: string;
  absPath: string;
}

/** All channel names. NEVER reference these as string literals from main. */
export const CHANNELS = {
  // Request/response - ipcRenderer.invoke
  acpSend: 'acp:send',
  chatStop: 'chat:stop',
  sessionAcquire: 'session:acquire',
  sessionRelease: 'session:release',
  sessionKillDebug: 'session:kill-debug',
  transcriptRead: 'transcript:read',
  transcriptWrite: 'transcript:write',
  openExisting: 'workspace:open-existing',
  tweaksSetKeys: 'tweaks:set-keys',
  fileReveal: 'file:reveal',
  exportReveal: 'export:reveal',
  keyboardFullscreen: 'keyboard:fullscreen',
  serverGetPort: 'server:get-port',
  // Push - webContents.send
  acpChunk: 'acp:chunk',
  acpError: 'acp:error',
  acpCrash: 'acp:crash',
  viewerReload: 'viewer:reload',
  serverReady: 'server:ready',
  tweaksNotice: 'tweaks:notice',
  exportDetected: 'export:detected',
  // Phase 3 - request/response
  bootstrapProbe: 'bootstrap:probe',
  bootstrapInstall: 'bootstrap:install',
  bootstrapCancelInstall: 'bootstrap:cancel-install',
  bootstrapGetHelp: 'bootstrap:get-help',
  viewerProbe: 'viewer:probe',
  galleryList: 'gallery:list',
  appGetWorkspaceSplit: 'app:get-workspace-split',
  appSetWorkspaceSplit: 'app:set-workspace-split',
  // Phase 3 - push
  bootstrapStatus: 'bootstrap:status',
  bootstrapInstallLine: 'bootstrap:install-line',
  bootstrapInstallDone: 'bootstrap:install-done',
  bootstrapRegressionDetected: 'bootstrap:regression-detected',
  sessionStatus: 'session:status',
} as const;

export type ChannelName = (typeof CHANNELS)[keyof typeof CHANNELS];

/**
 * Dependencies the IPC handlers need. Filled in across Plans 04/05;
 * Plan 07's index.ts wires them. Phase 2 is single-window so we hold
 * one WebContents reference for push events.
 */
export interface IpcDeps {
  port: number;
  getMainWebContents: () => WebContents | null;
  // The following are populated by Plan 04 / Plan 05 / Plan 06 - see those plans.
  // Kept optional so this file typechecks alone in Wave 1.
  acpSend?: (slug: string, msg: string) => Promise<{ ok: boolean }>;
  cancelTurn?: (slug: string) => Promise<{ ok: boolean }>;
  sessionAcquire?: (slug: string) => Promise<{ ok: boolean }>;
  sessionRelease?: (slug: string) => Promise<{ ok: boolean }>;
  sessionKillDebug?: (slug: string) => Promise<{ ok: boolean }>;
  readTranscript?: (slug: string) => Promise<TranscriptSnapshot | null>;
  writeTranscript?: (slug: string, snapshot: TranscriptSnapshot) => Promise<{ ok: boolean }>;
  openExisting?: (
    slug: string,
  ) => Promise<{ ok: boolean; transcript: TranscriptSnapshot | null; handoff?: string }>;
  tweaksSetKeys?: (slug: string, edits: Record<string, unknown>) => Promise<{ ok: boolean }>;
  fileReveal?: (absPath: string) => Promise<{ ok: boolean }>;
  exportReveal?: (absPath: string) => Promise<{ ok: boolean }>;
  keyboardFullscreen?: (action: 'toggle' | 'exit') => Promise<{ ok: boolean; fullScreen?: boolean }>;
  bootstrapProbe?: () => Promise<BootstrapStatusPayload>;
  bootstrapInstall?: (dep: DepName) => Promise<{ ok: boolean }>;
  bootstrapCancelInstall?: (dep: DepName) => Promise<{ ok: boolean }>;
  bootstrapGetHelp?: (dep: DepName) => Promise<string>;
  viewerProbe?: (slug: string) => Promise<ViewerProbeResult>;
  galleryList?: () => Promise<DeckMeta[]>;
  appGetWorkspaceSplit?: () => Promise<number>;
  appSetWorkspaceSplit?: (ratio: number) => Promise<{ ok: boolean }>;
}

/**
 * Register every Phase 2 IPC handler against the supplied deps.
 * Plans 04/05/06 contribute their handlers via the IpcDeps fields.
 * Idempotent: safe to call once from Plan 07's index.ts wiring.
 */
export function registerIpc(deps: IpcDeps): void {
  // server:get-port - Plan 05 contract, but trivially implementable here
  // because the port is captured in deps.
  ipcMain.handle(CHANNELS.serverGetPort, () => deps.port);

  // The following are wired by Plans 04/05/06 by populating deps.*; if
  // a handler is missing in deps, fall through to a typed { ok: false }
  // so the renderer never sees a Promise rejection from a missing handler.
  ipcMain.handle(CHANNELS.acpSend, async (_e, slug: string, msg: string) => {
    if (deps.acpSend) return deps.acpSend(slug, msg);
    return { ok: false };
  });
  ipcMain.handle(CHANNELS.chatStop, async (_e, slug: string) => {
    if (deps.cancelTurn) return deps.cancelTurn(slug);
    return { ok: false };
  });
  ipcMain.handle(CHANNELS.sessionAcquire, async (_e, slug: string) => {
    if (deps.sessionAcquire) return deps.sessionAcquire(slug);
    return { ok: false };
  });
  ipcMain.handle(CHANNELS.sessionRelease, async (_e, slug: string) => {
    if (deps.sessionRelease) return deps.sessionRelease(slug);
    return { ok: false };
  });
  ipcMain.handle(CHANNELS.sessionKillDebug, async (_e, slug: string) => {
    if (deps.sessionKillDebug) return deps.sessionKillDebug(slug);
    return { ok: false };
  });
  ipcMain.handle(CHANNELS.transcriptRead, async (_e, slug: string) => {
    if (deps.readTranscript) return deps.readTranscript(slug);
    return null;
  });
  ipcMain.handle(CHANNELS.transcriptWrite, async (_e, slug: string, snapshot: TranscriptSnapshot) => {
    if (deps.writeTranscript) return deps.writeTranscript(slug, snapshot);
    return { ok: false };
  });
  ipcMain.handle(CHANNELS.openExisting, async (_e, slug: string) => {
    if (deps.openExisting) return deps.openExisting(slug);
    return { ok: false, transcript: null };
  });
  ipcMain.handle(CHANNELS.tweaksSetKeys, async (_e, slug: string, edits: Record<string, unknown>) => {
    if (deps.tweaksSetKeys) return deps.tweaksSetKeys(slug, edits);
    return { ok: false };
  });
  ipcMain.handle(CHANNELS.fileReveal, async (_e, absPath: string) => {
    if (deps.fileReveal) return deps.fileReveal(absPath);
    return { ok: false };
  });
  ipcMain.handle(CHANNELS.exportReveal, async (_e, absPath: string) => {
    if (deps.exportReveal) return deps.exportReveal(absPath);
    return { ok: false };
  });
  ipcMain.handle(CHANNELS.keyboardFullscreen, async (_e, action: 'toggle' | 'exit') => {
    if (deps.keyboardFullscreen) return deps.keyboardFullscreen(action);
    return { ok: false };
  });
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
  ipcMain.handle(CHANNELS.galleryList, async () => {
    if (deps.galleryList) return deps.galleryList();
    return [];
  });
  ipcMain.handle(CHANNELS.appGetWorkspaceSplit, async () => {
    if (deps.appGetWorkspaceSplit) return deps.appGetWorkspaceSplit();
    return 0.38;
  });
  ipcMain.handle(CHANNELS.appSetWorkspaceSplit, async (_e, ratio: number) => {
    if (deps.appSetWorkspaceSplit) return deps.appSetWorkspaceSplit(ratio);
    return { ok: false };
  });
}

/**
 * Push event helper - Plans 04/05/06 call this to fan-out to the renderer.
 * Returns false if no WebContents is available (e.g., window not yet shown).
 */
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
