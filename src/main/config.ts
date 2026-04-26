// src/main/config.ts
//
// Versioned userData config helpers (D-19, D-21, BOOT-07).
//
// Persists resolved absolute tool paths to <userData>/config.json under
// schema version: 1. The schema is intentionally narrow in Phase 1 — Phase 3
// (BOOT-05) bumps `version` to add `playwrightChromium`, `libreoffice`, etc.
//
// Pure Node fs/path so the module is unit-testable without Electron.

import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Absolute paths to required external tools, or `null` when not resolvable.
 * Note: D-23 swapped npm → pnpm; this file follows that.
 */
export interface ResolvedPaths {
  uv: string | null;
  node: string | null;
  pnpm: string | null;
  python3: string | null;
  claude: string | null;
}

/**
 * Persisted config schema, version 1.
 *
 * `resolvedAt` is an ISO-8601 timestamp captured at the time the paths were
 * last validated.
 */
export interface AppConfigV1 {
  version: 1;
  paths: ResolvedPaths;
  resolvedAt: string;
}

const CONFIG_FILENAME = 'config.json';

function configPath(userDataDir: string): string {
  return path.join(userDataDir, CONFIG_FILENAME);
}

function isValidPaths(value: unknown): value is ResolvedPaths {
  if (!value || typeof value !== 'object') return false;
  const paths = value as Record<string, unknown>;
  const keys: ReadonlyArray<keyof ResolvedPaths> = [
    'uv',
    'node',
    'pnpm',
    'python3',
    'claude',
  ];
  for (const key of keys) {
    const v = paths[key];
    if (v !== null && typeof v !== 'string') return false;
  }
  return true;
}

function isValidConfig(value: unknown): value is AppConfigV1 {
  if (!value || typeof value !== 'object') return false;
  const cfg = value as Record<string, unknown>;
  if (cfg.version !== 1) return false;
  if (!isValidPaths(cfg.paths)) return false;
  if (typeof cfg.resolvedAt !== 'string') return false;
  return true;
}

/**
 * Load the persisted config from `<userDataDir>/config.json`.
 *
 * Returns `null` on any failure: missing file, malformed JSON, schema
 * mismatch, or IO error. Callers should treat `null` as "no usable config —
 * resolve fresh and rewrite". Never throws a renderer-blocking exception.
 */
export function loadConfig(userDataDir: string): AppConfigV1 | null {
  try {
    const raw = readFileSync(configPath(userDataDir), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!isValidConfig(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Save the config to `<userDataDir>/config.json` with two-space JSON
 * formatting. Creates the parent directory if missing (defensive on first
 * run before Electron has materialized userData).
 */
export async function saveConfig(userDataDir: string, config: AppConfigV1): Promise<void> {
  await fs.mkdir(userDataDir, { recursive: true });
  const json = `${JSON.stringify(config, null, 2)}\n`;
  await fs.writeFile(configPath(userDataDir), json, 'utf8');
}
