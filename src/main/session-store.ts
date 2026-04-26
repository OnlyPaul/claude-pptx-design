// src/main/session-store.ts
//
// Slug-keyed registry of every active deck session (D-34, Pitfall #2).
//
// MAX_LIVE_SESSIONS = 1 in v1: a second slug request waits behind the
// SESSION-02 "defer teardown until idle" path - the previous session is
// never killed mid-tool-call. Plan 04's ACP manager fills in the bridge
// field; Plan 07's index.ts wires initSessionStore at boot.

import type { ChildProcess } from 'node:child_process';
import type { SessionActivityState } from './activity-state.js';

/** D-34: hard cap of one concurrent live session in v1. */
export const MAX_LIVE_SESSIONS = 1;

/** D-36: idle TTL in milliseconds - a per-session setTimeout starts on session:released. */
export const SESSION_TTL_MS = 120_000;

/**
 * The data we hold per slug. The `bridge` and `acpSessionId` fields are
 * populated by Plan 04 (acp-manager.ts) once the ACP child has spawned;
 * Phase 2 stub may inspect them for the SC#1/SC#5 verifications.
 */
export interface SessionEntry {
  slug: string;
  activity: SessionActivityState;
  /** ACP child process - populated by acp-manager.ts (Plan 04). Undefined while spawning. */
  child?: ChildProcess;
  /**
   * ACP-issued session UUID from session/new.
   *
   * Fix W8 - typed as `string | null` (NOT optional `string?`) because Plan 04
   * pre-registers the entry with `acpSessionId: null` BEFORE awaiting
   * `session/new`, then patches the value after the response resolves. The
   * pre-registration ensures early notifications (e.g., `available_commands_update`)
   * find a SessionEntry via `getSession(slug)` instead of being dropped.
   */
  acpSessionId: string | null;
  /** TTL timer handle - populated by Plan 04 on session:released; cleared on session:acquired. */
  ttlTimer?: NodeJS.Timeout;
  /** When the session was registered, for diagnostics. */
  createdAt: number;
}

const sessions: Map<string, SessionEntry> = new Map();

/** Idempotent boot hook - Plan 07's index.ts calls this. No-op for now. */
export function initSessionStore(): void {
  // Reserved for future: pre-warm hook, periodic janitor scan, etc.
  // Phase 2 has nothing to initialize besides the static module state.
}

/**
 * Insert or replace a session for the given slug. Plan 04 calls this after
 * `claude-agent-acp` is successfully spawned. If a session already exists
 * for the slug, the caller MUST have torn it down first (this function does
 * not perform teardown - that responsibility belongs to acp-manager).
 */
export function registerSession(entry: SessionEntry): void {
  sessions.set(entry.slug, entry);
}

/** Look up by slug. Returns undefined if absent. */
export function getSession(slug: string): SessionEntry | undefined {
  return sessions.get(slug);
}

/**
 * Remove the entry from the registry. Does NOT kill the child process;
 * the caller is responsible for orchestrating clean shutdown via the
 * activity-state machine. Plan 04 calls this only after the child has
 * exited (or been confirmed killed).
 */
export function releaseSession(slug: string): void {
  sessions.delete(slug);
}

/** Snapshot of all current entries - useful for janitor / diagnostics. */
export function listSessions(): ReadonlyArray<SessionEntry> {
  return Array.from(sessions.values());
}

/** D-34 helper: number of live entries. Plan 04 consults this when a second slug is acquired. */
export function liveSessionCount(): number {
  return sessions.size;
}
