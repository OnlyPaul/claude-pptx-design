import { useState, type ReactElement } from 'react';
import type { Turn } from './types';

export function TurnSystem({ turn }: { turn: Extract<Turn, { kind: 'system' }> }): ReactElement {
  const [expanded, setExpanded] = useState(!turn.collapsedByDefault);
  const hasExpandedDiff = typeof turn.expandedText === 'string' && turn.expandedText.length > 0;
  const shouldCollapse = Boolean(
    turn.collapsedByDefault && (turn.label || hasExpandedDiff || turn.text.length > 100),
  );
  const text =
    shouldCollapse && !expanded
      ? (turn.label ?? `${turn.text.slice(0, 100)}...`)
      : turn.text;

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
      {hasExpandedDiff && expanded ? (
        <pre
          style={{
            marginTop: 6,
            padding: '8px 10px',
            border: '1px solid var(--rule)',
            borderRadius: 6,
            background: 'rgba(0,0,0,0.04)',
            fontFamily: 'var(--mono-font)',
            fontSize: 11,
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {turn.expandedText}
        </pre>
      ) : null}
    </div>
  );
}
