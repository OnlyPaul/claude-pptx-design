import fs from 'node:fs';
import path from 'node:path';
import { logLine } from './log-sink.js';

export interface TranscriptSnapshot {
  schema: 'v1';
  turns: unknown[];
}

interface TranscriptEntry {
  pendingTimer: NodeJS.Timeout | null;
  latest: TranscriptSnapshot | null;
}

export const DEBOUNCE_MS = 500;

const entries = new Map<string, TranscriptEntry>();
const outputRoot = path.join(process.cwd(), 'output');

function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,127}$/.test(slug);
}

function transcriptPath(slug: string): string {
  return path.join(outputRoot, slug, '.transcript.json');
}

function normalizeSnapshot(snapshot: TranscriptSnapshot): TranscriptSnapshot {
  return {
    schema: 'v1',
    turns: Array.isArray(snapshot.turns) ? snapshot.turns : [],
  };
}

export function scheduleWrite(slug: string, snapshot: TranscriptSnapshot): void {
  if (!isValidSlug(slug)) {
    void logLine('WARN', `[transcript:${slug}]`, 'invalid slug - refusing to write');
    return;
  }

  let entry = entries.get(slug);
  if (!entry) {
    entry = { pendingTimer: null, latest: null };
    entries.set(slug, entry);
  }
  entry.latest = normalizeSnapshot(snapshot);
  if (entry.pendingTimer) clearTimeout(entry.pendingTimer);
  entry.pendingTimer = setTimeout(() => {
    void fire(slug);
  }, DEBOUNCE_MS);
}

async function fire(slug: string): Promise<void> {
  const entry = entries.get(slug);
  if (!entry?.latest) return;
  entry.pendingTimer = null;

  const finalPath = transcriptPath(slug);
  const tmpPath = `${finalPath}.tmp`;
  try {
    await fs.promises.mkdir(path.dirname(finalPath), { recursive: true });
    await fs.promises.writeFile(tmpPath, `${JSON.stringify(entry.latest, null, 2)}\n`, 'utf8');
    await fs.promises.rename(tmpPath, finalPath);
    void logLine('INFO', `[transcript:${slug}]`, 'wrote .transcript.json');
  } catch (err) {
    void logLine('WARN', `[transcript:${slug}]`, `write failed: ${String(err)}`);
  }
}

export async function readTranscript(slug: string): Promise<TranscriptSnapshot | null> {
  if (!isValidSlug(slug)) return null;
  try {
    const raw = await fs.promises.readFile(transcriptPath(slug), 'utf8');
    const parsed = JSON.parse(raw) as Partial<TranscriptSnapshot>;
    if (parsed.schema !== 'v1' || !Array.isArray(parsed.turns)) return null;
    return { schema: 'v1', turns: parsed.turns };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      void logLine('WARN', `[transcript:${slug}]`, `read failed: ${String(err)}`);
    }
    return null;
  }
}

export function flushAllSync(): void {
  for (const [slug, entry] of entries.entries()) {
    if (entry.pendingTimer) {
      clearTimeout(entry.pendingTimer);
      entry.pendingTimer = null;
    }
    if (!entry.latest) continue;

    const finalPath = transcriptPath(slug);
    const tmpPath = `${finalPath}.tmp`;
    try {
      fs.mkdirSync(path.dirname(finalPath), { recursive: true });
      fs.writeFileSync(tmpPath, `${JSON.stringify(entry.latest, null, 2)}\n`, 'utf8');
      fs.renameSync(tmpPath, finalPath);
      void logLine('INFO', `[transcript:${slug}]`, 'flushed .transcript.json');
    } catch (err) {
      void logLine('WARN', `[transcript:${slug}]`, `flush failed: ${String(err)}`);
    }
  }
}
