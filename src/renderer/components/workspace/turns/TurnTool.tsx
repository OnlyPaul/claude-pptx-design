import type { ComponentType, ReactElement } from 'react';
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

export function TurnTool({
  turn,
  cancelRequested,
}: {
  turn: Extract<Turn, { kind: 'tool' }>;
  cancelRequested?: boolean;
}): ReactElement {
  const Card = cardFor(turn);
  const showStopped =
    cancelRequested && (turn.status === 'pending' || turn.status === 'in_progress');
  return (
    <div style={{ position: 'relative' }}>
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
