// src/main/config.ts
//
// Versioned userData config helpers (D-19, D-21, BOOT-07).
//
// Persists resolved absolute tool paths to <userData>/config.json under
// schema version: 1. The schema is intentionally narrow in Phase 1 — Phase 3
// (BOOT-05) bumps `version` to add `playwrightChromium`, `libreoffice`, etc.
//
// Pure Node fs/path so the module is unit-testable without Electron.

import { promises as fs, readFileSync, writeFileSync } from 'node:fs';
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

export interface ResolvedPathsV2 extends ResolvedPaths {
  libreoffice: string | null;
  playwrightChromium: boolean | null;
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

export interface UiSlice {
  workspaceSplit: number;
}

export interface AppConfigV2 {
  version: 2;
  paths: ResolvedPathsV2;
  ui: UiSlice;
  resolvedAt: string;
}

const CONFIG_FILENAME = 'config.json';

function configPath(userDataDir: string): string {
  return path.join(userDataDir, CONFIG_FILENAME);
}

function isValidPaths(value: unknown): value is ResolvedPaths {
  if (!value || typeof value !== 'object') return false;
  const paths = value as unknown as Record<string, unknown>;
  const keys: ReadonlyArray<keyof ResolvedPaths> = ['uv', 'node', 'pnpm', 'python3', 'claude'];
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

function isValidPathsV2(value: unknown): value is ResolvedPathsV2 {
  if (!isValidPaths(value)) return false;
  const paths = value as unknown as Record<string, unknown>;
  const lo = paths.libreoffice;
  if (lo !== null && typeof lo !== 'string') return false;
  const pc = paths.playwrightChromium;
  if (pc !== null && typeof pc !== 'boolean') return false;
  return true;
}

function isValidUiSlice(value: unknown): value is UiSlice {
  if (!value || typeof value !== 'object') return false;
  const ui = value as Record<string, unknown>;
  const ws = ui.workspaceSplit;
  if (typeof ws !== 'number') return false;
  if (!Number.isFinite(ws)) return false;
  if (ws < 0.20 || ws > 0.70) return false;
  return true;
}

function isValidConfigV2(value: unknown): value is AppConfigV2 {
  if (!value || typeof value !== 'object') return false;
  const cfg = value as Record<string, unknown>;
  if (cfg.version !== 2) return false;
  if (!isValidPathsV2(cfg.paths)) return false;
  if (!isValidUiSlice(cfg.ui)) return false;
  if (typeof cfg.resolvedAt !== 'string') return false;
  return true;
}

export function migrateConfigToV2(input: AppConfigV1 | AppConfigV2): AppConfigV2 {
  if (input.version === 2) return input;
  return {
    version: 2,
    paths: {
      ...input.paths,
      libreoffice: null,
      playwrightChromium: null,
    },
    ui: { workspaceSplit: 0.38 },
    resolvedAt: input.resolvedAt,
  };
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
    if (isValidConfig(parsed)) return parsed;
    if (isValidConfigV2(parsed)) {
      return {
        version: 1,
        paths: {
          uv: parsed.paths.uv,
          node: parsed.paths.node,
          pnpm: parsed.paths.pnpm,
          python3: parsed.paths.python3,
          claude: parsed.paths.claude,
        },
        resolvedAt: parsed.resolvedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function loadConfigV2(userDataDir: string): AppConfigV2 | null {
  const filePath = configPath(userDataDir);
  try {
    const raw = readFileSync(filePath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (isValidConfigV2(parsed)) return parsed;
    if (isValidConfig(parsed)) {
      const migrated = migrateConfigToV2(parsed);
      try {
        writeFileSync(filePath, `${JSON.stringify(migrated, null, 2)}\n`, 'utf8');
      } catch {
        // Migration is opportunistic on read; later saves will retry.
      }
      return migrated;
    }
    return null;
  } catch {
    return null;
  }
}

async function writeConfigAtomic(userDataDir: string, json: string): Promise<void> {
  await fs.mkdir(userDataDir, { recursive: true });
  const finalPath = configPath(userDataDir);
  const tempPath = `${finalPath}.tmp`;
  await fs.writeFile(tempPath, json, 'utf8');
  await fs.rename(tempPath, finalPath);
}

/**
 * Save the config to `<userDataDir>/config.json` with two-space JSON
 * formatting. Creates the parent directory if missing (defensive on first
 * run before Electron has materialized userData).
 */
export async function saveConfig(userDataDir: string, config: AppConfigV1): Promise<void> {
  const json = `${JSON.stringify(config, null, 2)}\n`;
  await writeConfigAtomic(userDataDir, json);
}

export async function saveConfigV2(userDataDir: string, config: AppConfigV2): Promise<void> {
  const json = `${JSON.stringify(config, null, 2)}\n`;
  await writeConfigAtomic(userDataDir, json);
}
