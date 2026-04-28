import type { CSSProperties, ReactElement } from 'react';

const buttonStyle: CSSProperties = {
  minHeight: '32px',
  padding: '6px 10px',
  border: 'none',
  borderRadius: '8px',
  background: 'transparent',
  color: 'var(--ink)',
  cursor: 'pointer',
  font: '500 12px var(--sans-font)',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
};

export interface ComposerBackChipProps {
  onClick: () => void;
}

export function ComposerBackChip({ onClick }: ComposerBackChipProps): ReactElement {
  return (
    <button type="button" onClick={onClick} aria-label="Back to gallery" style={buttonStyle}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <title>Back</title>
        <path
          d="M9 11L5 7l4-4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Library
    </button>
  );
}
