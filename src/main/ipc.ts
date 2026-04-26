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

import { ipcMain, type WebContents } from 'electron';

/** All channel names. NEVER reference these as string literals from main. */
export const CHANNELS = {
  // Request/response - ipcRenderer.invoke
  acpSend: 'acp:send',
  sessionAcquire: 'session:acquire',
  sessionRelease: 'session:release',
  sessionKillDebug: 'session:kill-debug',
  serverGetPort: 'server:get-port',
  // Push - webContents.send
  acpChunk: 'acp:chunk',
  acpError: 'acp:error',
  acpCrash: 'acp:crash',
  viewerReload: 'viewer:reload',
  serverReady: 'server:ready',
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
  sessionAcquire?: (slug: string) => Promise<{ ok: boolean }>;
  sessionRelease?: (slug: string) => Promise<{ ok: boolean }>;
  sessionKillDebug?: (slug: string) => Promise<{ ok: boolean }>;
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
