import { type ChildProcess, spawn } from 'node:child_process';
import readline from 'node:readline';
import { app, type WebContents } from 'electron';
import { registerChildProcess } from '../child-processes.js';
import { loadConfigV2 } from '../config.js';
import {
  CHANNELS,
  pushToRenderer,
  type BootstrapInstallDonePayload,
  type BootstrapInstallLinePayload,
  type DepName,
} from '../ipc.js';
import { logLine } from '../log-sink.js';
import { detectPackageManager } from './detect-pm.js';
import { INSTALL_HINTS, OPTIONAL_DEPS, REQUIRED_INSTALL_ORDER } from './install-hints.js';

const KILL_GRACE_MS = 4000;
const KNOWN_DEPS = new Set<DepName>([...REQUIRED_INSTALL_ORDER, ...OPTIONAL_DEPS]);
const IN_FLIGHT = new Map<DepName, ChildProcess>();

function assertDep(dep: DepName): void {
  if (!(dep in INSTALL_HINTS) || !KNOWN_DEPS.has(dep)) {
    throw new Error(`unknown dep: ${dep}`);
  }
}

function pushInstallLine(
  dep: DepName,
  line: string,
  stream: 'stdout' | 'stderr',
  getMainWebContents: () => WebContents | null,
): void {
  const payload: BootstrapInstallLinePayload = { dep, line, stream };
  pushToRenderer(CHANNELS.bootstrapInstallLine, payload, getMainWebContents);
  void logLine('INFO', `[bootstrap:install:${dep}]`, line);
}

function pushInstallDone(
  dep: DepName,
  ok: boolean,
  exitCode: number,
  getMainWebContents: () => WebContents | null,
): void {
  const payload: BootstrapInstallDonePayload = { dep, ok, exitCode };
  pushToRenderer(CHANNELS.bootstrapInstallDone, payload, getMainWebContents);
  void logLine(
    ok ? 'INFO' : 'WARN',
    `[bootstrap:install:${dep}]`,
    `done ok=${String(ok)} exitCode=${String(exitCode)}`,
  );
}

function resolveInstallCommand(
  dep: DepName,
  pm: Awaited<ReturnType<typeof detectPackageManager>>,
): { command: string; args: readonly string[] } | null {
  if (dep === 'playwrightChromium') {
    const config = loadConfigV2(app.getPath('userData'));
    const uvPath = config?.paths.uv ?? null;
    if (!uvPath) return null;
    return {
      command: uvPath,
      args: ['run', 'playwright', 'install', 'chromium'],
    };
  }

  const hint = INSTALL_HINTS[dep][pm ?? 'manual'];
  return hint?.argv ?? null;
}

function attachStdoutReader(
  dep: DepName,
  stream: NodeJS.ReadableStream | null,
  getMainWebContents: () => WebContents | null,
): void {
  if (!stream) return;
  stream.setEncoding?.('utf8');
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    pushToRenderer(CHANNELS.bootstrapInstallLine, { dep, line, stream: 'stdout' }, getMainWebContents);
    void logLine('INFO', `[bootstrap:install:${dep}]`, line);
  });
}

function attachStderrReader(
  dep: DepName,
  stream: NodeJS.ReadableStream | null,
  getMainWebContents: () => WebContents | null,
): void {
  if (!stream) return;
  stream.setEncoding?.('utf8');
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    pushToRenderer(CHANNELS.bootstrapInstallLine, { dep, line, stream: 'stderr' }, getMainWebContents);
    void logLine('INFO', `[bootstrap:install:${dep}]`, line);
  });
}

export function isInstalling(dep: DepName): boolean {
  assertDep(dep);
  return IN_FLIGHT.has(dep);
}

export function cancelInstall(dep: DepName): { ok: boolean } {
  assertDep(dep);
  const child = IN_FLIGHT.get(dep);
  if (!child) return { ok: false };

  try {
    child.kill('SIGTERM');
  } catch {
    return { ok: false };
  }

  setTimeout(() => {
    try {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
      }
    } catch {
      /* ignore */
    }
  }, KILL_GRACE_MS);

  return { ok: true };
}

export function installDep(
  dep: DepName,
  deps: { getMainWebContents: () => WebContents | null },
): Promise<{ ok: boolean; exitCode: number }> {
  assertDep(dep);

  if (IN_FLIGHT.has(dep)) {
    return Promise.resolve({ ok: false, exitCode: -1 });
  }

  return detectPackageManagerForDep(dep).then((pm) => {
    return new Promise((resolve) => {
      const command = resolveInstallCommand(dep, pm);

      if (dep === 'playwrightChromium' && !command) {
        pushInstallLine(dep, 'uv not resolved — install uv first', 'stderr', deps.getMainWebContents);
        pushInstallDone(dep, false, -1, deps.getMainWebContents);
        resolve({ ok: false, exitCode: -1 });
        return;
      }

      if (!command) {
        pushInstallLine(
          dep,
          'No package manager detected. Use the manual command shown below.',
          'stderr',
          deps.getMainWebContents,
        );
        pushInstallDone(dep, false, -1, deps.getMainWebContents);
        resolve({ ok: false, exitCode: -1 });
        return;
      }

      let child: ChildProcess;
      try {
        child = spawn(command.command, [...command.args], {
          stdio: ['ignore', 'pipe', 'pipe'],
          shell: false,
          windowsHide: true,
          detached: false,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        pushInstallLine(dep, `spawn failed: ${message}`, 'stderr', deps.getMainWebContents);
        pushInstallDone(dep, false, -1, deps.getMainWebContents);
        resolve({ ok: false, exitCode: -1 });
        return;
      }

      registerChildProcess(child);
      IN_FLIGHT.set(dep, child);

      attachStdoutReader(dep, child.stdout, deps.getMainWebContents);
      attachStderrReader(dep, child.stderr, deps.getMainWebContents);

      let settled = false;
      const finalize = (ok: boolean, exitCode: number): void => {
        if (settled) return;
        settled = true;
        IN_FLIGHT.delete(dep);
        pushInstallDone(dep, ok, exitCode, deps.getMainWebContents);
        resolve({ ok, exitCode });
      };

      child.once('error', (err) => {
        pushInstallLine(
          dep,
          `spawn error: ${err instanceof Error ? err.message : String(err)}`,
          'stderr',
          deps.getMainWebContents,
        );
        finalize(false, -1);
      });

      child.once('exit', (code) => {
        finalize(code === 0, code ?? -1);
      });
    });
  });
}

function detectPackageManagerForDep(
  dep: DepName,
): Promise<Awaited<ReturnType<typeof detectPackageManager>>> {
  return dep === 'playwrightChromium' ? Promise.resolve(null) : detectPackageManager();
}
