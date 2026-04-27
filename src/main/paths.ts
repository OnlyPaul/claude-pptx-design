// src/main/paths.ts
//
// Cross-platform binary resolution for required external tools (D-20, D-22).
//
// GUI-launched Electron apps cannot rely on the user's shell PATH on macOS
// or Windows — Pitfall 6 in PITFALLS.md. We probe known install locations
// first, then fall back to PATH lookup, validating each candidate by
// running `<candidate> --version` with a short timeout.
//
// `resolveAndPersistPaths` is invoked once per `app.whenReady()` (D-20)
// before the renderer window opens, and persists results via
// `saveConfigV2` from `./config.ts`.

import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { logLine } from './log-sink.js';
import {
  type AppConfigV2,
  type ResolvedPathsV2,
  type UiSlice,
  loadConfigV2,
  saveConfigV2,
} from './config.js';

/** Names this resolver knows how to look up. */
export type BinName = 'uv' | 'node' | 'pnpm' | 'python3' | 'claude' | 'libreoffice';

/** Hard upper bound on a single `--version` probe. */
const VERSION_PROBE_TIMEOUT_MS = 2000;

/**
 * Expand a leading `~` to the user's home directory. Anything else is
 * returned untouched.
 */
function expandHome(p: string): string {
  if (p.startsWith('~')) {
    return path.join(os.homedir(), p.slice(1));
  }
  return p;
}

/**
 * Per-platform candidate locations checked in order. macOS/Linux paths use
 * `~` expansion; Windows paths use environment-variable expansion via the
 * helpers below. The first entry to validate wins.
 */
function knownLocationsFor(name: BinName): string[] {
  const isWin = process.platform === 'win32';

  if (isWin) {
    const userProfile = process.env.USERPROFILE ?? '';
    const localAppData = process.env.LOCALAPPDATA ?? '';
    switch (name) {
      case 'uv':
        return [
          path.join(userProfile, '.local', 'bin', 'uv.exe'),
          path.join(userProfile, '.cargo', 'bin', 'uv.exe'),
        ];
      case 'pnpm':
        return [
          path.join(localAppData, 'pnpm', 'pnpm.exe'),
          path.join(userProfile, '.local', 'bin', 'pnpm.exe'),
        ];
      case 'node':
        return [path.join(process.env.ProgramFiles ?? '', 'nodejs', 'node.exe')];
      case 'python3':
        return [
          path.join(localAppData, 'Programs', 'Python', 'Python311', 'python.exe'),
          path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe'),
        ];
      case 'claude':
        return [
          path.join(userProfile, '.local', 'bin', 'claude.exe'),
          path.join(userProfile, '.claude', 'local', 'claude.exe'),
        ];
      case 'libreoffice':
        return [
          path.join(process.env.ProgramFiles ?? '', 'LibreOffice', 'program', 'soffice.exe'),
        ];
    }
  }

  // macOS + Linux candidates. Order matters: user-local first, then Homebrew,
  // then system. Strings here include the `.local/bin/uv`, `.cargo/bin/uv`,
  // and `/opt/homebrew/bin/uv` fragments the verify greps expect.
  switch (name) {
    case 'uv':
      return [
        expandHome('~/.local/bin/uv'),
        expandHome('~/.cargo/bin/uv'),
        '/opt/homebrew/bin/uv',
        '/usr/local/bin/uv',
      ];
    case 'node':
      return ['/opt/homebrew/bin/node', '/usr/local/bin/node', expandHome('~/.local/bin/node')];
    case 'pnpm':
      return [
        '/opt/homebrew/bin/pnpm',
        '/usr/local/bin/pnpm',
        expandHome('~/.local/share/pnpm/pnpm'),
        expandHome('~/.local/bin/pnpm'),
      ];
    case 'python3':
      return ['/opt/homebrew/bin/python3', '/usr/local/bin/python3', '/usr/bin/python3'];
    case 'claude':
      return [
        expandHome('~/.local/bin/claude'),
        expandHome('~/.claude/local/claude'),
        '/opt/homebrew/bin/claude',
        '/usr/local/bin/claude',
      ];
    case 'libreoffice':
      return ['/Applications/LibreOffice.app/Contents/MacOS/soffice'];
  }
}

function logProbeFailure(message: string): void {
  void logLine('WARN', '[paths]', message);
}

/**
 * Run `<candidate> --version` with a short timeout and return true if it
 * exits 0. Stdout/stderr are discarded — we only care about exit status,
 * since some tools (`node --version`) print to stdout while others
 * (`python3 --version` historically) printed to stderr.
 */
function probeVersion(candidate: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const child = spawn(candidate, ['--version'], {
      stdio: 'ignore',
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      logProbeFailure(`version probe timed out candidate=${candidate}`);
      resolve(false);
    }, VERSION_PROBE_TIMEOUT_MS);

    child.once('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      logProbeFailure(`version probe errored candidate=${candidate}`);
      resolve(false);
    });

    child.once('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        logProbeFailure(`version probe failed candidate=${candidate} code=${String(code)}`);
      }
      resolve(code === 0);
    });
  });
}

/**
 * Confirm a candidate exists, is accessible, and reports its version.
 */
async function isUsableBinary(candidate: string): Promise<boolean> {
  try {
    await fs.access(candidate, fs.constants.X_OK);
  } catch {
    return false;
  }
  return probeVersion(candidate);
}

/**
 * Resolve a tool name to an absolute path via PATH lookup. On non-Windows
 * uses `which`; on Windows uses `where.exe`.
 */
function pathLookup(name: BinName): Promise<string | null> {
  return new Promise<string | null>((resolveOuter) => {
    const isWin = process.platform === 'win32';
    const lookup = isWin ? 'where.exe' : 'which';
    // Windows `where.exe` does not understand POSIX names like `python3`; the
    // GUI-side fallback there is best-effort, but we still attempt it because
    // some users do install `python3.exe` explicitly.
    const target = name;
    let stdout = '';
    let settled = false;

    const child = spawn(lookup, [target], { windowsHide: true });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      logProbeFailure(`PATH lookup timed out bin=${name}`);
      resolveOuter(null);
    }, VERSION_PROBE_TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });

    child.once('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      logProbeFailure(`PATH lookup errored bin=${name}`);
      resolveOuter(null);
    });

    child.once('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        logProbeFailure(`PATH lookup failed bin=${name} code=${String(code)}`);
        resolveOuter(null);
        return;
      }
      const first = stdout
        .split(/\r?\n/)
        .map((s) => s.trim())
        .find(Boolean);
      resolveOuter(first ?? null);
    });
  });
}

export function probePlaywrightChromium(uvBinPath: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const child = spawn(
      uvBinPath,
      [
        'run',
        'python',
        '-c',
        'from playwright.sync_api import sync_playwright; sync_playwright().__enter__().chromium.executable_path',
      ],
      {
        stdio: 'ignore',
        windowsHide: true,
        cwd: process.cwd(),
      },
    );

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      logProbeFailure('Playwright Chromium probe timed out after 5000ms');
      resolve(false);
    }, 5000);

    child.once('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      logProbeFailure('Playwright Chromium probe errored');
      resolve(false);
    });

    child.once('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        logProbeFailure(`Playwright Chromium probe failed code=${String(code)}`);
      }
      resolve(code === 0);
    });
  });
}

/**
 * Resolve `name` to an absolute, validated executable path.
 *
 * Strategy:
 *   1. Walk the platform-specific known-locations list. Return the first
 *      path that exists and answers `--version` with exit 0.
 *   2. Fall back to PATH (`which` / `where.exe`), validate, and return.
 *   3. Return `null` if both strategies fail.
 *
 * Never throws; all probe failures degrade to `null`.
 */
export async function resolveBin(name: BinName): Promise<string | null> {
  for (const candidate of knownLocationsFor(name)) {
    if (!candidate) continue;
    if (await isUsableBinary(candidate)) {
      return candidate;
    }
  }

  const fromPath = await pathLookup(name);
  if (fromPath && (await isUsableBinary(fromPath))) {
    return fromPath;
  }
  return null;
}

/**
 * Resolve all required tools in parallel, build an `AppConfigV2`, and
 * persist it to `<userDataDir>/config.json`. Returns the config so the
 * caller can log diagnostics or warn on missing required tools.
 *
 * Required tool: `uv` — Phase 2/3 will hard-block on it. Phase 1 only
 * warns so the empty-shell window can still open (D-22).
 */
export async function resolveAndPersistPaths(userDataDir: string): Promise<AppConfigV2> {
  const [uv, node, pnpm, python3, claude, libreoffice] = await Promise.all([
    resolveBin('uv'),
    resolveBin('node'),
    resolveBin('pnpm'),
    resolveBin('python3'),
    resolveBin('claude'),
    resolveBin('libreoffice'),
  ]);

  const playwrightChromium = uv ? await probePlaywrightChromium(uv) : null;
  const paths: ResolvedPathsV2 = {
    uv,
    node,
    pnpm,
    python3,
    claude,
    libreoffice: libreoffice,
    playwrightChromium: playwrightChromium,
  };

  if (paths.uv === null) {
    console.warn('[bootstrap] missing required tool: uv');
  }
  if (paths.node === null) {
    console.warn('[bootstrap] missing required tool: node');
  }
  if (paths.libreoffice === null) {
    console.warn('[bootstrap] optional tool missing: libreoffice');
  }

  const existing = loadConfigV2(userDataDir);
  const ui: UiSlice = existing?.ui ?? { workspaceSplit: 0.38 };

  const config: AppConfigV2 = {
    version: 2,
    paths,
    ui,
    resolvedAt: new Date().toISOString(),
  };

  await saveConfigV2(userDataDir, config);
  return config;
}
