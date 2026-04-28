import type { ReactElement } from 'react';
import type { ToolCardProps } from '../types';
import { ToolCardShell } from './GenericCard';
import { firstLines, primaryArg, statusTone, textFrom } from './utils';

export default function BashCard({ turn }: ToolCardProps): ReactElement {
  const output = textFrom(turn.rawOutput || turn.content);
  return (
    <ToolCardShell
      icon="$"
      name="Bash"
      primary={primaryArg(turn, ['cmd', 'command'])}
      status={statusTone(turn.status)}
      summary={(firstLines(output, 3) || 'Command output').slice(0, 60)}
    >
      {output || 'No command output yet.'}
    </ToolCardShell>
  );
}
