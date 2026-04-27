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
        gap: 24,
        padding: '48px 32px',
      }}
    >
      <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <rect
          x="14"
          y="20"
          width="68"
          height="48"
          rx="6"
          fill="rgba(255,255,255,0.10)"
          stroke="rgba(255,255,255,0.28)"
        />
        <rect
          x="22"
          y="28"
          width="68"
          height="48"
          rx="6"
          fill="rgba(255,255,255,0.16)"
          stroke="rgba(255,255,255,0.28)"
        />
        <rect
          x="30"
          y="36"
          width="68"
          height="48"
          rx="6"
          fill="rgba(255,255,255,0.26)"
          stroke="rgba(255,255,255,0.28)"
        />
      </svg>
      <h1
        style={{
          font: '600 28px var(--display-font)',
          color: 'var(--paper)',
          margin: 0,
          textAlign: 'center',
        }}
      >
        No presentations yet
      </h1>
      <p
        style={{
          font: '400 14px var(--sans-font)',
          color: 'var(--muted-soft)',
          maxWidth: 480,
          textAlign: 'center',
          margin: 0,
        }}
      >
        Click Create your first deck to start a guided session with the deck agent.
      </p>
      <button
        type="button"
        onClick={onCreateNew}
        style={{
          font: '600 14px var(--sans-font)',
          color: '#fff',
          background: 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
          border: 'none',
          borderRadius: 8,
          padding: '12px 24px',
          cursor: 'pointer',
          marginTop: 8,
        }}
      >
        Create your first deck
      </button>
    </div>
  );
}
