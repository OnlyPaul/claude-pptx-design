// src/main/child-processes.ts
//
// Child-process registry and quit teardown hook (Pitfall 1, foundational).
//
// Phase 1 does not spawn any long-lived children — this module only lays
// down the scaffolding so Phase 2 can register ACP, the local HTTP server,
// and the Python verifier without retrofitting cleanup. Wiring into
// `app.on('before-quit')` lives in `src/main/index.ts`.

import type { ChildProcess } from 'node:child_process';

/** Time after SIGTERM before non-Windows children are SIGKILL'd. */
const SIGKILL_GRACE_MS = 4000;

/** Live registry of every spawned child the main process tracks. */
const registry: Set<ChildProcess> = new Set();

/**
 * Register a spawned child. Future spawn sites (ACP adapter, Python
 * verifier, localhost server) MUST call this so `app.on('before-quit')`
 * can guarantee cleanup. Auto-removes the child on exit so the registry
 * does not leak references.
 */
export function registerChildProcess(child: ChildProcess): void {
  registry.add(child);
  const cleanup = () => {
    registry.delete(child);
  };
  child.once('exit', cleanup);
  child.once('close', cleanup);
}

/**
 * Manually remove a child from the registry without killing it. Useful
 * for handing ownership to another module (rare).
 */
export function unregisterChildProcess(child: ChildProcess): void {
  registry.delete(child);
}

/**
 * Synchronously send termination signals to every registered child.
 *
 * Non-Windows: send SIGTERM, then schedule SIGKILL after a grace period
 * for any survivors. Windows lacks signal semantics, so a single
 * `child.kill()` (which maps to TerminateProcess) is the best we can do.
 *
 * Safe to call multiple times — already-exited children are cleaned out
 * of the registry by the `exit`/`close` listeners installed at register
 * time.
 */
export function terminateRegisteredChildren(): void {
  const isWin = process.platform === 'win32';
  const survivors: ChildProcess[] = [];

  for (const child of registry) {
    try {
      if (isWin) {
        child.kill();
      } else {
        const ok = child.kill('SIGTERM');
        if (ok) {
          survivors.push(child);
        }
      }
    } catch {
      /* ignore — child may already be gone */
    }
  }

  if (!isWin && survivors.length > 0) {
    setTimeout(() => {
      for (const child of survivors) {
        try {
          if (child.exitCode === null && child.signalCode === null) {
            child.kill('SIGKILL');
          }
        } catch {
          /* ignore */
        }
      }
    }, SIGKILL_GRACE_MS);
  }
}
