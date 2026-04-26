// src/main/single-instance.ts
//
// Single-instance lock + second-instance focus handler (D-49, Pitfall #9 / #10).
//
// Called synchronously at the very top of app.whenReady() in src/main/index.ts
// BEFORE any async work (including resolveAndPersistPaths) so two near-
// simultaneous launches cannot both pass the gate. If the lock is denied,
// we focus the existing window via the 'second-instance' event and quit
// the duplicate process; the duplicate's before-quit hook fires against
// an empty child-process registry (Plan 1 child-processes.ts is per-process).

import { app, BrowserWindow } from 'electron';

/**
 * Acquire the single-instance lock. Returns true if this process owns
 * the lock and should continue booting; returns false if a duplicate
 * launch was suppressed (caller MUST early-return without further init).
 *
 * On a successful 'second-instance' event from a future duplicate, the
 * existing window is restored (if minimized) and focused. The duplicate
 * is responsible for calling app.quit() on its own copy.
 */
export function acquireSingleInstanceLock(): boolean {
  const got = app.requestSingleInstanceLock();
  if (!got) {
    app.quit();
    return false;
  }
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  return true;
}
