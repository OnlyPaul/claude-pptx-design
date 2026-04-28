import type { ReactElement } from 'react';

export function JumpToLatestPill({ onClick }: { onClick: () => void }): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        position: 'sticky',
        bottom: 12,
        alignSelf: 'center',
        zIndex: 2,
        border: '1px solid var(--rule)',
        borderRadius: 999,
        padding: '4px 12px',
        background: '#fff',
        color: 'var(--accent-deep)',
        boxShadow: '0 8px 22px rgba(14,17,25,0.12)',
        font: '600 12px/1.4 var(--sans-font)',
        cursor: 'pointer',
      }}
    >
      ↓ Jump to latest
    </button>
  );
}
