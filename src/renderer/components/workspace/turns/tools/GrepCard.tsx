import type { ReactElement } from 'react';
import type { ToolCardProps } from '../types';
import { ToolCardShell } from './GenericCard';
import { primaryArg, resultList, statusTone } from './utils';

export default function GrepCard({ turn }: ToolCardProps): ReactElement {
  const results = resultList(turn);
  return (
    <ToolCardShell
      icon="⌕"
      name="Grep"
      primary={primaryArg(turn, ['pattern', 'query'])}
      status={statusTone(turn.status)}
      summary={`${results.length} result${results.length === 1 ? '' : 's'}`}
    >
      {results.slice(0, 5).join('\n') || 'No matches returned.'}
    </ToolCardShell>
  );
}
