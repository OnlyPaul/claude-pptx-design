import type { ReactElement } from 'react';
import type { ToolCardProps } from '../types';
import { ToolCardShell } from './GenericCard';
import { contentByType, firstLines, primaryArg, statusTone, textFrom } from './utils';

export default function EditCard({ turn }: ToolCardProps): ReactElement {
  const diff = contentByType(turn, 'diff');
  const fallback = textFrom(turn.rawInput || turn.rawOutput);
  const body = diff || fallback || 'No diff returned.';
  const isWrite = /^write/i.test(turn.title);
  return (
    <ToolCardShell
      icon={isWrite ? '✎' : '±'}
      name={isWrite ? 'Write' : 'Edit'}
      primary={primaryArg(turn, ['file_path', 'path'])}
      status={statusTone(turn.status)}
      summary={(firstLines(body, 1) || 'File change').slice(0, 60)}
    >
      {firstLines(body, 80)}
    </ToolCardShell>
  );
}
