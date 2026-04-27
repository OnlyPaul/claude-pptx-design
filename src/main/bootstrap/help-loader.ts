import { promises as fs } from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { DepName } from '../ipc.js';
import { logLine } from '../log-sink.js';

const HELP_FILES: Record<DepName, string> = {
  uv: 'uv.md',
  pnpm: 'pnpm.md',
  python3: 'python3.md',
  node: 'node.md',
  playwrightChromium: 'playwright-chromium.md',
  libreoffice: 'libreoffice.md',
};

const cache = new Map<DepName, string>();

function helpDirs(): string[] {
  const appPath = app.getAppPath();
  const resourcesPath = process.resourcesPath;
  return [
    path.join(appPath, 'src', 'main', 'bootstrap', 'help'),
    path.join(appPath, 'dist', 'main', 'bootstrap', 'help'),
    path.join(resourcesPath, 'help'),
    path.join(resourcesPath, 'src', 'main', 'bootstrap', 'help'),
    path.join(resourcesPath, 'bootstrap-help'),
  ];
}

export async function getHelpText(dep: DepName): Promise<string> {
  if (!(dep in HELP_FILES)) {
    void logLine('WARN', '[bootstrap:help]', `unknown dep requested: ${String(dep)}`);
    return '';
  }

  const cached = cache.get(dep);
  if (cached !== undefined) return cached;

  for (const dir of helpDirs()) {
    const filePath = path.join(dir, HELP_FILES[dep]);
    try {
      const text = await fs.readFile(filePath, 'utf8');
      cache.set(dep, text);
      return text;
    } catch {
      // Try the next candidate path. Plan 06 verifies packaged-resource wiring.
    }
  }

  void logLine('ERROR', '[bootstrap:help]', `read failed dep=${dep}`);
  return '';
}
