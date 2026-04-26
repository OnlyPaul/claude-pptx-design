// src/main/activity-state.ts
//
// Per-session activity state machine (D-35).
//
// Linear-ish state graph that gates the SESSION-02 "never kill active work"
// invariant. The single predicate isIdle() is the source of truth every
// destructive action consults before proceeding (TTL teardown, force-kill
// debug IPC, app before-quit).
//
// Pure logic - no side effects beyond the WARN-on-invalid-transition log.

import { logLine } from './log-sink.js';

/** All states D-35 enumerates. */
export type ActivityStateName =
  | 'SPAWNING'
  | 'IDLE'
  | 'STREAMING'
  | 'TOOL_PENDING'
  | 'TTL_PENDING'
  | 'SHUTTING_DOWN'
  | 'KILLED';

/** Valid forward transitions per D-35 (RESEARCH.md "Pattern 1"). */
const VALID_TRANSITIONS: Record<ActivityStateName, readonly ActivityStateName[]> = {
  SPAWNING: ['IDLE', 'KILLED'],
  IDLE: ['STREAMING', 'TTL_PENDING', 'SHUTTING_DOWN'],
  STREAMING: ['TOOL_PENDING', 'IDLE'],
  TOOL_PENDING: ['STREAMING', 'IDLE'],
  TTL_PENDING: ['IDLE', 'SHUTTING_DOWN'],
  SHUTTING_DOWN: ['KILLED'],
  KILLED: [],
};

/** D-35: idle quiet-window in milliseconds. */
export const IDLE_QUIET_WINDOW_MS = 250;

/**
 * Per-session live state. Mutated in-place by the manager; field-level
 * mutation lets callers track pendingToolCalls.size without rebuilding
 * the whole object.
 */
export interface SessionActivityState {
  slug: string;
  state: ActivityStateName;
  /** Tool-call IDs the agent has begun but not yet returned a result for. */
  pendingToolCalls: Set<string>;
  /** Epoch ms of the most recent inbound stream chunk (any kind). */
  lastChunkAt: number;
  /** Set true by TTL timer or by app before-quit; consulted by the shutdown poller. */
  wantsShutdown: boolean;
}

/** Allocate a fresh state for a brand-new session. */
export function createSessionState(slug: string): SessionActivityState {
  return {
    slug,
    state: 'SPAWNING',
    pendingToolCalls: new Set(),
    lastChunkAt: 0,
    wantsShutdown: false,
  };
}

/**
 * Attempt to transition to a new state. Returns true on success, false
 * on invalid transition (in which case the state is unchanged and a WARN
 * line is logged via the sink - D-35 mandate that we log rather than throw).
 */
export function transition(s: SessionActivityState, to: ActivityStateName): boolean {
  if (s.state === to) return true; // idempotent - no-op, no log
  const allowed = VALID_TRANSITIONS[s.state];
  if (!allowed.includes(to)) {
    void logLine('WARN', `[acp:${s.slug}]`, `invalid state transition: ${s.state} -> ${to} (rejected)`);
    return false;
  }
  s.state = to;
  return true;
}

/**
 * Mark that a stream chunk just arrived. Updates lastChunkAt; transitions
 * SPAWNING -> IDLE -> STREAMING as appropriate. Idempotent on a STREAMING state.
 */
export function noteChunk(s: SessionActivityState): void {
  s.lastChunkAt = Date.now();
  if (s.state === 'SPAWNING' || s.state === 'IDLE') {
    transition(s, s.state === 'SPAWNING' ? 'IDLE' : 'STREAMING');
    if (s.state === 'IDLE') transition(s, 'STREAMING');
  }
  // STREAMING / TOOL_PENDING stay where they are.
}

/**
 * Begin tracking a tool call. Transitions STREAMING -> TOOL_PENDING the
 * first time we see one within a turn.
 */
export function noteToolCallStart(s: SessionActivityState, toolCallId: string): void {
  s.pendingToolCalls.add(toolCallId);
  if (s.state === 'STREAMING') transition(s, 'TOOL_PENDING');
}

/**
 * Mark a tool call complete. If pendingToolCalls becomes empty AND we are
 * in TOOL_PENDING, transition back to STREAMING (the agent typically
 * resumes streaming text after a tool call).
 */
export function noteToolCallEnd(s: SessionActivityState, toolCallId: string): void {
  s.pendingToolCalls.delete(toolCallId);
  if (s.pendingToolCalls.size === 0 && s.state === 'TOOL_PENDING') {
    transition(s, 'STREAMING');
  }
}

/**
 * Mark a turn complete (session/prompt response with stopReason arrived).
 * Transitions STREAMING/TOOL_PENDING -> IDLE.
 */
export function noteTurnEnd(s: SessionActivityState): void {
  if (s.state === 'STREAMING' || s.state === 'TOOL_PENDING') {
    transition(s, 'IDLE');
  }
}

/**
 * D-35 isIdle() - the SINGLE predicate every destructive action consults.
 * Returns true iff state is IDLE AND no pending tool calls AND no stream
 * chunk in the last 250 ms (the quiet window prevents racing the
 * mid-stream-pause case).
 */
export function isIdle(s: SessionActivityState): boolean {
  return (
    s.state === 'IDLE' &&
    s.pendingToolCalls.size === 0 &&
    Date.now() - s.lastChunkAt > IDLE_QUIET_WINDOW_MS
  );
}

/** Test/diagnostics helper: a typed enumeration of states reachable from `from`. */
export function reachableFrom(from: ActivityStateName): readonly ActivityStateName[] {
  return VALID_TRANSITIONS[from];
}
