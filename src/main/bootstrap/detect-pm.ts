import { type ChildProcess, spawn } from 'node:child_process';
import { logLine } from '../log-sink.js';
import type { PmName } from './install-hints.js';

const PROBE_TIMEOUT_MS = 2000;

function probeCommand(command: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    let child: ChildProcess;

    try {
      child = spawn(command, ['--version'], {
        stdio: 'ignore',
        shell: false,
        windowsHide: true,
      });
    } catch {
      resolve(false);
      return;
    }

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      resolve(false);
    }, PROBE_TIMEOUT_MS);

    child.once('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(false);
    });

    child.once('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(code === 0);
    });
  });
}

let cached: PmName | null | undefined;

export async function detectPackageManager(opts: { force?: boolean } = {}): Promise<PmName | null> {
  if (!opts.force && cached !== undefined) return cached;

  const platform = process.platform;
  const candidates: ReadonlyArray<Exclude<PmName, 'manual'>> =
    platform === 'darwin' ? ['brew']
    : platform === 'win32' ? ['winget', 'scoop']
    : [];

  for (const pm of candidates) {
    if (await probeCommand(pm)) {
      cached = pm;
      void logLine('INFO', '[bootstrap:detect-pm]', `detected ${pm}`);
      return pm;
    }
  }

  cached = null;
  void logLine('INFO', '[bootstrap:detect-pm]', `no PM detected (platform=${platform})`);
  return null;
}
