/// <reference path="../forge-env.d.ts" />

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow } from 'electron';
import { terminateRegisteredChildren } from './child-processes.js';
import { resolveAndPersistPaths } from './paths.js';

// CommonJS-friendly __dirname when bundled by Vite into CJS, with an ESM-safe
// fallback so the file typechecks under the Node + Electron tsconfig.
const moduleDirname =
  typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));

// Phase 1 (D-07): empty branded window sized 1280x800.
const WINDOW_WIDTH = 1280;
const WINDOW_HEIGHT = 800;

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    backgroundColor: '#0b0d18',
    show: false,
    webPreferences: {
      preload: path.join(moduleDirname, 'preload.cjs'),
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

  return win;
}

app.whenReady().then(async () => {
  // BOOT-07: resolve and persist absolute tool paths before opening the
  // renderer (D-20, D-22). Wrapped in try/catch so an unexpected resolver
  // failure cannot block the empty-shell window — Phase 3 owns the
  // user-facing blocking UI.
  try {
    await resolveAndPersistPaths(app.getPath('userData'));
  } catch (err) {
    console.warn('[bootstrap] resolveAndPersistPaths failed:', err);
  }

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Pitfall 1: synchronously terminate every registered child process before
// Electron exits. Phase 1 has no spawn sites yet — this hook just guarantees
// later phases never leak ACP / Python / localhost-server children on quit.
app.on('before-quit', () => {
  terminateRegisteredChildren();
});
