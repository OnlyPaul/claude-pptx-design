import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  BootstrapInstallDonePayload,
  BootstrapInstallLinePayload,
  BootstrapStatusPayload,
  DeckMeta,
  DepName,
  SessionStatusPayload,
  TranscriptSnapshot,
  ViewerProbeResult,
} from '../main/ipc';

// ============================================================================
// Phase 2 (D-47): typed electronAPI bridge — replaces Phase 1's empty placeholder.
//
// Pattern A: request/response via ipcRenderer.invoke
// Pattern B: push events via ipcRenderer.on, with unsubscribe-returning helpers
//
// Channel names are duplicated from src/main/ipc.ts CHANNELS by design — this
// preload file is the single source of truth for the renderer-facing string
// literals. Renaming requires updating both files.
// ============================================================================

export interface AcpChunkPayload {
  slug: string;
  kind:
    | 'user_message_chunk'
    | 'agent_message_chunk'
    | 'agent_thought_chunk'
    | 'tool_call'
    | 'tool_call_update'
    | 'plan'
    | 'available_commands_update'
    | 'current_mode_update'
    | 'config_option_update'
    | 'session_info_update'
    | 'usage_update'
    | 'stream-end'
    | 'unknown'
    | string;
  data: unknown;
}

export interface AcpErrorPayload {
  slug?: string;
  code: 'auth-not-configured' | 'spawn-failed' | 'crash' | 'timeout' | 'crash-loop';
  stderrTail: string;
  exitCode: number | null;
}

export interface AcpCrashPayload {
  slug: string;
  attempt: 1 | 2;
  willRetry: boolean;
}

export interface ViewerReloadPayload {
  slug: string;
  path: string;
  ts: number;
}

export interface ServerReadyPayload {
  port: number;
}

export interface TweaksNoticePayload {
  slug: string;
  summary: string;
  edits: Record<string, unknown>;
}

export interface ExportDetectedPayload {
  slug: string;
  absPath: string;
}

// ---- Pattern B: subscribe helper that returns its own unsubscribe ----
function on<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, payload: T): void => listener(payload);
  ipcRenderer.on(channel, wrapped);
  return (): void => {
    ipcRenderer.off(channel, wrapped);
  };
}

const electronAPI = Object.freeze({
  // ---- Pattern A: request/response ----
  acpSend: (slug: string, msg: string) =>
    ipcRenderer.invoke('acp:send', slug, msg) as Promise<{ ok: boolean }>,
  chatStop: (slug: string) =>
    ipcRenderer.invoke('chat:stop', slug) as Promise<{ ok: boolean }>,
  sessionAcquire: (slug: string) =>
    ipcRenderer.invoke('session:acquire', slug) as Promise<{ ok: boolean }>,
  sessionRelease: (slug: string) =>
    ipcRenderer.invoke('session:release', slug) as Promise<{ ok: boolean }>,
  sessionKillDebug: (slug: string) =>
    process.env.NODE_ENV !== 'production'
      ? (ipcRenderer.invoke('session:kill-debug', slug) as Promise<{ ok: boolean }>)
      : Promise.resolve({ ok: false }),
  transcriptRead: (slug: string) =>
    ipcRenderer.invoke('transcript:read', slug) as Promise<TranscriptSnapshot | null>,
  transcriptWrite: (slug: string, snapshot: TranscriptSnapshot) =>
    ipcRenderer.invoke('transcript:write', slug, snapshot) as Promise<{ ok: boolean }>,
  openExisting: (slug: string) =>
    ipcRenderer.invoke('workspace:open-existing', slug) as Promise<{
      ok: boolean;
      transcript: TranscriptSnapshot | null;
      handoff?: string;
    }>,
  tweaksSetKeys: (slug: string, edits: Record<string, unknown>) =>
    ipcRenderer.invoke('tweaks:set-keys', slug, edits) as Promise<{ ok: boolean }>,
  fileReveal: (absPath: string) =>
    ipcRenderer.invoke('file:reveal', absPath) as Promise<{ ok: boolean }>,
  exportReveal: (absPath: string) =>
    ipcRenderer.invoke('export:reveal', absPath) as Promise<{ ok: boolean }>,
  keyboardFullscreen: (action: 'toggle' | 'exit') =>
    ipcRenderer.invoke('keyboard:fullscreen', action) as Promise<{
      ok: boolean;
      fullScreen?: boolean;
    }>,
  serverGetPort: () => ipcRenderer.invoke('server:get-port') as Promise<number>,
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
  galleryList: () => ipcRenderer.invoke('gallery:list') as Promise<DeckMeta[]>,
  appGetWorkspaceSplit: () =>
    ipcRenderer.invoke('app:get-workspace-split') as Promise<number>,
  appSetWorkspaceSplit: (ratio: number) =>
    ipcRenderer.invoke('app:set-workspace-split', ratio) as Promise<{ ok: boolean }>,

  // ---- Pattern B: push subscriptions (each returns its own unsubscribe) ----
  onAcpChunk: (cb: (p: AcpChunkPayload) => void): (() => void) => on('acp:chunk', cb),
  onAcpError: (cb: (p: AcpErrorPayload) => void): (() => void) => on('acp:error', cb),
  onAcpCrash: (cb: (p: AcpCrashPayload) => void): (() => void) => on('acp:crash', cb),
  onViewerReload: (cb: (p: ViewerReloadPayload) => void): (() => void) => on('viewer:reload', cb),
  onServerReady: (cb: (p: ServerReadyPayload) => void): (() => void) => on('server:ready', cb),
  onBootstrapStatus: (cb: (p: BootstrapStatusPayload) => void): (() => void) =>
    on<BootstrapStatusPayload>('bootstrap:status', cb),
  onBootstrapInstallLine: (cb: (p: BootstrapInstallLinePayload) => void): (() => void) =>
    on<BootstrapInstallLinePayload>('bootstrap:install-line', cb),
  onBootstrapInstallDone: (cb: (p: BootstrapInstallDonePayload) => void): (() => void) =>
    on<BootstrapInstallDonePayload>('bootstrap:install-done', cb),
  onBootstrapRegressionDetected: (
    cb: (p: { severity: 'warn' | 'err'; message: string }) => void,
  ): (() => void) => on('bootstrap:regression-detected', cb),
  onSessionStatus: (cb: (p: SessionStatusPayload) => void): (() => void) =>
    on<SessionStatusPayload>('session:status', cb),
  onTweaksNotice: (cb: (p: TweaksNoticePayload) => void): (() => void) =>
    on<TweaksNoticePayload>('tweaks:notice', cb),
  onExportDetected: (cb: (p: ExportDetectedPayload) => void): (() => void) =>
    on<ExportDetectedPayload>('export:detected', cb),
});

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export type ElectronAPI = typeof electronAPI;
