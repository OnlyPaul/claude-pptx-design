import type { ReactElement } from 'react';
import type { ToolCardProps } from '../types';
import { ToolCardShell } from './GenericCard';
import { firstLines, primaryArg, statusTone, textFrom } from './utils';

export default function ReadCard({ turn }: ToolCardProps): ReactElement {
  const content = textFrom(turn.rawOutput || turn.content);
  return (
    <ToolCardShell
      icon="◉"
      name="Read"
      primary={primaryArg(turn, ['file_path', 'path'])}
      status={statusTone(turn.status)}
      summary={(firstLines(content, 1) || 'File content').slice(0, 60)}
    >
      {firstLines(content || 'No content returned.', 20)}
    </ToolCardShell>
  );
}
