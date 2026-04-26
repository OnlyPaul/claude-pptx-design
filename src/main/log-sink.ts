// src/main/log-sink.ts
//
// Centralized append-only log sink (D-48, Pitfall #14 - foundational).
//
// Writes timestamped, level-prefixed, tag-scoped lines to a single file under
// app.getPath('logs')/main.log with a 5MB rotation cap (single rolled file
// `main.log.1`). The sink MUST never throw - it is the bottom of the
// dependency stack and runs from spawn watchdogs, IPC handlers, and crash
// paths where an exception would corrupt observability.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

/** 5 MB rotation cap per D-48. */
const ROTATION_BYTES = 5 * 1024 * 1024;

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

let logDir: string | null = null;
let logFile: string | null = null;
let initialized = false;

/**
 * Resolve the log directory once. Idempotent: subsequent calls are no-ops.
 * Called from src/main/index.ts at the very top of app.whenReady() (Plan 07).
 * Safe to call before resolveAndPersistPaths because it depends only on
 * app.getPath('logs') which is available after app.whenReady() resolves.
 */
export function initLogSink(): void {
  if (initialized) return;
  try {
    logDir = app.getPath('logs');
    logFile = path.join(logDir, 'main.log');
    initialized = true;
  } catch {
    /* ignore - Electron not ready yet; logLine becomes a no-op until init succeeds */
  }
}

async function ensureDir(): Promise<void> {
  if (!logDir) return;
  await fs.mkdir(logDir, { recursive: true });
}

async function rotateIfNeeded(): Promise<void> {
  if (!logFile) return;
  try {
    const stats = await fs.stat(logFile);
    if (stats.size < ROTATION_BYTES) return;
    const rolled = `${logFile}.1`;
    // Best-effort: unlink any existing rolled file, then rename current to rolled.
    try {
      await fs.unlink(rolled);
    } catch {
      /* ignore - first rotation has no existing rolled file */
    }
    await fs.rename(logFile, rolled);
  } catch {
    /* ignore - file may not exist yet, or disk error is not worth crashing for */
  }
}

/**
 * Append one line to main.log. Format: ISO-timestamp LEVEL [tag] message\n.
 * Never throws - every fs operation is try/catch'd. If the sink is not yet
 * initialized (initLogSink not called), the call is a no-op.
 */
export async function logLine(level: LogLevel, tag: string, msg: string): Promise<void> {
  if (!initialized || !logFile) return;
  try {
    await ensureDir();
    await rotateIfNeeded();
    const line = `${new Date().toISOString()} ${level} ${tag} ${msg}\n`;
    await fs.appendFile(logFile, line, 'utf8');
  } catch {
    /* ignore - logging must never crash the host */
  }
}

/** Test-only synchronous accessor for paths the sink resolved. */
export function getLogFilePathForDebug(): string | null {
  return logFile;
}
