/// <reference path="../forge-env.d.ts" />

import path from 'node:path';
import { promises as fsp, type Dirent } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, shell, type WebContents } from 'electron';
import {
  acquireAcpSession,
  acquireFreshSessionForOpen,
  cancelTurn,
  killSessionForDebug,
  releaseAcpSession,
  sendPrompt,
  shutdownAllAcpSessions,
} from './acp-manager.js';
import { terminateRegisteredChildren } from './child-processes.js';
import {
  configureFileWatcher,
  startWatcher,
  stopAllWatchers,
} from './file-watcher.js';
import { cancelInstall, installDep, isInstalling } from './bootstrap/install.js';
import { getHelpText } from './bootstrap/help-loader.js';
import { computeBootstrapStatus } from './bootstrap/probe-status.js';
import { type AppConfigV2, loadConfigV2, saveConfigV2 } from './config.js';
import { buildHandoffMessage } from './handoff.js';
import { createHttpServer } from './http-server.js';
import {
  CHANNELS,
  pushToRenderer,
  registerIpc,
  type BootstrapStatusPayload,
  type DeckMeta,
  type DepName,
} from './ipc.js';
import { initLogSink, logLine } from './log-sink.js';
import { resolveAndPersistPaths } from './paths.js';
import { getSession, initSessionStore } from './session-store.js';
import { acquireSingleInstanceLock } from './single-instance.js';
import {
  flushAllSync,
  readTranscript,
  scheduleWrite,
  type TranscriptSnapshot,
} from './transcript-store.js';
import { configureTweaksBridge, setKeys as tweaksSetKeys } from './tweaks-bridge.js';
import { probeViewer } from './viewer-probe.js';

// CommonJS-friendly __dirname when bundled by Vite into CJS, with an ESM-safe
// fallback so the file typechecks under the Node + Electron tsconfig.
const moduleDirname =
  typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));

// Phase 1 (D-07): empty branded window sized 1280x800 (preserved).
const WINDOW_WIDTH = 1280;
const WINDOW_HEIGHT = 800;

// Track the main window's WebContents so IPC fanout has somewhere to push.
let mainWindow: BrowserWindow | null = null;
let lastBootstrapStatus: BootstrapStatusPayload | null = null;

function getMainWebContents(): WebContents | null {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  return mainWindow.webContents;
}

function snapshotBootstrapStatus(): BootstrapStatusPayload {
  const userDataDir = app.getPath('userData');
  const config = loadConfigV2(userDataDir);
  const status = computeBootstrapStatus(config, lastBootstrapStatus);
  lastBootstrapStatus = status;
  return status;
}

function emitBootstrapRegression(status: BootstrapStatusPayload): void {
  if (status.regressedOptional.length === 0) return;
  const label =
    status.regressedOptional.length === 1
      ? `${status.regressedOptional[0]} needs attention`
      : `${status.regressedOptional.length} optional tools need attention`;
  pushToRenderer(
    CHANNELS.bootstrapRegressionDetected,
    {
      severity: 'warn',
      message: `Verifier notice: ${label}. Re-run check after updating your local tooling.`,
    },
    getMainWebContents,
  );
}

interface ProbeReport {
  slideCount?: number;
  probe?: {
    slide_count?: number;
    speaker_notes_count?: number;
  };
}

async function listDecks(repoRoot: string): Promise<DeckMeta[]> {
  const outputRoot = path.join(repoRoot, 'output');
  let entries: Dirent<string>[];
  try {
    entries = await fsp.readdir(outputRoot, { withFileTypes: true });
  } catch (err) {
    void logLine('INFO', '[gallery]', `output/ not readable: ${String(err)}`);
    return [];
  }

  const decks: DeckMeta[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const slug = entry.name;
    if (slug.startsWith('.') || slug.includes('/') || slug.includes('\\')) continue;

    const presentationPath = path.join(outputRoot, slug, 'presentation.html');
    try {
      const stat = await fsp.stat(presentationPath);
      if (!stat.isFile()) continue;

      const screenshotsRoot = path.join(outputRoot, slug, 'screenshots');
      /** How many consecutive `slide-NN.png` files exist from 01 (capped at 3 for gallery stack). */
      let previewLayers = 0;
      for (let i = 1; i <= 3; i++) {
        try {
          const thumbStat = await fsp.stat(
            path.join(screenshotsRoot, `slide-${String(i).padStart(2, '0')}.png`),
          );
          if (thumbStat.isFile()) previewLayers = i;
          else break;
        } catch {
          break;
        }
      }
      const hasThumb = previewLayers > 0;

      let slideCount: number | null = null;
      let hasNotes = false;
      try {
        const reportRaw = await fsp.readFile(path.join(screenshotsRoot, '_report.json'), 'utf8');
        const report = JSON.parse(reportRaw) as ProbeReport;
        slideCount =
          typeof report.slideCount === 'number'
            ? report.slideCount
            : typeof report.probe?.slide_count === 'number'
              ? report.probe.slide_count
              : null;
        hasNotes =
          typeof report.probe?.speaker_notes_count === 'number' &&
          report.probe.speaker_notes_count > 0;
      } catch {
        try {
          const files = await fsp.readdir(screenshotsRoot);
          const counted = files.filter((file) => /^slide-\d+\.png$/i.test(file)).length;
          slideCount = counted > 0 ? counted : null;
        } catch {
          slideCount = null;
        }
      }

      if (!hasNotes) {
        try {
          await fsp.access(path.join(outputRoot, slug, '.has-notes'));
          hasNotes = true;
        } catch {
          hasNotes = false;
        }
      }

      let designSystem: string | null = null;
      try {
        const html = await fsp.readFile(presentationPath, 'utf8');
        const match = /design-systems\/([^"'\s/]+)/i.exec(html);
        if (match) {
          designSystem = match[1]?.replace(/\.(md|css|json)$/i, '') ?? null;
        }
      } catch {
        designSystem = null;
      }

      decks.push({
        slug,
        mtime: stat.mtimeMs,
        hasThumb,
        previewLayers,
        slideCount,
        hasNotes,
        designSystem,
      });
    } catch {
      // Skip directories that are not complete decks.
    }
  }

  decks.sort((a, b) => b.mtime - a.mtime);
  return decks;
}

async function waitForSessionIdle(slug: string, timeoutMs: number): Promise<boolean> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const state = getSession(slug)?.activity.state;
    if (state === 'IDLE') return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}

function createMainWindow(): BrowserWindow {
  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';
  const win = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    backgroundColor: '#0a0d18',
    show: false,
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 14, y: 14 },
        }
      : {}),
    ...(isWin
      ? {
          titleBarStyle: 'hidden' as const,
          titleBarOverlay: {
            color: '#0a0d18',
            symbolColor: '#f5f6f9',
            height: 44,
          },
        }
      : {}),
    webPreferences: {
      preload: path.join(moduleDirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  // Forge plugin-vite injects MAIN_WINDOW_VITE_DEV_SERVER_URL in dev and
  // MAIN_WINDOW_VITE_NAME in production for the renderer named `main_window`.
  if (typeof MAIN_WINDOW_VITE_DEV_SERVER_URL !== 'undefined' && MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    void win.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    const rendererName =
      typeof MAIN_WINDOW_VITE_NAME !== 'undefined' && MAIN_WINDOW_VITE_NAME
        ? MAIN_WINDOW_VITE_NAME
        : 'main_window';
    void win.loadFile(path.join(moduleDirname, '..', 'renderer', rendererName, 'index.html'));
  }

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  return win;
}

// D-49 — single-instance lock at the very top, BEFORE any async work.
// If the lock is denied, this process is a duplicate; acquireSingleInstanceLock
// has already called app.quit() — we MUST early-return without scheduling
// further work.
const ownsLock = acquireSingleInstanceLock();
if (!ownsLock) {
  // Nothing else to do; the duplicate's app.quit() has been invoked.
  // Skip the rest of module initialization for this process.
} else {
  // Fix W9: hoist closeServer registration to module top so a boot error
  // before listen() resolves leaves an HTTP cleanup hook still scheduled.
  // The handler defaults to a no-op; once listen() resolves we replace it
  // with `() => closeServer()`.
  let closeServerHandler: () => Promise<void> = async () => {
    /* no-op until http-server.listen() resolves */
  };
  app.on('before-quit', () => {
    void closeServerHandler();
  });

  app.whenReady().then(async () => {
    // D-48 — install log sink before any other module logs. logLine is a
    // no-op until this resolves, so order matters.
    initLogSink();
    void logLine('INFO', '[main]', 'app ready — beginning Phase 2 boot sequence');

    // BOOT-07 (Phase 1) — resolve and persist absolute tool paths. Wrapped in
    // try/catch so an unexpected resolver failure cannot block the shell window.
    try {
      await resolveAndPersistPaths(app.getPath('userData'));
    } catch (err) {
      console.warn('[bootstrap] resolveAndPersistPaths failed:', err);
      void logLine('WARN', '[main]', `resolveAndPersistPaths failed: ${String(err)}`);
    }

    // D-37 — start localhost HTTP server + WS on shared port.
    const repoRoot = path.resolve(process.cwd());
    const httpServer = createHttpServer({ repoRoot });
    let port = 0;
    let broadcast: (msg: unknown) => void = () => {
      /* no-op until listen resolves */
    };
    let closeServer: () => Promise<void> = async () => {
      /* no-op */
    };
    try {
      const handle = await httpServer.listen();
      port = handle.port;
      broadcast = handle.broadcast;
      closeServer = handle.close;
      void logLine('INFO', '[main]', `http server bound port=${port}`);
    } catch (err) {
      void logLine('ERROR', '[main]', `http server failed to listen: ${String(err)}`);
    }

    // D-34 — session store boot hook (no-op for now).
    initSessionStore();

    // D-41/D-43 — configure file watcher with broadcast hook + push relay.
    configureFileWatcher({ repoRoot, broadcast, getMainWebContents });

    // 04-04 D-117 — tweaks bridge: 250ms debounce + atomic EDITMODE merge-write
    // + ACP notice + renderer system-row push.
    configureTweaksBridge({ outputRoot: path.join(repoRoot, 'output'), getMainWebContents });

    // D-26 — register IPC channels with deps.
    // Fix B1: acquireAcpSession is invoked with getMainWebContents so the
    //         resulting AcpSessionRuntime can store it for module-scope helpers.
    // Fix W5: the result shape is `{ ok, reason? }`; surface `reason` to the
    //         renderer so it can render "previous session shutting down — try again"
    //         when the warm-reuse state gate rejects (state ∈ SHUTTING_DOWN/KILLED).
    // Fix W6: sessionRelease NO LONGER stops the watcher — the watcher must keep
    //         broadcasting reload events during the warm-idle window. Watcher
    //         teardown lives at the TTL clean-shutdown branch in acp-manager.ts
    //         (Plan 04 onTtlExpired). Same for sessionKillDebug — the child's
    //         exit handler in acp-manager tears down the watcher on the
    //         subsequent TTL/exit path.
    registerIpc({
      port,
      getMainWebContents,
      acpSend: (slug, msg) => sendPrompt(slug, msg),
      cancelTurn: (slug) => cancelTurn(slug),
      sessionAcquire: async (slug) => {
        const result = await acquireAcpSession(slug, getMainWebContents);
        if (result.ok) startWatcher(slug);
        // Fix W5: forward the optional reason so the renderer can distinguish
        // 'busy', 'shutting-down', 'invalid-slug', 'spawn-failed'.
        return result.ok ? { ok: true } : { ok: false, reason: result.reason };
      },
      sessionRelease: async (slug) => {
        // Fix W6: do NOT stop the watcher here. wantsShutdown=true is set by
        // Plan 04 releaseAcpSession; the TTL teardown path (Plan 04
        // onTtlExpired) stops the watcher once isIdle() returns true.
        const result = releaseAcpSession(slug);
        return { ok: result.ok };
      },
      sessionKillDebug: async (slug) => {
        // Fix W6: do NOT stop the watcher here. The child.kill('SIGKILL')
        // schedules a child 'exit' which Plan 04's handleExit treats as a
        // crash; that path tears down the session entry and watcher cleanup
        // follows the same TTL/exit path.
        const result = killSessionForDebug(slug);
        return { ok: result.ok };
      },
      readTranscript,
      writeTranscript: async (slug: string, snapshot: TranscriptSnapshot) => {
        scheduleWrite(slug, snapshot);
        return { ok: true };
      },
      openExisting: async (slug: string) => {
        const transcript = await readTranscript(slug);
        const result = await acquireFreshSessionForOpen(slug, getMainWebContents);
        if (!result.ok) return { ok: false, transcript };
        startWatcher(slug);

        const ready = await waitForSessionIdle(slug, 10_000);
        if (!ready) {
          void logLine('WARN', `[open-existing:${slug}]`, 'session did not become IDLE before handoff');
          return { ok: false, transcript };
        }

        const handoff = await buildHandoffMessage(slug, path.join(repoRoot, 'output'));
        const sent = await sendPrompt(slug, handoff);
        return { ok: sent.ok, transcript, handoff };
      },
      tweaksSetKeys: async (slug: string, edits: Record<string, unknown>) => {
        tweaksSetKeys(slug, edits);
        return { ok: true };
      },
      fileReveal: async (absPath: string) => {
        const outputRoot = path.join(repoRoot, 'output') + path.sep;
        if (
          typeof absPath !== 'string' ||
          absPath.length === 0 ||
          !path.isAbsolute(absPath) ||
          !absPath.startsWith(outputRoot)
        ) {
          return { ok: false };
        }
        try {
          shell.showItemInFolder(absPath);
          void logLine('INFO', '[file]', `reveal absPath=${absPath}`);
          return { ok: true };
        } catch (err) {
          void logLine('WARN', '[file]', `reveal failed: ${String(err)}`);
          return { ok: false };
        }
      },
      // 04-05 (D-120) — Reveal a .pptx file in the OS file manager.
      // Electron `shell.showItemInFolder` is cross-platform (macOS Finder
      // selection, Windows Explorer /select, Linux best-effort xdg).
      exportReveal: async (absPath: string) => {
        if (typeof absPath !== 'string' || absPath.length === 0) return { ok: false };
        try {
          shell.showItemInFolder(absPath);
          void logLine('INFO', '[export]', `reveal absPath=${absPath}`);
          return { ok: true };
        } catch (err) {
          void logLine('WARN', '[export]', `reveal failed: ${String(err)}`);
          return { ok: false };
        }
      },
      keyboardFullscreen: async (action: 'toggle' | 'exit') => {
        const win = BrowserWindow.getFocusedWindow();
        if (!win) return { ok: false };
        if (action === 'exit') {
          if (win.isFullScreen()) win.setFullScreen(false);
          return { ok: true, fullScreen: win.isFullScreen() };
        }
        if (action === 'toggle') {
          win.setFullScreen(!win.isFullScreen());
          return { ok: true, fullScreen: win.isFullScreen() };
        }
        return { ok: false };
      },
      bootstrapProbe: async () => snapshotBootstrapStatus(),
      bootstrapInstall: async (dep: DepName) => {
        if (isInstalling(dep)) return { ok: false };
        const result = await installDep(dep, { getMainWebContents });
        await resolveAndPersistPaths(app.getPath('userData'));
        const status = snapshotBootstrapStatus();
        pushToRenderer(CHANNELS.bootstrapStatus, status, getMainWebContents);
        emitBootstrapRegression(status);
        return { ok: result.ok };
      },
      bootstrapCancelInstall: async (dep: DepName) => cancelInstall(dep),
      bootstrapGetHelp: async (dep: DepName) => getHelpText(dep),
      galleryList: async () => listDecks(repoRoot),
      viewerProbe: async (slug: string) => probeViewer(port, slug),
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
        const nextConfig: AppConfigV2 = {
          ...config,
          ui: {
            ...config.ui,
            workspaceSplit: ratio,
          },
        };
        await saveConfigV2(userDataDir, nextConfig);
        return { ok: true };
      },
    });

    mainWindow = createMainWindow();

    // Push server:ready once the renderer is loaded; the renderer cannot
    // fetch the port until it has subscribed via preload, so this push is
    // gated on did-finish-load.
    mainWindow.webContents.on('did-finish-load', () => {
      pushToRenderer(CHANNELS.serverReady, { port }, getMainWebContents);
      const status = snapshotBootstrapStatus();
      pushToRenderer(CHANNELS.bootstrapStatus, status, getMainWebContents);
      emitBootstrapRegression(status);
      void logLine(
        'INFO',
        '[main]',
        `bootstrap:status emitted ok=${status.ok} missingRequired=${status.missingRequired.join(',')}`,
      );
      void logLine('INFO', '[main]', `pushed server:ready port=${port}`);
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });

    // Fix W9: closeServer registration is hoisted to module top below; here
    // we just wire the actual close fn into the hoisted handler closure now
    // that listen() has resolved.
    closeServerHandler = () =>
      closeServer().catch(() => {
        /* ignore */
      });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  // Pitfall 1 + Pitfall 3 (RESEARCH §"Stdin close ≠ kill"):
  // Graceful path FIRST — close ACP child stdin and stop watchers; then
  // Phase 1's terminateRegisteredChildren() provides the SIGTERM/SIGKILL
  // fallback. This ordering is mandatory: SIGTERM-first on Windows maps
  // to TerminateProcess and skips agent.dispose() cleanup.
  app.on('before-quit', () => {
    try {
      flushAllSync();
    } catch {
      /* ignore */
    }
    try {
      shutdownAllAcpSessions();
    } catch {
      /* ignore — sink may not be available */
    }
    try {
      stopAllWatchers();
    } catch {
      /* ignore */
    }
    terminateRegisteredChildren();
  });
}
