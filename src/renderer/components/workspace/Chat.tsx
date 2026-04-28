import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import type { AcpChunkPayload, AcpCrashPayload, AcpErrorPayload } from '../../../preload/index';

interface ChatProps {
  slug: string | null;
}

type ChatEntry =
  | { id: string; type: 'user' | 'assistant'; text: string }
  | { id: string; type: 'tool'; text: string };

function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectStrings(item));
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const direct = [
      record.text,
      record.delta,
      record.content,
      record.message,
      record.output,
      record.description,
    ].flatMap((item) => collectStrings(item));
    if (direct.length > 0) return direct;
    return Object.values(record).flatMap((item) => collectStrings(item));
  }
  return [];
}

function normalizeText(payload: unknown): string {
  return collectStrings(payload)
    .join('')
    .replace(/\s+\n/g, '\n')
    .trim();
}

function toolName(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return 'Unknown';
  const record = payload as Record<string, unknown>;
  const direct =
    record.toolName ??
    record.name ??
    record.title ??
    (record.toolCall && typeof record.toolCall === 'object'
      ? (record.toolCall as Record<string, unknown>).name
      : undefined);
  return typeof direct === 'string' && direct.trim() ? direct : 'Unknown';
}

function toolStatus(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const status = (payload as Record<string, unknown>).status;
  return typeof status === 'string' ? status : null;
}

function appendEntry(list: ChatEntry[], entry: ChatEntry): ChatEntry[] {
  const last = list[list.length - 1];
  if (
    last &&
    entry.type === 'assistant' &&
    last.type === 'assistant'
  ) {
    return [...list.slice(0, -1), { ...last, text: `${last.text}${entry.text}` }];
  }
  return [...list, entry];
}

export function Chat({ slug }: ChatProps): ReactElement {
  const [entriesBySlug, setEntriesBySlug] = useState<Record<string, ChatEntry[]>>({});
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const entries = useMemo(() => (slug ? entriesBySlug[slug] ?? [] : []), [entriesBySlug, slug]);

  useEffect(() => {
    const offChunk = window.electronAPI.onAcpChunk((payload: AcpChunkPayload) => {
      const targetSlug = payload.slug;
      if (!targetSlug || payload.kind === 'stream-end' || payload.kind === 'agent_thought_chunk') {
        return;
      }

      setEntriesBySlug((state) => {
        const next = state[targetSlug] ?? [];
        let updated = next;

        if (payload.kind === 'user_message_chunk') {
          const text = normalizeText(payload.data);
          if (!text) return state;
          updated = appendEntry(next, {
            id: `${Date.now()}-user-${next.length}`,
            type: 'user',
            text,
          });
        } else if (payload.kind === 'agent_message_chunk') {
          const text = normalizeText(payload.data);
          if (!text) return state;
          updated = appendEntry(next, {
            id: `${Date.now()}-assistant-${next.length}`,
            type: 'assistant',
            text,
          });
        } else if (payload.kind === 'tool_call') {
          updated = appendEntry(next, {
            id: `${Date.now()}-tool-${next.length}`,
            type: 'tool',
            text: `⚙ Running tool: ${toolName(payload.data)}`,
          });
        } else if (payload.kind === 'tool_call_update') {
          const status = toolStatus(payload.data);
          if (status === 'completed' || status === 'failed' || status === 'cancelled') {
            updated = appendEntry(next, {
              id: `${Date.now()}-tool-${next.length}`,
              type: 'tool',
              text: `⚙ Tool: ${toolName(payload.data)} — completed`,
            });
          } else {
            return state;
          }
        } else {
          return state;
        }

        return {
          ...state,
          [targetSlug]: updated,
        };
      });
    });

    const offError = window.electronAPI.onAcpError((payload: AcpErrorPayload) => {
      if (!payload.slug) return;
      const slug = payload.slug;
      setEntriesBySlug((state) => ({
        ...state,
        [slug]: appendEntry(state[slug] ?? [], {
          id: `${Date.now()}-error`,
          type: 'assistant',
          text: payload.stderrTail || `ACP error: ${payload.code}`,
        }),
      }));
    });

    const offCrash = window.electronAPI.onAcpCrash((payload: AcpCrashPayload) => {
      setEntriesBySlug((state) => ({
        ...state,
        [payload.slug]: appendEntry(state[payload.slug] ?? [], {
          id: `${Date.now()}-crash`,
          type: 'assistant',
          text: payload.willRetry
            ? `ACP session crashed. Retrying (${payload.attempt}/2).`
            : `ACP session crashed after retry ${payload.attempt}.`,
        }),
      }));
    });

    return () => {
      offChunk();
      offError();
      offCrash();
    };
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
  });

  return (
    <div
      ref={scrollerRef}
      style={{
        flex: 1,
        overflowY: 'auto',
        padding: 24,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        background: 'linear-gradient(180deg, rgba(255,255,255,0.65), rgba(245,246,249,0.55))',
        backdropFilter: 'blur(16px) saturate(1.4)',
        WebkitBackdropFilter: 'blur(16px) saturate(1.4)',
      }}
    >
      {entries.length === 0 ? (
        <div
          style={{
            marginTop: 'auto',
            marginBottom: 'auto',
            color: 'var(--muted)',
            font: '400 13px/1.6 var(--sans-font)',
            textAlign: 'center',
          }}
        >
          Messages will appear here as the agent responds.
        </div>
      ) : null}
      {entries.map((entry) => {
        if (entry.type === 'tool') {
          return (
            <div
              key={entry.id}
              style={{
                fontFamily: 'var(--mono-font)',
                fontSize: 12,
                lineHeight: 1.5,
                fontWeight: 400,
                letterSpacing: '0.04em',
                color: 'var(--muted)',
              }}
            >
              {entry.text}
            </div>
          );
        }

        if (entry.type === 'user') {
          return (
            <div
              key={entry.id}
              style={{
                alignSelf: 'flex-end',
                maxWidth: '85%',
                padding: '10px 14px',
                borderRadius: 14,
                background: 'var(--ink)',
                color: '#fff',
                font: '400 13px/1.5 var(--sans-font)',
                whiteSpace: 'pre-wrap',
                boxShadow:
                  '0 1px 0 rgba(255,255,255,0.08) inset, 0 1px 2px rgba(0,0,0,0.12)',
              }}
            >
              {entry.text}
            </div>
          );
        }

        return (
          <p
            key={entry.id}
            style={{
              margin: 0,
              maxWidth: '92%',
              color: 'var(--ink)',
              font: '400 14px/1.65 var(--sans-font)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {entry.text}
          </p>
        );
      })}
    </div>
  );
}
