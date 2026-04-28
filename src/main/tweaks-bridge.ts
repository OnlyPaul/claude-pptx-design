// src/main/tweaks-bridge.ts
//
// Tweaks coordination bridge (D-116, D-117, D-118).
//
// Renderer forwards `__edit_mode_set_keys` events from the deck iframe to
// main via the `tweaks:set-keys` IPC channel. This module:
//   1. Coalesces bursts via a 250ms trailing-edge debounce per slug (D-117).
//   2. On debounce fire, atomically merges the accumulated edits into the
//      deck's EDITMODE block via `editmode-writer.writeMergedEditmode`.
//   3. On successful write, queues a single `user updated tweaks; re-read deck`
//      ACP user message (D-116) AND pushes a `tweaks:notice` event to the
//      renderer so Chat.tsx can render a muted system row (D-118).
//   4. On `no-markers` (the agent overwrote the deck without preserving the
//      EDITMODE markers): silent no-op. The agent's next turn will reintroduce
//      markers; subsequent slider events will land cleanly. D-116 last-write-wins.
//
// The 800ms file-watcher debounce (file-watcher.ts:33) remains authoritative
// for iframe reload; this 250ms debounce only governs disk write + ACP notice.

import type { WebContents } from 'electron';
import { sendPrompt } from './acp-manager.js';
import { writeMergedEditmode } from './editmode-writer.js';
import { CHANNELS, pushToRenderer } from './ipc.js';
import { logLine } from './log-sink.js';

export const DEBOUNCE_MS = 250; // D-117

export interface TweaksBridgeDeps {
  outputRoot: string;
  getMainWebContents: () => WebContents | null;
}

export interface TweaksNoticePayload {
  slug: string;
  summary: string;
  edits: Record<string, unknown>;
}

interface PendingEdits {
  edits: Record<string, unknown>;
  timer: NodeJS.Timeout | null;
}

const pending: Map<string, PendingEdits> = new Map();
let depsRef: TweaksBridgeDeps | null = null;

/** One-time deps injection from src/main/index.ts. Subsequent calls are ignored. */
export function configureTweaksBridge(deps: TweaksBridgeDeps): void {
  if (depsRef) return;
  depsRef = deps;
}

function summarize(edits: Record<string, unknown>): string {
  return Object.entries(edits)
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
    .join(', ');
}

/**
 * Renderer-driven entry point. Accumulates edits per slug and arms the 250ms
 * debounce. Safe to call rapidly (e.g., 30Hz slider drag).
 */
export function setKeys(slug: string, edits: Record<string, unknown>): void {
  if (!edits || typeof edits !== 'object') return;
  let entry = pending.get(slug);
  if (!entry) {
    entry = { edits: {}, timer: null };
    pending.set(slug, entry);
  }
  Object.assign(entry.edits, edits);
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = setTimeout(() => {
    void fire(slug);
  }, DEBOUNCE_MS);
}

async function fire(slug: string): Promise<void> {
  const entry = pending.get(slug);
  if (!entry) return;
  const edits = entry.edits;
  entry.edits = {};
  entry.timer = null;
  if (Object.keys(edits).length === 0) return;
  if (!depsRef) {
    void logLine('WARN', `[tweaks:${slug}]`, 'fire before configureTweaksBridge');
    return;
  }

  let result: Awaited<ReturnType<typeof writeMergedEditmode>>;
  try {
    result = await writeMergedEditmode(slug, depsRef.outputRoot, edits);
  } catch (err) {
    void logLine('ERROR', `[tweaks:${slug}]`, `write failed: ${String(err)}`);
    return;
  }

  if (!result.ok) {
    if (result.reason === 'no-markers') {
      // D-116 + Pitfall 4: silent no-op; agent's next turn reintroduces markers.
      void logLine(
        'INFO',
        `[tweaks:${slug}]`,
        'EDITMODE markers absent — no-op (agent overwrite owns next turn)',
      );
    } else {
      void logLine('WARN', `[tweaks:${slug}]`, `write rejected: ${result.reason ?? 'unknown'}`);
    }
    return;
  }

  const summary = summarize(edits);
  // D-116: queue ACP user message asking the agent to re-read the deck.
  // Best-effort — failure is logged but does not block the renderer notice.
  await sendPrompt(slug, 'user updated tweaks; re-read deck').catch((err) => {
    void logLine('WARN', `[tweaks:${slug}]`, `sendPrompt failed: ${String(err)}`);
  });

  // D-118: push system-row notice to renderer.
  const payload: TweaksNoticePayload = { slug, summary, edits };
  pushToRenderer(CHANNELS.tweaksNotice, payload, depsRef.getMainWebContents);
  void logLine('INFO', `[tweaks:${slug}]`, `tweaks notice emitted summary=${summary}`);
}
