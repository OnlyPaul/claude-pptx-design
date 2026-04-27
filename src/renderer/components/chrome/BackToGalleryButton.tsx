import type { CSSProperties, ReactElement } from 'react';

const buttonStyle: CSSProperties = {
  minHeight: '36px',
  padding: '8px 12px',
  border: 'none',
  borderRadius: '8px',
  background: 'transparent',
  color: 'var(--ink)',
  cursor: 'pointer',
  font: '600 14px var(--sans-font)',
  lineHeight: 1.4,
};

export interface BackToGalleryButtonProps {
  onClick: () => void;
  visible: boolean;
}

export function BackToGalleryButton({
  onClick,
  visible,
}: BackToGalleryButtonProps): ReactElement | null {
  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Back to gallery"
      style={buttonStyle}
    >
      ← Gallery
    </button>
  );
}
