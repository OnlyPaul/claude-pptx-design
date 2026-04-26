// src/main/acp-bridge.ts
//
// NDJSON JSON-RPC bridge for the @agentclientprotocol/claude-agent-acp
// child (D-29, D-30, ACP-01, ACP-06).
//
// - Read: child.stdout -> readline.createInterface({ crlfDelay: Infinity })
//         -> JSON.parse each line; parse failures logged + skipped per D-29.
// - Write: child.stdin.write(JSON.stringify(msg) + '\n').
// - Stderr: 4 KB rolling buffer + log-sink fanout (D-31).
// - Outbound queue: capacity 256 per session; drop OLDEST non-essential
//   (agent_message_chunk / agent_thought_chunk / usage_update) when full;
//   essential frames (tool_call, tool_call_update, stopReason responses)
//   are never dropped before non-essentials.
//
// We never pause child.stdout (Pitfall #3) - backpressure is exclusively
// handled by the outbound queue + the IPC fanout.

import { spawn, type ChildProcess } from 'node:child_process';
import * as readline from 'node:readline';
import { logLine } from './log-sink.js';

/** D-30 cap. */
export const QUEUE_CAPACITY = 256;

export type RpcEnvelope =
  | { jsonrpc: '2.0'; id: string | number | null; method: string; params?: unknown }
  | { jsonrpc: '2.0'; id: string | number | null; result: unknown }
  | {
      jsonrpc: '2.0';
      id: string | number | null;
      error: { code: number; message: string; data?: unknown };
    }
  | { jsonrpc: '2.0'; method: string; params?: unknown };

/** D-30 queue item. essential=true means we drop a non-essential before this one when at cap. */
export interface QueueItem<T> {
  essential: boolean;
  payload: T;
}

/**
 * Bounded queue with drop-oldest-non-essential policy (D-30).
 * push() returns the number of items dropped on this call (0 or 1).
 */
export class BoundedQueue<T> {
  private items: QueueItem<T>[] = [];
  private droppedTotal = 0;

  constructor(private readonly cap: number = QUEUE_CAPACITY) {}

  size(): number {
    return this.items.length;
  }

  push(item: QueueItem<T>): number {
    if (this.items.length < this.cap) {
      this.items.push(item);
      return 0;
    }
    // At capacity: drop oldest non-essential.
    const idx = this.items.findIndex((q) => !q.essential);
    if (idx >= 0) {
      this.items.splice(idx, 1);
    } else {
      // All essential - drop oldest. Rare; loud log expected at the caller.
      this.items.shift();
    }
    this.items.push(item);
    this.droppedTotal++;
    return 1;
  }

  /** Drain into the supplied sender. The queue is emptied. */
  drain(send: (payload: T) => void): void {
    while (this.items.length > 0) {
      const head = this.items.shift();
      if (head) send(head.payload);
    }
  }

  takeAndResetDroppedCounter(): number {
    const n = this.droppedTotal;
    this.droppedTotal = 0;
    return n;
  }
}

export interface AcpBridgeEvents {
  onFrame: (msg: RpcEnvelope) => void;
  /** Called for every stderr write; bridge maintains a 4 KB tail internally. */
  onStderr: (chunk: string) => void;
  onExit: (code: number | null, signal: NodeJS.Signals | null) => void;
  onSpawnError: (err: Error) => void;
}

export interface AcpBridge {
  child: ChildProcess;
  /** Write a JSON-RPC envelope as one NDJSON line. Returns false if stdin is closed. */
  send: (msg: RpcEnvelope) => boolean;
  /** Close child.stdin to request graceful shutdown (Pitfall #3 - preferred over SIGTERM). */
  closeStdin: () => void;
  /** Get the stderr tail captured so far (<= 4 KB). */
  getStderrTail: () => string;
}

/**
 * Spawn the ACP child and wire stdio. Caller owns the BoundedQueue and the
 * activity state - this bridge is pure mechanism.
 */
export function spawnAcpBridge(opts: {
  slug: string;
  binPath: string;
  cwd: string;
  env: NodeJS.ProcessEnv;
  events: AcpBridgeEvents;
}): AcpBridge {
  let child: ChildProcess;
  try {
    child = spawn(opts.binPath, [], {
      cwd: opts.cwd,
      env: opts.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false, // D-33 - never shell:true
      windowsHide: true,
      detached: false,
    });
  } catch (err) {
    opts.events.onSpawnError(err instanceof Error ? err : new Error(String(err)));
    throw err;
  }

  const send = (msg: RpcEnvelope): boolean => {
    if (!child.stdin || child.stdin.destroyed || !child.stdin.writable) return false;
    try {
      return child.stdin.write(`${JSON.stringify(msg)}\n`);
    } catch {
      /* ignore - writing to a closed pipe; caller will see exit shortly */
      return false;
    }
  };

  const closeStdin = (): void => {
    try {
      if (child.stdin && !child.stdin.destroyed) child.stdin.end();
    } catch {
      /* ignore */
    }
  };

  if (child.stdout) {
    const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        const msg = JSON.parse(trimmed) as RpcEnvelope;
        opts.events.onFrame(msg);
      } catch {
        void logLine('WARN', `[acp:${opts.slug}]`, `unparseable line: ${trimmed.slice(0, 200)}`);
      }
    });
  }

  let stderrTail = '';
  const STDERR_CAP = 4 * 1024;
  if (child.stderr) {
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderrTail = (stderrTail + chunk).slice(-STDERR_CAP);
      void logLine('INFO', `[acp:${opts.slug}]`, `stderr: ${chunk.replace(/\n+$/, '')}`);
      opts.events.onStderr(chunk);
    });
  }

  child.on('exit', (code, signal) => opts.events.onExit(code, signal));
  child.on('error', (err) => opts.events.onSpawnError(err));

  return {
    child,
    send,
    closeStdin,
    getStderrTail: () => stderrTail,
  };
}
