import { useState, type ReactElement } from 'react';

export function CopyMessageButton({ text }: { text: string }): ReactElement {
  const [hovered, setHovered] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      aria-label="Copy message"
      onClick={() => {
        void copy();
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'absolute',
        top: 6,
        right: 6,
        width: 16,
        height: 16,
        border: '1px solid var(--rule)',
        borderRadius: 4,
        padding: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--muted)',
        background: 'rgba(255,255,255,0.82)',
        opacity: hovered ? 1 : 0.4,
        font: '600 11px/1 var(--sans-font)',
        cursor: 'pointer',
        transition: 'opacity 120ms ease',
      }}
    >
      {copied ? '✓' : '⎘'}
    </button>
  );
}
