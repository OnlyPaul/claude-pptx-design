import type { CSSProperties, ReactElement } from 'react';

const buttonStyle: CSSProperties = {
  minHeight: '36px',
  padding: '6px 14px',
  border: 'none',
  borderRadius: '8px',
  background: 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
  color: '#fff',
  cursor: 'pointer',
  font: '600 14px var(--sans-font)',
  lineHeight: 1.4,
  boxShadow: '0 1px 0 rgba(255, 255, 255, 0.18) inset',
};

export interface CreateNewButtonProps {
  onClick: () => void;
}

export function CreateNewButton({ onClick }: CreateNewButtonProps): ReactElement {
  return (
    <button type="button" onClick={onClick} style={buttonStyle}>
      Create new
    </button>
  );
}
