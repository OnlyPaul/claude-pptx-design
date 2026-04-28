import type { ReactElement } from 'react';
import type { ToolCardProps } from '../types';
import { ToolCardShell } from './GenericCard';
import { firstLines, primaryArg, statusTone, textFrom } from './utils';

export default function TaskCard({ turn }: ToolCardProps): ReactElement {
  const progress = textFrom(turn.rawOutput || turn.content || turn.rawInput);
  return (
    <ToolCardShell
      icon="◆"
      name="Task"
      primary={primaryArg(turn, ['description', 'prompt'])}
      status={statusTone(turn.status)}
      summary={(firstLines(progress, 1) || 'Subagent progress').slice(0, 60)}
    >
      {progress || 'Waiting for subagent progress.'}
    </ToolCardShell>
  );
}
