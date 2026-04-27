import type { ReactElement } from 'react';

interface MastheadProps {
  deckCount: number;
  onCreateNew: () => void;
}

export function Masthead({ deckCount, onCreateNew }: MastheadProps): ReactElement {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 32,
        flexWrap: 'wrap',
      }}
    >
      <div>
        <div className="eyebrow" style={{ marginBottom: 18 }}>
          Library · {deckCount} deck{deckCount === 1 ? '' : 's'}
        </div>
        <h1
          className="display"
          style={{
            fontSize: 84,
            fontWeight: 600,
            lineHeight: 0.95,
            margin: 0,
            letterSpacing: '-0.035em',
          }}
        >
          Your decks.
        </h1>
        <p
          style={{
            fontSize: 22,
            lineHeight: 1.4,
            color: 'var(--muted)',
            maxWidth: 620,
            margin: '20px 0 0',
            fontWeight: 400,
            fontFamily: 'var(--sans-font)',
          }}
        >
          Slide decks Claude designed, sitting in{' '}
          <code
            style={{
              fontFamily: 'var(--mono-font)',
              fontSize: 18,
              color: 'var(--ink-soft)',
            }}
          >
            output/
          </code>
          . Open one to keep working, or start something new.
        </p>
      </div>
      <button
        type="button"
        className="btn-primary"
        onClick={onCreateNew}
        style={{ padding: '14px 22px', fontSize: 14, flexShrink: 0 }}
      >
        + New presentation
      </button>
    </div>
  );
}
