import { request as httpRequest } from 'node:http';
import { logLine } from './log-sink.js';

const PROBE_TIMEOUT_MS = 2000;
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

export interface ProbeResult {
  ok: boolean;
  status: number;
  path: string;
}

export function probeViewer(port: number, slug: string): Promise<ProbeResult> {
  const relativePath = `/${slug}/presentation.html`;
  if (!SLUG_RE.test(slug)) {
    void logLine('WARN', '[viewer:probe]', `rejected invalid slug: ${slug}`);
    return Promise.resolve({ ok: false, status: 0, path: relativePath });
  }

  return new Promise<ProbeResult>((resolve) => {
    let settled = false;
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        path: relativePath,
        method: 'HEAD',
        timeout: PROBE_TIMEOUT_MS,
      },
      (res) => {
        if (settled) return;
        settled = true;
        const status = res.statusCode ?? 0;
        res.resume();
        resolve({ ok: status === 200, status, path: relativePath });
      },
    );

    req.on('timeout', () => {
      if (settled) return;
      settled = true;
      req.destroy();
      void logLine('WARN', '[viewer:probe]', `timeout slug=${slug}`);
      resolve({ ok: false, status: 0, path: relativePath });
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      void logLine('INFO', '[viewer:probe]', `error slug=${slug}: ${String(err)}`);
      resolve({ ok: false, status: 0, path: relativePath });
    });

    req.end();
  });
}
