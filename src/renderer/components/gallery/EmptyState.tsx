import type { ReactElement } from 'react';

interface EmptyStateProps {
  onCreateNew: () => void;
}

export function EmptyState({ onCreateNew }: EmptyStateProps): ReactElement {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 64px',
        textAlign: 'center',
        background: 'var(--paper)',
      }}
    >
      <div className="eyebrow" style={{ marginBottom: 16 }}>
        Library
      </div>
      <h1
        className="display"
        style={{
          fontSize: 48,
          fontWeight: 600,
          lineHeight: 1.05,
          margin: '0 0 20px',
          letterSpacing: '-0.025em',
        }}
      >
        No presentations yet.
      </h1>
      <p
        style={{
          fontSize: 17,
          lineHeight: 1.5,
          color: 'var(--muted)',
          maxWidth: 440,
          margin: '0 0 40px',
        }}
      >
        Click below to start a guided session with the deck agent.
      </p>
      <button
        type="button"
        className="btn-primary"
        onClick={onCreateNew}
        style={{
          padding: '14px 24px',
          fontSize: 15,
        }}
      >
        + New presentation
      </button>
    </div>
  );
}
