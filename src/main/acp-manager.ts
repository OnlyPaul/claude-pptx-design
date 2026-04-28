// src/main/acp-manager.ts
//
// Per-deck ACP child lifecycle owner (D-27..D-33, D-36, ACP-01..ACP-06).
//
// One ACP child per active deck slug; spawned from
// <repoRoot>/node_modules/.bin/claude-agent-acp[.cmd] (D-28); JSON-RPC
// driven; bounded outbound queue (D-30); stderr-classified errors (D-31);
// 1-retry-within-30s crash policy (D-32); never-kill-active-work shutdown
// poller (D-36, SESSION-02).
//
// Public API consumed by Plan 07 wiring:
//   - acquireAcpSession(slug, ipcDeps): start (or warm-reuse) a session
//   - releaseAcpSession(slug): begin TTL countdown; teardown defers to idle
//   - sendPrompt(slug, msg): for IPC send
//   - cancelTurn(slug): send ACP session/cancel for the active turn
//   - killSessionForDebug(slug): for debug kill IPC
//   - shutdownAllAcpSessions(): for app before-quit
//
// Auto-replay deferred: Phase 2 has no deck-context handoff to replay; the
// user re-sends manually after a crash. The D-32 auto-replay hook returns
// in Phase 4 when the OPEN-flow handoff lands. We narrow D-32 to only the
// 1-retry-within-30s respawn (no replay) for Phase 2.

import path from 'node:path';
import { app, type WebContents } from 'electron';
import {
  type AcpBridge,
  BoundedQueue,
  type QueueItem,
  type RpcEnvelope,
  spawnAcpBridge,
} from './acp-bridge.js';
import { detectExportPath } from './export-detector.js';
import {
  createSessionState,
  isIdle,
  noteChunk,
  noteToolCallEnd,
  noteToolCallStart,
  noteTurnEnd,
  transition,
} from './activity-state.js';
import { registerChildProcess } from './child-processes.js';
import { loadConfig } from './config.js';
import { stopWatcher } from './file-watcher.js';
import {
  CHANNELS,
  pushToRenderer,
  type SessionStatusPayload,
} from './ipc.js';
import { logLine } from './log-sink.js';
import {
  MAX_LIVE_SESSIONS,
  SESSION_TTL_MS,
  type SessionEntry,
  getSession,
  liveSessionCount,
  registerSession,
  releaseSession,
} from './session-store.js';

/** D-31 / Pitfall #9 / RESEARCH A1 - spawn watchdog timeout. */
const SPAWN_WATCHDOG_MS = process.platform === 'win32' ? 15_000 : 10_000;

/** D-32 - retry window. */
const RETRY_WINDOW_MS = 30_000;

/** D-31 - auth-not-configured stderr pattern. */
const AUTH_FAIL_PATTERN = /authentication|api[_ ]key|credentials|unauthorized/i;

/** D-30 - non-essential session/update kinds (drop-oldest candidates). */
const NON_ESSENTIAL_KINDS = new Set([
  'agent_message_chunk',
  'agent_thought_chunk',
  'usage_update',
  'user_message_chunk',
]);

/** D-50 - heartbeat WARN threshold. */
const HEARTBEAT_WARN_MS = 30_000;

/** Graceful close grace before SIGTERM escalation. */
const GRACEFUL_CLOSE_MS = 2_000;

/** Repo root absolute path - captured once at module load. */
const REPO_ROOT = path.resolve(process.cwd());

interface PendingRequest {
  resolve: (r: unknown) => void;
  reject: (e: Error) => void;
}

/** JSON-RPC allows string | number ids; ACP may echo a different type than we sent. */
function rpcPendingKey(id: string | number): string {
  return String(id);
}

interface AcpSessionRuntime {
  slug: string;
  bridge: AcpBridge;
  /** ACP-issued sessionId from session/new - null until session/new resolves. */
  acpSessionId: string | null;
  /** Outstanding JSON-RPC requests by normalized id string (see rpcPendingKey). */
  pending: Map<string, PendingRequest>;
  nextId: number;
  /** Outbound chunk queue (main -> renderer). */
  queue: BoundedQueue<unknown>;
  /** Crash timestamps within the retry window. */
  crashTimes: number[];
  /** Heartbeat: last time we observed a session/update notification. */
  lastNotifAt: number;
  heartbeatTimer: NodeJS.Timeout | null;
  /**
   * Captured at acquire-time (Fix B1): module-scope helpers read this from
   * `rt` instead of receiving it as an external runtime closure.
   */
  getMainWebContents: () => WebContents | null;
}

const runtimes: Map<string, AcpSessionRuntime> = new Map();
const crashTimesBySlug: Map<string, number[]> = new Map();
const terminalFailureSlugs: Set<string> = new Set();
const lastEmittedBySlug = new Map<
  string,
  {
    code: 'auth-not-configured' | 'spawn-failed' | 'crash' | 'timeout' | 'crash-loop';
    ts: number;
  }
>();
const loggedDeferralBySlug = new Set<string>();
const ERROR_DEDUP_WINDOW_MS = 250;

function getMainWebContentsForSlug(slug: string): () => WebContents | null {
  return runtimes.get(slug)?.getMainWebContents ?? (() => null);
}

/**
 * Acquire (or warm-reuse) an ACP session for the given slug. Returns
 * `{ ok: true }` on success or `{ ok: false, reason }` if blocked by
 * MAX_LIVE_SESSIONS=1.
 */
export async function acquireAcpSession(
  slug: string,
  getMainWebContents: () => WebContents | null,
): Promise<{ ok: boolean; reason?: string }> {
  if (!isValidSlug(slug)) return { ok: false, reason: 'invalid-slug' };

  const existing = getSession(slug);
  if (existing) {
    const current = existing.activity.state;
    const REUSABLE_STATES = ['IDLE', 'STREAMING', 'TOOL_PENDING', 'TTL_PENDING'] as const;
    type ReusableState = (typeof REUSABLE_STATES)[number];

    if (!REUSABLE_STATES.includes(current as ReusableState)) {
      releaseSession(slug);
      runtimes.delete(slug);
      void logLine(
        'WARN',
        `[acp:${slug}]`,
        `acquire blocked - existing state=${current} (shutting-down)`,
      );
      return { ok: false, reason: 'shutting-down' };
    }

    if (current === 'TTL_PENDING') {
      if (existing.ttlTimer) {
        clearTimeout(existing.ttlTimer);
        delete existing.ttlTimer;
      }
      const previousState = existing.activity.state;
      transition(existing.activity, 'IDLE');
      if (previousState !== existing.activity.state) {
        const payload: SessionStatusPayload = { slug, state: existing.activity.state };
        pushToRenderer(CHANNELS.sessionStatus, payload, getMainWebContents);
        void logLine(
          'INFO',
          `[acp:${slug}]`,
          `session:status emitted state=${existing.activity.state}`,
        );
      }
    }

    void logLine('INFO', `[acp:${slug}]`, `warm-session reuse from state=${current}`);
    return { ok: true };
  }

  if (liveSessionCount() >= MAX_LIVE_SESSIONS) {
    void logLine(
      'WARN',
      `[acp:${slug}]`,
      `acquire blocked - ${liveSessionCount()} live session(s)`,
    );
    return { ok: false, reason: 'busy' };
  }

  try {
    await spawnAndInitialize(slug, getMainWebContents);
    return { ok: true };
  } catch (err) {
    void logLine('ERROR', `[acp:${slug}]`, `acquire failed: ${String(err)}`);
    return { ok: false, reason: 'spawn-failed' };
  }
}

/**
 * OPEN-01 helper for open-existing flow.
 * Always tears down any existing runtime/session for the slug before spawning
 * a brand-new ACP session, regardless of reusable warm states.
 */
export async function acquireFreshSessionForOpen(
  slug: string,
  getMainWebContents: () => WebContents | null,
): Promise<{ ok: boolean; reason?: string }> {
  if (!isValidSlug(slug)) return { ok: false, reason: 'invalid-slug' };

  const existing = getSession(slug);
  if (existing) {
    await forceTeardownSessionForOpen(slug, getMainWebContents);
  }

  if (liveSessionCount() >= MAX_LIVE_SESSIONS) {
    void logLine(
      'WARN',
      `[acp:${slug}]`,
      `fresh acquire blocked - ${liveSessionCount()} live session(s)`,
    );
    return { ok: false, reason: 'busy' };
  }

  try {
    await spawnAndInitialize(slug, getMainWebContents);
    return { ok: true };
  } catch (err) {
    void logLine('ERROR', `[acp:${slug}]`, `fresh acquire failed: ${String(err)}`);
    return { ok: false, reason: 'spawn-failed' };
  }
}

/**
 * Begin TTL countdown. The session is NOT killed - the TTL timer flips
 * `wantsShutdown=true` and the shutdown poller waits for `isIdle()`.
 */
export function releaseAcpSession(slug: string): { ok: boolean } {
  const entry = getSession(slug);
  if (!entry) return { ok: false };
  if (entry.ttlTimer) clearTimeout(entry.ttlTimer);
  entry.ttlTimer = setTimeout(() => {
    void onTtlExpired(slug);
  }, SESSION_TTL_MS);
  const previousState = entry.activity.state;
  transition(entry.activity, 'TTL_PENDING');
  if (previousState !== entry.activity.state) {
    const payload: SessionStatusPayload = { slug, state: entry.activity.state };
    pushToRenderer(CHANNELS.sessionStatus, payload, getMainWebContentsForSlug(slug));
    void logLine('INFO', `[acp:${slug}]`, `session:status emitted state=${entry.activity.state}`);
  }
  void logLine('INFO', `[acp:${slug}]`, `release - TTL ${SESSION_TTL_MS}ms started`);
  return { ok: true };
}

/**
 * IPC send handler - send a string message as `session/prompt`.
 * Returns `{ ok }`; streamed chunks fan out to the renderer via IPC events.
 */
export async function sendPrompt(slug: string, msg: string): Promise<{ ok: boolean }> {
  const rt = runtimes.get(slug);
  const entry = getSession(slug);
  if (!rt || !entry || !rt.acpSessionId) {
    void logLine('WARN', `[acp:${slug}]`, 'sendPrompt with no live session');
    return { ok: false };
  }

  const previousState = entry.activity.state;
  noteChunk(entry.activity);
  if (previousState !== entry.activity.state) {
    const payload: SessionStatusPayload = { slug, state: entry.activity.state };
    pushToRenderer(CHANNELS.sessionStatus, payload, rt.getMainWebContents);
    void logLine('INFO', `[acp:${slug}]`, `session:status emitted state=${entry.activity.state}`);
  }

  // Do not block IPC on turn completion. `session/prompt` resolves only after
  // stream end, so waiting here can make the composer feel frozen.
  void request<{ stopReason: string; usage?: unknown }>(rt, 'session/prompt', {
    sessionId: rt.acpSessionId,
    prompt: [{ type: 'text', text: msg }],
    messageId: `msg-${Date.now()}`,
  })
    .then((res) => {
      const turnEndPreviousState = entry.activity.state;
      noteTurnEnd(entry.activity);
      if (turnEndPreviousState !== entry.activity.state) {
        const payload: SessionStatusPayload = { slug, state: entry.activity.state };
        pushToRenderer(CHANNELS.sessionStatus, payload, rt.getMainWebContents);
        void logLine(
          'INFO',
          `[acp:${slug}]`,
          `session:status emitted state=${entry.activity.state}`,
        );
      }
      enqueueChunk(rt, true, { slug, kind: 'stream-end', data: res });
      flushQueue(rt, entry, rt.getMainWebContents);
    })
    .catch((err) => {
      void logLine('ERROR', `[acp:${slug}]`, `session/prompt failed: ${String(err)}`);
      const turnEndPreviousState = entry.activity.state;
      noteTurnEnd(entry.activity);
      if (turnEndPreviousState !== entry.activity.state) {
        const payload: SessionStatusPayload = { slug, state: entry.activity.state };
        pushToRenderer(CHANNELS.sessionStatus, payload, rt.getMainWebContents);
        void logLine(
          'INFO',
          `[acp:${slug}]`,
          `session:status emitted state=${entry.activity.state}`,
        );
      }
    });

  return { ok: true };
}

/** Send ACP `session/cancel` for the active turn without mutating transcript state. */
export async function cancelTurn(slug: string): Promise<{ ok: boolean }> {
  const rt = runtimes.get(slug);
  if (!rt?.acpSessionId) return { ok: false };
  rt.bridge.send({
    jsonrpc: '2.0',
    method: 'session/cancel',
    params: { sessionId: rt.acpSessionId },
  } as RpcEnvelope);
  return { ok: true };
}

/**
 * Debug-only force kill. This is for SC#2 verification; production teardown
 * uses releaseAcpSession + the idle-aware TTL poller.
 */
export function killSessionForDebug(slug: string): { ok: boolean } {
  const rt = runtimes.get(slug);
  if (!rt) return { ok: false };
  void logLine('WARN', `[acp:${slug}]`, 'killSessionForDebug invoked');
  try {
    rt.bridge.child.kill('SIGKILL');
  } catch {
    /* ignore */
  }
  return { ok: true };
}

/**
 * App before-quit graceful path. Closes stdin on every live session;
 * Phase 1's terminateRegisteredChildren provides fallback termination.
 */
export function shutdownAllAcpSessions(): void {
  for (const rt of runtimes.values()) {
    rt.bridge.closeStdin();
  }
}

function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,127}$/.test(slug);
}

async function spawnAndInitialize(
  slug: string,
  getMainWebContents: () => WebContents | null,
): Promise<void> {
  const binPath = resolveAcpBinPath();
  const env = buildAcpChildEnv();
  const activity = createSessionState(slug);
  const queue = new BoundedQueue<unknown>();
  const pending = new Map<string, PendingRequest>();
  let rt: AcpSessionRuntime | undefined;
  let settled = false;

  const watchdog = setTimeout(() => {
    if (settled) return;
    settled = true;
    const tail = rt?.bridge.getStderrTail() ?? '';
    classifyAndEmitError(slug, getMainWebContents, tail, null, 'timeout');
    terminalFailureSlugs.add(slug);
    if (rt) rejectPending(rt, new Error('acp spawn watchdog timeout'));
    try {
      rt?.bridge.child.kill('SIGKILL');
    } catch {
      /* ignore */
    }
  }, SPAWN_WATCHDOG_MS);

  let bridge: AcpBridge;
  try {
    bridge = spawnAcpBridge({
      slug,
      binPath,
      cwd: REPO_ROOT,
      env,
      events: {
        onFrame: (frame) => {
          if (rt) handleFrame(rt, frame);
        },
        onStderr: () => {
          /* tail kept inside the bridge; classifier reads via getStderrTail() */
        },
        onExit: (code, signal) => {
          if (!settled) {
            settled = true;
            clearTimeout(watchdog);
          }
          if (rt) handleExit(rt, code, signal);
        },
        onSpawnError: (err) => {
          void logLine('ERROR', `[acp:${slug}]`, `spawn error: ${String(err)}`);
          if (!settled) {
            settled = true;
            clearTimeout(watchdog);
          }
          if (rt) {
            rejectPending(rt, err);
            classifyAndEmitError(
              slug,
              getMainWebContents,
              rt.bridge.getStderrTail(),
              null,
              'spawn-failed',
            );
            terminalFailureSlugs.add(slug);
          }
        },
      },
    });
  } catch (err) {
    clearTimeout(watchdog);
    classifyAndEmitError(slug, getMainWebContents, '', null, 'spawn-failed');
    throw err;
  }

  rt = {
    slug,
    bridge,
    acpSessionId: null,
    pending,
    nextId: 1,
    queue,
    crashTimes: crashTimesBySlug.get(slug) ?? [],
    lastNotifAt: Date.now(),
    heartbeatTimer: null,
    getMainWebContents,
  };
  runtimes.set(slug, rt);

  registerChildProcess(bridge.child);

  const entry: SessionEntry = {
    slug,
    activity,
    child: bridge.child,
    acpSessionId: null,
    createdAt: Date.now(),
  };
  registerSession(entry);
  {
    const payload: SessionStatusPayload = { slug, state: activity.state };
    pushToRenderer(CHANNELS.sessionStatus, payload, getMainWebContents);
    void logLine('INFO', `[acp:${slug}]`, `session:status emitted state=${activity.state}`);
  }

  void logLine('INFO', `[acp:${slug}]`, `spawned bin=${binPath} cwd=${REPO_ROOT}`);
  await request(rt, 'initialize', {
    protocolVersion: 1,
    clientCapabilities: {
      fs: { readTextFile: false, writeTextFile: false },
      terminal: false,
    },
    clientInfo: { name: 'claude-pptx-design', version: '0.1.0' },
  });

  if (!settled) {
    settled = true;
    clearTimeout(watchdog);
  }

  const newRes = await request<{ sessionId: string }>(rt, 'session/new', {
    cwd: REPO_ROOT,
    mcpServers: [],
    additionalDirectories: [],
  });
  rt.acpSessionId = newRes.sessionId;
  entry.acpSessionId = newRes.sessionId;
  const previousState = activity.state;
  transition(activity, 'IDLE');
  if (previousState !== activity.state) {
    const payload: SessionStatusPayload = { slug, state: activity.state };
    pushToRenderer(CHANNELS.sessionStatus, payload, getMainWebContents);
    void logLine('INFO', `[acp:${slug}]`, `session:status emitted state=${activity.state}`);
  }

  rt.heartbeatTimer = setInterval(() => {
    if (activity.state === 'STREAMING' && Date.now() - rt.lastNotifAt > HEARTBEAT_WARN_MS) {
      void logLine(
        'WARN',
        `[acp:${slug}]`,
        `heartbeat - no chunk in ${HEARTBEAT_WARN_MS}ms while STREAMING`,
      );
    }
  }, HEARTBEAT_WARN_MS);

  void logLine('INFO', `[acp:${slug}]`, `session/new ok sessionId=${newRes.sessionId}`);
}

function handleFrame(rt: AcpSessionRuntime, frame: RpcEnvelope): void {
  rt.lastNotifAt = Date.now();
  const entry = getSession(rt.slug);
  if (!entry) return;

  if ('id' in frame && frame.id !== null && ('result' in frame || 'error' in frame)) {
    const key = rpcPendingKey(frame.id as string | number);
    const p = rt.pending.get(key);
    if (!p) {
      void logLine(
        'WARN',
        `[acp:${rt.slug}]`,
        `json-rpc response id=${String(frame.id)} — no matching pending request`,
      );
      return;
    }
    rt.pending.delete(key);
    if ('error' in frame) {
      p.reject(Object.assign(new Error(frame.error.message), { code: frame.error.code }));
    } else {
      p.resolve(frame.result);
    }
    return;
  }

  if ('method' in frame && !('id' in frame)) {
    if (frame.method === 'session/update') {
      const update = (frame.params as { update?: { sessionUpdate?: string } } | undefined)?.update;
      const kind = update?.sessionUpdate ?? 'unknown';
      const essential = !NON_ESSENTIAL_KINDS.has(kind);

      if (kind === 'tool_call') {
        const id = (update as unknown as { toolCallId?: string })?.toolCallId ?? `t-${Date.now()}`;
        const previousState = entry.activity.state;
        noteToolCallStart(entry.activity, id);
        if (previousState !== entry.activity.state) {
          const payload: SessionStatusPayload = { slug: rt.slug, state: entry.activity.state };
          pushToRenderer(CHANNELS.sessionStatus, payload, rt.getMainWebContents);
          void logLine(
            'INFO',
            `[acp:${rt.slug}]`,
            `session:status emitted state=${entry.activity.state}`,
          );
        }
      } else if (kind === 'tool_call_update') {
        const status = (update as unknown as { status?: string })?.status;
        if (status === 'completed' || status === 'failed' || status === 'cancelled') {
          const id = (update as unknown as { toolCallId?: string })?.toolCallId ?? '';
          const previousState = entry.activity.state;
          noteToolCallEnd(entry.activity, id);
          if (previousState !== entry.activity.state) {
            const payload: SessionStatusPayload = { slug: rt.slug, state: entry.activity.state };
            pushToRenderer(CHANNELS.sessionStatus, payload, rt.getMainWebContents);
            void logLine(
              'INFO',
              `[acp:${rt.slug}]`,
              `session:status emitted state=${entry.activity.state}`,
            );
          }
        }
        // 04-05 (D-120) — tap completed tool results for `.pptx` paths.
        // Reuses the existing pushToRenderer fan-out (PATTERNS.md: "tap the
        // existing event emitter; do not re-plumb"). Tier-1 detection only —
        // we run the detector exclusively on `status === 'completed'`.
        if (status === 'completed') {
          const u = update as unknown as {
            rawOutput?: unknown;
            content?: unknown;
          };
          const absPath = detectExportPath({ rawOutput: u?.rawOutput, content: u?.content });
          if (absPath) {
            pushToRenderer(
              CHANNELS.exportDetected,
              { slug: rt.slug, absPath },
              rt.getMainWebContents,
            );
            void logLine('INFO', `[acp:${rt.slug}]`, `export:detected absPath=${absPath}`);
          }
        }
      } else {
        const previousState = entry.activity.state;
        noteChunk(entry.activity);
        if (previousState !== entry.activity.state) {
          const payload: SessionStatusPayload = { slug: rt.slug, state: entry.activity.state };
          pushToRenderer(CHANNELS.sessionStatus, payload, rt.getMainWebContents);
          void logLine(
            'INFO',
            `[acp:${rt.slug}]`,
            `session:status emitted state=${entry.activity.state}`,
          );
        }
      }

      enqueueChunk(rt, essential, { slug: rt.slug, kind, data: update });
      flushQueue(rt, entry, rt.getMainWebContents);
    }
    return;
  }

  if ('method' in frame && 'id' in frame) {
    const id = frame.id as number | string;
    if (frame.method === 'session/request_permission') {
      rt.bridge.send({ jsonrpc: '2.0', id, result: { outcome: { outcome: 'cancelled' } } });
      void logLine('INFO', `[acp:${rt.slug}]`, 'auto-cancelled permission request (Phase 2 stub)');
      return;
    }

    rt.bridge.send({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: 'Method not found' },
    });
  }
}

function enqueueChunk(rt: AcpSessionRuntime, essential: boolean, payload: unknown): void {
  const dropped = rt.queue.push({ essential, payload } as QueueItem<unknown>);
  if (dropped > 0) {
    void logLine(
      'WARN',
      `[acp:${rt.slug}]`,
      `dropped_chunks=${rt.queue.takeAndResetDroppedCounter()} (queue cap=256)`,
    );
  }
}

function flushQueue(
  rt: AcpSessionRuntime,
  _entry: SessionEntry,
  getMainWebContents: () => WebContents | null,
): void {
  rt.queue.drain((payload) => {
    pushToRenderer(CHANNELS.acpChunk, payload, getMainWebContents);
  });
}

function request<T>(rt: AcpSessionRuntime, method: string, params: unknown): Promise<T> {
  const id = rt.nextId++;
  const key = rpcPendingKey(id);
  return new Promise<T>((resolve, reject) => {
    rt.pending.set(key, {
      resolve: resolve as (r: unknown) => void,
      reject,
    });
    const ok = rt.bridge.send({ jsonrpc: '2.0', id, method, params });
    if (!ok) {
      rt.pending.delete(key);
      reject(new Error('acp-bridge: stdin not writable'));
    }
  });
}

function rejectPending(rt: AcpSessionRuntime, err: Error): void {
  for (const pending of rt.pending.values()) {
    pending.reject(err);
  }
  rt.pending.clear();
}

function handleExit(
  rt: AcpSessionRuntime,
  code: number | null,
  signal: NodeJS.Signals | null,
): void {
  void logLine('INFO', `[acp:${rt.slug}]`, `child exit code=${code} signal=${signal}`);
  if (rt.heartbeatTimer) clearInterval(rt.heartbeatTimer);
  rejectPending(rt, new Error(`acp child exited code=${code} signal=${signal}`));

  const entry = getSession(rt.slug);
  const wasGracefulRequest = entry?.activity.wantsShutdown === true;
  if (entry?.activity.state === 'SHUTTING_DOWN') {
    const previousState = entry.activity.state;
    transition(entry.activity, 'KILLED');
    if (previousState !== entry.activity.state) {
      const payload: SessionStatusPayload = { slug: rt.slug, state: entry.activity.state };
      pushToRenderer(CHANNELS.sessionStatus, payload, rt.getMainWebContents);
      void logLine('INFO', `[acp:${rt.slug}]`, `session:status emitted state=${entry.activity.state}`);
    }
  }

  const tail = rt.bridge.getStderrTail();
  const getMainWebContents = rt.getMainWebContents;

  if (terminalFailureSlugs.delete(rt.slug)) {
    runtimes.delete(rt.slug);
    releaseSession(rt.slug);
    return;
  }

  if (AUTH_FAIL_PATTERN.test(tail)) {
    if (entry) {
      const payload: SessionStatusPayload = { slug: rt.slug, state: 'KILLED' };
      pushToRenderer(CHANNELS.sessionStatus, payload, getMainWebContents);
      void logLine('INFO', `[acp:${rt.slug}]`, 'session:status emitted state=KILLED');
    }
    classifyAndEmitError(rt.slug, getMainWebContents, tail, code, 'auth-not-configured');
    runtimes.delete(rt.slug);
    crashTimesBySlug.delete(rt.slug);
    releaseSession(rt.slug);
    return;
  }

  if (wasGracefulRequest) {
    runtimes.delete(rt.slug);
    crashTimesBySlug.delete(rt.slug);
    releaseSession(rt.slug);
    return;
  }

  const recent = (crashTimesBySlug.get(rt.slug) ?? []).filter(
    (t) => Date.now() - t < RETRY_WINDOW_MS,
  );
  recent.push(Date.now());
  crashTimesBySlug.set(rt.slug, recent);
  rt.crashTimes = recent;

  if (rt.crashTimes.length >= 2) {
    if (entry) {
      const payload: SessionStatusPayload = { slug: rt.slug, state: 'KILLED' };
      pushToRenderer(CHANNELS.sessionStatus, payload, getMainWebContents);
      void logLine('INFO', `[acp:${rt.slug}]`, 'session:status emitted state=KILLED');
    }
    classifyAndEmitError(rt.slug, getMainWebContents, tail, code, 'crash-loop');
    runtimes.delete(rt.slug);
    releaseSession(rt.slug);
    return;
  }

  if (entry) {
    const payload: SessionStatusPayload = { slug: rt.slug, state: 'KILLED' };
    pushToRenderer(CHANNELS.sessionStatus, payload, getMainWebContents);
    void logLine('INFO', `[acp:${rt.slug}]`, 'session:status emitted state=KILLED');
  }
  pushToRenderer(
    CHANNELS.acpCrash,
    { slug: rt.slug, attempt: 1, willRetry: true },
    getMainWebContents,
  );
  void logLine('WARN', `[acp:${rt.slug}]`, 'crash detected - respawning (1 of 1, no auto-replay)');
  runtimes.delete(rt.slug);
  releaseSession(rt.slug);
  void spawnAndInitialize(rt.slug, getMainWebContents).catch((err) => {
    void logLine('ERROR', `[acp:${rt.slug}]`, `respawn failed: ${String(err)}`);
    classifyAndEmitError(rt.slug, getMainWebContents, '', null, 'spawn-failed');
  });
}

function classifyAndEmitError(
  slug: string,
  getMainWebContents: () => WebContents | null,
  stderrTail: string,
  exitCode: number | null,
  code: 'auth-not-configured' | 'spawn-failed' | 'crash' | 'timeout' | 'crash-loop',
): void {
  const now = Date.now();
  const last = lastEmittedBySlug.get(slug);
  if (last && now - last.ts < ERROR_DEDUP_WINDOW_MS) {
    if (last.code === code) return;
    // DEF-01: crash-loop and spawn-failed can be emitted for the same root cause
    // when kill-and-respawn races. Collapse the pair inside the dedup window.
    const related =
      (last.code === 'crash-loop' && code === 'spawn-failed') ||
      (last.code === 'spawn-failed' && code === 'crash-loop');
    if (related) return;
  }
  lastEmittedBySlug.set(slug, { code, ts: now });
  pushToRenderer(
    CHANNELS.acpError,
    { slug, code, stderrTail: stderrTail.slice(-1024), exitCode },
    getMainWebContents,
  );
  void logLine('ERROR', `[acp:${slug}]`, `acp:error code=${code} exitCode=${exitCode}`);
}

async function onTtlExpired(slug: string): Promise<void> {
  const entry = getSession(slug);
  if (!entry) return;
  entry.activity.wantsShutdown = true;

  const POLL_MS = 250;
  const poll = async (): Promise<void> => {
    const e = getSession(slug);
    if (!e) return;
    if (!isIdle(e.activity)) {
      if (!loggedDeferralBySlug.has(slug)) {
        const activeToolCallId = e.activity.pendingToolCalls.values().next().value ?? 'unknown';
        void logLine(
          'INFO',
          `[acp:${slug}]`,
          `teardown deferred - tool call in flight (state=${e.activity.state}, activeToolCallId=${activeToolCallId})`,
        );
        loggedDeferralBySlug.add(slug);
      }
      setTimeout(() => void poll(), POLL_MS);
      return;
    }
    loggedDeferralBySlug.delete(slug);

    const previousState = e.activity.state;
    transition(e.activity, 'SHUTTING_DOWN');
    if (previousState !== e.activity.state) {
      const payload: SessionStatusPayload = { slug, state: e.activity.state };
      pushToRenderer(CHANNELS.sessionStatus, payload, getMainWebContentsForSlug(slug));
      void logLine('INFO', `[acp:${slug}]`, `session:status emitted state=${e.activity.state}`);
    }
    const rt = runtimes.get(slug);
    if (!rt) {
      await stopWatcher(slug);
      releaseSession(slug);
      return;
    }

    await cancelTurn(slug);
    rt.bridge.closeStdin();
    await stopWatcher(slug);
    setTimeout(() => {
      try {
        if (rt.bridge.child.exitCode === null && rt.bridge.child.signalCode === null) {
          rt.bridge.child.kill('SIGTERM');
        }
      } catch {
        /* ignore */
      }
    }, GRACEFUL_CLOSE_MS);
  };

  await poll();
}

async function forceTeardownSessionForOpen(
  slug: string,
  getMainWebContents: () => WebContents | null,
): Promise<void> {
  const entry = getSession(slug);
  if (!entry) return;

  if (entry.ttlTimer) {
    clearTimeout(entry.ttlTimer);
    delete entry.ttlTimer;
  }

  entry.activity.wantsShutdown = true;
  const previousState = entry.activity.state;
  transition(entry.activity, 'SHUTTING_DOWN');
  if (previousState !== entry.activity.state) {
    const payload: SessionStatusPayload = { slug, state: entry.activity.state };
    pushToRenderer(CHANNELS.sessionStatus, payload, getMainWebContents);
    void logLine('INFO', `[acp:${slug}]`, `session:status emitted state=${entry.activity.state}`);
  }

  const rt = runtimes.get(slug);
  if (rt) {
    if (rt.heartbeatTimer) clearInterval(rt.heartbeatTimer);
    // OPEN-01: mark this slug as an intentional terminal teardown *before*
    // sending kill signals so late child exits cannot be classified as crashes.
    terminalFailureSlugs.add(slug);
    await cancelTurn(slug);
    rt.bridge.closeStdin();

    await new Promise((resolve) => setTimeout(resolve, GRACEFUL_CLOSE_MS));
    try {
      if (rt.bridge.child.exitCode === null && rt.bridge.child.signalCode === null) {
        rt.bridge.child.kill('SIGTERM');
      }
    } catch {
      /* ignore */
    }

    await new Promise((resolve) => setTimeout(resolve, 300));
    try {
      if (rt.bridge.child.exitCode === null && rt.bridge.child.signalCode === null) {
        rt.bridge.child.kill('SIGKILL');
      }
    } catch {
      /* ignore */
    }

    rejectPending(rt, new Error('forced teardown for open-existing'));

    // Give handleExit a chance to own the canonical cleanup path.
    const waitUntil = Date.now() + 2_500;
    while (runtimes.has(slug) && Date.now() < waitUntil) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  await stopWatcher(slug);

  // Fallback cleanup only when exit has already been observed.
  // If the child is still terminating, keep terminalFailureSlugs set so a
  // late handleExit cannot trigger crash/respawn logic.
  const rtAfterTeardown = runtimes.get(slug);
  if (
    !rtAfterTeardown ||
    rtAfterTeardown.bridge.child.exitCode !== null ||
    rtAfterTeardown.bridge.child.signalCode !== null
  ) {
    runtimes.delete(slug);
    releaseSession(slug);
    crashTimesBySlug.delete(slug);
    terminalFailureSlugs.delete(slug);
  }

  loggedDeferralBySlug.delete(slug);

  pushToRenderer(CHANNELS.sessionStatus, { slug, state: 'KILLED' }, getMainWebContents);
  void logLine('INFO', `[acp:${slug}]`, 'forced fresh-session teardown complete');
}

function buildAcpChildEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  try {
    const cfg = loadConfig(app.getPath('userData'));
    if (cfg?.paths) {
      const dirs = [
        cfg.paths.uv,
        cfg.paths.node,
        cfg.paths.pnpm,
        cfg.paths.python3,
        cfg.paths.claude,
      ]
        .filter((p): p is string => typeof p === 'string' && p.length > 0)
        .map((p) => path.dirname(p));
      const sep = process.platform === 'win32' ? ';' : ':';
      const augmented =
        [...new Set(dirs)].join(sep) + (dirs.length > 0 ? sep : '') + (process.env.PATH ?? '');
      env.PATH = augmented;
    }
  } catch {
    /* ignore - best effort; agent may still find tools via system PATH */
  }
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
}

function resolveAcpBinPath(): string {
  const exe = process.platform === 'win32' ? 'claude-agent-acp.cmd' : 'claude-agent-acp';
  return path.join(REPO_ROOT, 'node_modules', '.bin', exe);
}
