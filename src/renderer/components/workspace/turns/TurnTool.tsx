import type { ComponentType, KeyboardEvent, ReactElement } from 'react';
import BashCard from './tools/BashCard';
import EditCard from './tools/EditCard';
import GenericCard from './tools/GenericCard';
import GlobCard from './tools/GlobCard';
import GrepCard from './tools/GrepCard';
import ReadCard from './tools/ReadCard';
import TaskCard from './tools/TaskCard';
import WriteCard from './tools/WriteCard';
import { asRecord, primaryArg } from './tools/utils';
import type { ToolCardProps, Turn } from './types';

const TOOL_CARDS: Record<string, ComponentType<ToolCardProps>> = {
  read: ReadCard,
  edit: EditCard,
  write: WriteCard,
  search: GrepCard,
  execute: BashCard,
};

function cardFor(turn: Extract<Turn, { kind: 'tool' }>): ComponentType<ToolCardProps> {
  if (turn.toolKind === 'search') {
    const pattern = primaryArg(turn, ['pattern', 'glob']);
    return pattern.includes('*') || pattern.includes('?') ? GlobCard : GrepCard;
  }
  if (turn.toolKind === 'other' && /Task|subagent/i.test(turn.title)) return TaskCard;
  if (turn.toolKind === 'edit' && /^write/i.test(turn.title)) return WriteCard;
  const input = asRecord(turn.rawInput);
  if (input?.file_path && !turn.content?.some((item) => asRecord(item)?.type === 'diff')) {
    return /^write/i.test(turn.title) ? WriteCard : EditCard;
  }
  return TOOL_CARDS[turn.toolKind] ?? GenericCard;
}

function textFromUnknown(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(textFromUnknown).filter(Boolean).join('\n');
  const record = asRecord(value);
  if (!record) return '';
  const preferred = record.path ?? record.file_path ?? record.filePath ?? record.absPath ?? record.uri;
  if (typeof preferred === 'string') return preferred;
  return Object.values(record).map(textFromUnknown).filter(Boolean).join('\n');
}

function locationPaths(turn: Extract<Turn, { kind: 'tool' }>): string[] {
  const paths = (turn.locations ?? []).map(textFromUnknown).filter(Boolean);
  const input = asRecord(turn.rawInput);
  for (const key of ['file_path', 'path', 'filePath']) {
    const value = input?.[key];
    if (typeof value === 'string') paths.push(value);
  }
  return paths.map((path) => path.replaceAll('\\', '/'));
}

function diffTexts(turn: Extract<Turn, { kind: 'tool' }>): string[] {
  return (turn.content ?? [])
    .filter((item) => asRecord(item)?.type === 'diff')
    .map(textFromUnknown)
    .filter(Boolean);
}

function deckJumpTarget(
  turn: Extract<Turn, { kind: 'tool' }>,
): { label?: string; index?: number } | null {
  const diffs = diffTexts(turn);
  const labelMatch = /data-screen-label="([^"]+)"/.exec(diffs.join('\n'));
  if (labelMatch?.[1]) return { label: labelMatch[1] };

  for (const diff of diffs) {
    const lines = diff.split('\n');
    const changedSectionIndex = lines.findIndex((line) => /^[+ ]/.test(line) && line.includes('<section '));
    if (changedSectionIndex < 0) continue;
    const index = lines
      .slice(0, changedSectionIndex + 1)
      .filter((line) => /^[+ ]/.test(line) && line.includes('<section ')).length - 1;
    if (index >= 0) return { index };
  }

  return null;
}

export function TurnTool({
  turn,
  cancelRequested,
  onJumpToDeck,
}: {
  turn: Extract<Turn, { kind: 'tool' }>;
  cancelRequested?: boolean;
  onJumpToDeck?: (target: { label?: string; index?: number }) => void;
}): ReactElement {
  const Card = cardFor(turn);
  const showStopped =
    cancelRequested && (turn.status === 'pending' || turn.status === 'in_progress');
  const paths = locationPaths(turn);
  const deckPath = paths.find((path) => /output\/[^/]+\/presentation\.html$/.test(path));

  function onClick(): void {
    if (turn.toolKind !== 'edit') return;
    if (!deckPath) {
      // D-120: .pptx reveal is single-source-of-truth via ExportToast; do NOT add a Reveal here.
      // The deckPath regex above (output/<slug>/presentation.html$) does not match .pptx,
      // so .pptx file rows naturally fall through to this no-op branch.
      return;
    }
    const target = deckJumpTarget(turn);
    if (!target) {
      console.debug('deck-stage:navigate no-op: no data-screen-label or section ordinal found');
      return;
    }
    onJumpToDeck?.(target);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (turn.toolKind !== 'edit' || !deckPath) return;
    event.preventDefault();
    onClick();
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: the wrapper contains nested card details/buttons, so a native button would create invalid interactive nesting.
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={onKeyDown}
      style={{
        position: 'relative',
        cursor: turn.toolKind === 'edit' && deckPath ? 'pointer' : undefined,
      }}
    >
      <Card turn={turn} />
      {showStopped ? (
        <span
          style={{
            position: 'absolute',
            top: 10,
            right: 12,
            transform: 'translateX(-64px)',
            padding: '2px 7px',
            border: '1px solid var(--rule)',
            borderRadius: 999,
            color: 'var(--muted)',
            background: 'rgba(255,255,255,0.82)',
            fontFamily: 'var(--mono-font)',
            fontSize: 10.5,
          }}
        >
          Stopped
        </span>
      ) : null}
    </div>
  );
}
