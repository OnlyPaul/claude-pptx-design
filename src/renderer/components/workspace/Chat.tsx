import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import type { AcpChunkPayload, AcpCrashPayload, AcpErrorPayload } from '../../../preload/index';
import { useAppShellStore } from '../../store/app-shell';
import { useSessionStatusStore } from '../../store/session-status-store';
import { useTranscriptStore } from '../../store/transcript-store';
import { useViewerStore } from '../../store/viewer-store';
import { JumpToLatestPill } from './JumpToLatestPill';
import { TurnAssistant } from './turns/TurnAssistant';
import { TurnSystem } from './turns/TurnSystem';
import { TurnTool } from './turns/TurnTool';
import { TurnUser } from './turns/TurnUser';
import type { ToolStatus, Turn } from './turns/types';

interface ChatProps {
  slug: string | null;
}

type ToolTurn = Extract<Turn, { kind: 'tool' }>;
const EMPTY_TURNS: Turn[] = [];

interface PersistedTurn {
  id?: unknown;
  role?: unknown;
  content?: unknown;
  toolName?: unknown;
  toolArgs?: unknown;
  toolResult?: unknown;
  timestamp?: unknown;
  partial?: unknown;
}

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
  return collectStrings(payload).join('').replace(/\s+\n/g, '\n').trim();
}

function isOpenExistingHandoff(slug: string, text: string): boolean {
  return text.startsWith(`Resuming deck at output/${slug}/presentation.html.`);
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

function toolStatus(payload: unknown): ToolStatus | null {
  if (!payload || typeof payload !== 'object') return null;
  const status = (payload as Record<string, unknown>).status;
  if (
    status === 'pending' ||
    status === 'in_progress' ||
    status === 'completed' ||
    status === 'failed' ||
    status === 'cancelled'
  ) {
    return status;
  }
  return null;
}

function readRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringField(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function unknownArrayField(record: Record<string, unknown>, key: string): unknown[] | undefined {
  const value = record[key];
  return Array.isArray(value) ? value : undefined;
}

function appendTextTurn(
  list: Turn[],
  kind: 'user' | 'assistant',
  text: string,
  partial = false,
): Turn[] {
  const last = list[list.length - 1];
  if (last?.kind === kind) {
    return [
      ...list.slice(0, -1),
      {
        ...last,
        text: `${last.text}${text}`,
        ...(kind === 'assistant' ? { partial } : {}),
      },
    ];
  }
  return [
    ...list,
    {
      id: `${Date.now()}-${kind}-${list.length}`,
      kind,
      text,
      timestamp: Date.now(),
      ...(kind === 'assistant' ? { partial } : {}),
    } as Extract<Turn, { kind: typeof kind }>,
  ];
}

function toolTurnFromPayload(payload: unknown, fallbackIndex: number): ToolTurn {
  const record = readRecord(payload);
  const toolCallId = stringField(record, 'toolCallId') ?? `tool-${Date.now()}-${fallbackIndex}`;
  const toolKind = stringField(record, 'kind') ?? 'other';
  const turn: ToolTurn = {
    id: `tool-${toolCallId}`,
    kind: 'tool',
    toolCallId,
    toolKind,
    title: stringField(record, 'title') ?? toolName(payload),
    status: toolStatus(payload) ?? 'pending',
    timestamp: Date.now(),
  };
  if (record.rawInput !== undefined) turn.rawInput = record.rawInput;
  if (record.rawOutput !== undefined) turn.rawOutput = record.rawOutput;
  const content = unknownArrayField(record, 'content');
  if (content) turn.content = content;
  const locations = unknownArrayField(record, 'locations');
  if (locations) turn.locations = locations;
  return turn;
}

function mergeToolUpdate(list: Turn[], payload: unknown): Turn[] {
  const record = readRecord(payload);
  const toolCallId = stringField(record, 'toolCallId');
  if (!toolCallId) return list;

  const found = list.some((turn) => turn.kind === 'tool' && turn.toolCallId === toolCallId);
  if (!found) return [...list, toolTurnFromPayload(payload, list.length)];

  return list.map((turn) => {
    if (turn.kind !== 'tool' || turn.toolCallId !== toolCallId) return turn;
    const updated: ToolTurn = {
      ...turn,
      title: stringField(record, 'title') ?? turn.title,
      toolKind: stringField(record, 'kind') ?? turn.toolKind,
      status: toolStatus(payload) ?? turn.status,
    };
    if (record.rawInput !== undefined) updated.rawInput = record.rawInput;
    if (record.rawOutput !== undefined) updated.rawOutput = record.rawOutput;
    const content = unknownArrayField(record, 'content');
    if (content) updated.content = content;
    const locations = unknownArrayField(record, 'locations');
    if (locations) updated.locations = locations;
    return updated;
  });
}

function finishAssistantTurns(list: Turn[]): Turn[] {
  return list.map((turn) => (turn.kind === 'assistant' ? { ...turn, partial: false } : turn));
}

function isCompletedToolUpdate(payload: unknown): boolean {
  const status = toolStatus(payload);
  return status === 'completed' || status === 'failed' || status === 'cancelled';
}

function toPersistShape(turn: Turn): Record<string, unknown> {
  if (turn.kind === 'tool') {
    return {
      id: turn.id,
      role: 'tool',
      content: turn.title,
      toolName: turn.toolKind,
      toolArgs: turn.rawInput,
      toolResult: turn.rawOutput,
      timestamp: turn.timestamp,
      partial: false,
    };
  }

  return {
    id: turn.id,
    role: turn.kind,
    content: turn.text,
    timestamp: turn.timestamp,
    partial: turn.kind === 'assistant' ? Boolean(turn.partial) : false,
  };
}

function fromPersistShape(value: unknown, fallbackIndex: number): Turn | null {
  const record = readRecord(value) as PersistedTurn;
  const role = record.role;
  const text = typeof record.content === 'string' ? record.content : '';
  const id = typeof record.id === 'string' ? record.id : `persisted-${fallbackIndex}`;
  const timestamp = typeof record.timestamp === 'number' ? record.timestamp : Date.now();

  if (role === 'user') {
    return { id, kind: 'user', text, timestamp };
  }
  if (role === 'assistant') {
    return { id, kind: 'assistant', text, timestamp, partial: record.partial === true };
  }
  if (role === 'system') {
    return { id, kind: 'system', text, timestamp, collapsedByDefault: false };
  }
  if (role === 'tool') {
    const toolKind = typeof record.toolName === 'string' ? record.toolName : 'other';
    return {
      id,
      kind: 'tool',
      toolCallId: id,
      toolKind,
      title: text || toolKind,
      rawInput: record.toolArgs,
      rawOutput: record.toolResult,
      status: 'completed',
      timestamp,
    };
  }
  return null;
}

function scheduleTranscriptWrite(slug: string, turns: Turn[]): void {
  const history = useTranscriptStore.getState().historyBySlug[slug] ?? [];
  void window.electronAPI.transcriptWrite(slug, {
    schema: 'v1',
    turns: [...history, ...turns].map(toPersistShape),
  });
}

export function Chat({ slug }: ChatProps): ReactElement {
  const [entriesBySlug, setEntriesBySlug] = useState<Record<string, Turn[]>>({});
  const [showPill, setShowPill] = useState(false);
  const openExistingSlug = useAppShellStore((state) => state.openExistingSlug);
  const clearOpenExistingSlug = useAppShellStore((state) => state.clearOpenExistingSlug);
  const historyBySlug = useTranscriptStore((state) => state.historyBySlug);
  const sessionStart = useTranscriptStore((state) =>
    slug ? state.sessionStartBySlug[slug] : undefined,
  );
  const cancelRequested = useSessionStatusStore((state) =>
    slug ? (state.cancelRequestedBySlug[slug] ?? false) : false,
  );
  const sessionState = useSessionStatusStore((state) =>
    slug ? state.sessionStateBySlug[slug] : undefined,
  );
  const requestDeckNavigation = useViewerStore((state) => state.requestDeckNavigation);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const isAtBottomRef = useRef(true);
  const scrollFrameRef = useRef<number | null>(null);
  const openedExistingRef = useRef<Set<string>>(new Set());
  const history = slug ? (historyBySlug[slug] ?? EMPTY_TURNS) : EMPTY_TURNS;
  const entries = useMemo(() => (slug ? (entriesBySlug[slug] ?? []) : []), [entriesBySlug, slug]);
  const liveStatusText =
    sessionState === 'SPAWNING'
      ? 'Spawning agent...'
      : sessionState === 'TOOL_PENDING'
        ? 'Agent is running tools...'
        : sessionState === 'STREAMING'
          ? 'Agent is thinking...'
          : null;

  function scrollToLatest(): void {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
    isAtBottomRef.current = true;
    setShowPill(false);
  }

  useEffect(() => {
    const offChunk = window.electronAPI.onAcpChunk((payload: AcpChunkPayload) => {
      const targetSlug = payload.slug;
      if (!targetSlug) {
        return;
      }

      setEntriesBySlug((state) => {
        const next = state[targetSlug] ?? [];
        let updated = next;
        let shouldWrite = false;

        if (payload.kind === 'stream-end') {
          updated = finishAssistantTurns(next);
          shouldWrite = true;
        } else if (payload.kind === 'user_message_chunk') {
          const text = normalizeText(payload.data);
          if (!text) return state;
          if (isOpenExistingHandoff(targetSlug, text)) return state;
          updated = appendTextTurn(next, 'user', text);
        } else if (payload.kind === 'agent_message_chunk') {
          const text = normalizeText(payload.data);
          if (!text) return state;
          updated = appendTextTurn(next, 'assistant', text, true);
        } else if (payload.kind === 'agent_thought_chunk') {
          const text = normalizeText(payload.data);
          if (!text) return state;
          updated = [
            ...next,
            {
              id: `${Date.now()}-thought-${next.length}`,
              kind: 'system',
              text: `Thinking: ${text}`,
              timestamp: Date.now(),
              collapsedByDefault: true,
            },
          ];
        } else if (payload.kind === 'tool_call') {
          updated = [...next, toolTurnFromPayload(payload.data, next.length)];
        } else if (payload.kind === 'tool_call_update') {
          updated = mergeToolUpdate(next, payload.data);
          shouldWrite = isCompletedToolUpdate(payload.data);
        } else {
          return state;
        }

        if (shouldWrite) {
          scheduleTranscriptWrite(targetSlug, updated);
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
        [slug]: [
          ...(state[slug] ?? []),
          {
            id: `${Date.now()}-error`,
            kind: 'system',
            text: payload.stderrTail || `ACP error: ${payload.code}`,
            timestamp: Date.now(),
            collapsedByDefault: true,
          },
        ],
      }));
    });

    const offTweaksNotice = window.electronAPI.onTweaksNotice((payload) => {
      if (!payload.slug) return;
      const targetSlug = payload.slug;
      // D-118 — muted system row, collapsed by default. label = brief headline,
      // expandedText = full key:value diff (mono pre block). Mirrors the
      // open-existing handoff treatment from D-111.
      const expandedText = JSON.stringify(payload.edits, null, 2);
      setEntriesBySlug((state) => ({
        ...state,
        [targetSlug]: [
          ...(state[targetSlug] ?? []),
          {
            id: `${Date.now()}-tweaks-${targetSlug}`,
            kind: 'system',
            label: 'You changed Tweaks',
            text: `You changed Tweaks: ${payload.summary}. Agent will re-read on next message.`,
            expandedText,
            timestamp: Date.now(),
            collapsedByDefault: true,
          },
        ],
      }));
    });

    const offCrash = window.electronAPI.onAcpCrash((payload: AcpCrashPayload) => {
      setEntriesBySlug((state) => ({
        ...state,
        [payload.slug]: [
          ...(state[payload.slug] ?? []),
          {
            id: `${Date.now()}-crash`,
            kind: 'system',
            text: payload.willRetry
              ? `ACP session crashed. Retrying (${payload.attempt}/2).`
              : `ACP session crashed after retry ${payload.attempt}.`,
            timestamp: Date.now(),
            collapsedByDefault: false,
          },
        ],
      }));
    });

    return () => {
      offChunk();
      offError();
      offCrash();
      offTweaksNotice();
    };
  }, []);

  useEffect(() => {
    if (!slug || openExistingSlug !== slug || openedExistingRef.current.has(slug)) return;
    openedExistingRef.current.add(slug);

    void window.electronAPI.openExisting(slug).then((result) => {
      const persistedTurns =
        result.transcript?.turns
          ?.map((turn, index) => fromPersistShape(turn, index))
          .filter((turn): turn is Turn => turn !== null) ?? [];
      useTranscriptStore.getState().hydrate(slug, persistedTurns);
      useTranscriptStore.getState().markFreshSessionStart(slug, Date.now());

      const handoff = result.handoff;
      if (handoff) {
        setEntriesBySlug((state) => ({
          ...state,
          [slug]: [
            {
              id: `${Date.now()}-reopened`,
              kind: 'system',
              label: 'Reopened deck',
              text: handoff,
              timestamp: Date.now(),
              collapsedByDefault: true,
            },
            ...(state[slug] ?? []),
          ],
        }));
      }
      clearOpenExistingSlug(slug);
    });
  }, [clearOpenExistingSlug, openExistingSlug, slug]);

  useEffect(() => {
    if (history.length === 0 && entries.length === 0) return;
    if (!isAtBottomRef.current) return;
    if (scrollFrameRef.current !== null) {
      cancelAnimationFrame(scrollFrameRef.current);
    }
    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      const scroller = scrollerRef.current;
      if (!scroller || !isAtBottomRef.current) return;
      scroller.scrollTop = scroller.scrollHeight;
    });
  }, [entries, history]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;

    function onScroll(): void {
      if (!scroller) return;
      const { scrollHeight, scrollTop, clientHeight } = scroller;
      const proximity = scrollHeight - scrollTop - clientHeight;
      const atBottom = proximity < 80;
      isAtBottomRef.current = atBottom;
      setShowPill(!atBottom);
    }

    scroller.addEventListener('scroll', onScroll);
    onScroll();
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      if (scrollFrameRef.current !== null) {
        cancelAnimationFrame(scrollFrameRef.current);
        scrollFrameRef.current = null;
      }
    };
  }, []);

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
      {/* ChatHeader remains mounted by WorkspaceView above this light-glass chat body. */}
      {history.length === 0 && entries.length === 0 && !liveStatusText ? (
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
      {history.map((turn) => {
        switch (turn.kind) {
          case 'user':
            return <TurnUser key={turn.id} turn={turn} />;
          case 'assistant':
            return <TurnAssistant key={turn.id} turn={turn} cancelRequested={false} />;
          case 'tool':
            return <TurnTool key={turn.id} turn={turn} cancelRequested={false} />;
          case 'system':
            return <TurnSystem key={turn.id} turn={turn} />;
          default:
            return null;
        }
      })}
      {history.length > 0 && sessionStart ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '12px 0',
            color: 'var(--ink-muted, var(--muted))',
          }}
        >
          <hr style={{ flex: 1, border: 'none', borderTop: '1px solid var(--rule)' }} />
          <span style={{ fontSize: 11, fontFamily: 'var(--sans-font)' }}>
            New session — {new Date(sessionStart).toLocaleString()}
          </span>
          <hr style={{ flex: 1, border: 'none', borderTop: '1px solid var(--rule)' }} />
        </div>
      ) : null}
      {entries.map((turn) => {
        switch (turn.kind) {
          case 'user':
            return <TurnUser key={turn.id} turn={turn} />;
          case 'assistant':
            // CHAT-V2-01 (message edit/retry): NOT implemented in v1. ACP does not expose this. See docs/known-limitations.md.
            return <TurnAssistant key={turn.id} turn={turn} cancelRequested={cancelRequested} />;
          case 'tool':
            return (
              <TurnTool
                key={turn.id}
                turn={turn}
                cancelRequested={cancelRequested}
                onJumpToDeck={(target) => {
                  if (!slug) return;
                  requestDeckNavigation(slug, target);
                }}
              />
            );
          case 'system':
            return <TurnSystem key={turn.id} turn={turn} />;
          default:
            return null;
        }
      })}
      {liveStatusText ? (
        <div
          style={{
            border: '0.5px solid var(--rule)',
            background: 'rgba(255,255,255,0.6)',
            borderRadius: 10,
            padding: '8px 10px',
            color: 'var(--muted)',
            font: '500 12px/1.4 var(--sans-font)',
            alignSelf: 'flex-start',
          }}
        >
          {liveStatusText}
        </div>
      ) : null}
      {showPill ? <JumpToLatestPill onClick={scrollToLatest} /> : null}
      {/* 04-02: tool card onClick -> jump-to-slide. */}
    </div>
  );
}
