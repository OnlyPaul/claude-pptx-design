// src/renderer/store/acp-store.ts
//
// Zustand store for the ACP stream log displayed in the stub's "ACP test"
// section (D-45). Bounded to 500 entries per slug to keep the DOM tractable
// during long streams.

import { create } from 'zustand';
import type { AcpChunkPayload, AcpCrashPayload, AcpErrorPayload } from '../../preload/index.js';

const MAX_LOG_PER_SLUG = 500;

export interface LogEntry {
  ts: number;
  kind: 'chunk' | 'error' | 'crash' | 'system';
  slug: string;
  text: string;
}

export interface AcpStoreState {
  streamLogBySlug: Record<string, LogEntry[]>;
  /**
   * Fix B2 / W8 — explicit turn-completion observable. Updated to Date.now()
   * each time an `acp:chunk` arrives with `kind === 'stream-end'` (Plan 04
   * sendPrompt enqueues this on `session/prompt` resolution). The Phase 2
   * stub renders `lastTurnEnd[slug]` as a small "turn complete" line so the
   * SC#1 verifier has a UI-visible end-of-stream marker without parsing the
   * scrolling log text.
   */
  lastTurnEndBySlug: Record<string, number | null>;
  appendChunk: (p: AcpChunkPayload) => void;
  appendError: (p: AcpErrorPayload) => void;
  appendCrash: (p: AcpCrashPayload) => void;
  appendSystem: (slug: string, text: string) => void;
  clear: (slug: string) => void;
}

function pushBounded(list: LogEntry[], entry: LogEntry): LogEntry[] {
  const next = list.length >= MAX_LOG_PER_SLUG ? list.slice(-(MAX_LOG_PER_SLUG - 1)) : list.slice();
  next.push(entry);
  return next;
}

export const useAcpStore = create<AcpStoreState>((set) => ({
  streamLogBySlug: {},
  lastTurnEndBySlug: {},
  appendChunk: (p) =>
    set((s) => {
      // Fix B2 / W8: 'stream-end' is the explicit turn-completion signal
      // emitted by Plan 04 sendPrompt on `session/prompt` resolution. We
      // surface it as a distinct UI-observable so SC#1 verification doesn't
      // depend on parsing log text.
      const isTurnEnd = p.kind === 'stream-end';
      return {
        streamLogBySlug: {
          ...s.streamLogBySlug,
          [p.slug]: pushBounded(s.streamLogBySlug[p.slug] ?? [], {
            ts: Date.now(),
            kind: 'chunk',
            slug: p.slug,
            text: `${p.kind}: ${JSON.stringify(p.data).slice(0, 240)}`,
          }),
        },
        lastTurnEndBySlug: isTurnEnd
          ? { ...s.lastTurnEndBySlug, [p.slug]: Date.now() }
          : s.lastTurnEndBySlug,
      };
    }),
  appendError: (p) =>
    set((s) => {
      const slug = p.slug ?? 'unknown';
      return {
        streamLogBySlug: {
          ...s.streamLogBySlug,
          [slug]: pushBounded(s.streamLogBySlug[slug] ?? [], {
            ts: Date.now(),
            kind: 'error',
            slug,
            text: `acp:error code=${p.code} exit=${p.exitCode} stderr=${p.stderrTail.slice(-200)}`,
          }),
        },
      };
    }),
  appendCrash: (p) =>
    set((s) => ({
      streamLogBySlug: {
        ...s.streamLogBySlug,
        [p.slug]: pushBounded(s.streamLogBySlug[p.slug] ?? [], {
          ts: Date.now(),
          kind: 'crash',
          slug: p.slug,
          text: `acp:crash attempt=${p.attempt} willRetry=${p.willRetry}`,
        }),
      },
    })),
  appendSystem: (slug, text) =>
    set((s) => ({
      streamLogBySlug: {
        ...s.streamLogBySlug,
        [slug]: pushBounded(s.streamLogBySlug[slug] ?? [], {
          ts: Date.now(),
          kind: 'system',
          slug,
          text,
        }),
      },
    })),
  clear: (slug) =>
    set((s) => {
      const next = { ...s.streamLogBySlug };
      delete next[slug];
      return { streamLogBySlug: next };
    }),
}));
