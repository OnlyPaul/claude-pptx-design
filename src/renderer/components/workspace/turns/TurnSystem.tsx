import { useState, type ReactElement } from 'react';
import type { Turn } from './types';

export function TurnSystem({ turn }: { turn: Extract<Turn, { kind: 'system' }> }): ReactElement {
  const [expanded, setExpanded] = useState(!turn.collapsedByDefault);
  const shouldCollapse = turn.collapsedByDefault && turn.text.length > 100;
  const text = shouldCollapse && !expanded ? `${turn.text.slice(0, 100)}...` : turn.text;

  return (
    <div
      style={{
        color: 'var(--ink-muted, var(--muted))',
        fontSize: 12,
        lineHeight: 1.5,
        fontFamily: 'var(--sans-font)',
      }}
    >
      <span>{text}</span>
      {shouldCollapse ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          style={{
            marginLeft: 8,
            border: 'none',
            background: 'transparent',
            color: 'var(--accent-deep)',
            cursor: 'pointer',
            fontSize: 12,
          }}
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      ) : null}
    </div>
  );
}
