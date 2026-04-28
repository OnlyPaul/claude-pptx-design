import type { ReactElement } from 'react';
import { CopyMessageButton } from '../CopyMessageButton';
import type { Turn } from './types';

export function TurnUser({ turn }: { turn: Extract<Turn, { kind: 'user' }> }): ReactElement {
  return (
    <div
      style={{
        position: 'relative',
        alignSelf: 'flex-end',
        maxWidth: '85%',
        padding: '10px 14px',
        borderRadius: 14,
        background: 'var(--ink)',
        color: '#fff',
        font: '400 13px/1.5 var(--sans-font)',
        whiteSpace: 'pre-wrap',
        boxShadow: '0 1px 0 rgba(255,255,255,0.08) inset, 0 1px 2px rgba(0,0,0,0.12)',
      }}
    >
      <CopyMessageButton text={turn.text} />
      {turn.text}
    </div>
  );
}
