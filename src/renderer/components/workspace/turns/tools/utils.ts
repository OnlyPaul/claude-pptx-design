import type { ToolStatus, Turn } from '../types';

type ToolTurn = Extract<Turn, { kind: 'tool' }>;

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function textFrom(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((item) => textFrom(item)).filter(Boolean).join('\n');
  const record = asRecord(value);
  if (!record) return '';
  const preferred = record.content ?? record.text ?? record.output ?? record.stdout ?? record.stderr;
  if (preferred !== undefined) return textFrom(preferred);
  return JSON.stringify(value, null, 2);
}

export function primaryArg(turn: ToolTurn, keys: string[] = []): string {
  const input = asRecord(turn.rawInput);
  if (!input) return textFrom(turn.rawInput).split('\n')[0] || turn.title;
  for (const key of keys) {
    const value = input[key];
    if (typeof value === 'string' && value.trim()) return value;
  }
  const firstString = Object.values(input).find((value) => typeof value === 'string' && value.trim());
  return typeof firstString === 'string' ? firstString : turn.title;
}

export function contentByType(turn: ToolTurn, type: string): string {
  const match = turn.content?.find((item) => asRecord(item)?.type === type);
  return textFrom(asRecord(match)?.content ?? asRecord(match)?.text ?? match);
}

export function firstLines(value: string, count: number): string {
  return value.split('\n').slice(0, count).join('\n');
}

export function statusTone(status: ToolStatus): { label: string; color: string } {
  if (status === 'completed') return { label: '✓ Done', color: 'var(--ok)' };
  if (status === 'failed') return { label: 'Failed', color: 'var(--err)' };
  if (status === 'cancelled') return { label: 'Stopped', color: 'var(--muted)' };
  if (status === 'in_progress') return { label: 'Running', color: 'var(--accent-deep)' };
  return { label: 'Pending', color: 'var(--muted)' };
}

export function resultList(turn: ToolTurn): string[] {
  const raw = textFrom(turn.rawOutput || turn.content || turn.locations);
  return raw.split('\n').filter((line) => line.trim());
}
