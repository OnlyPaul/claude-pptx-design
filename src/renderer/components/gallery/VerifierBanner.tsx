import type { ReactElement } from 'react';

interface VerifierBannerProps {
  severity: 'warn' | 'err';
  message: string;
  onReRunCheck: () => void;
}

export function VerifierBanner({
  severity,
  message,
  onReRunCheck,
}: VerifierBannerProps): ReactElement {
  const dotColor = severity === 'err' ? 'var(--err)' : 'var(--warn)';

  return (
    <div
      className="glass-banner"
      style={{
        marginTop: 36,
        padding: '12px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        fontSize: 13,
      }}
      role="status"
      aria-live="polite"
    >
      <span
        style={{ width: 8, height: 8, borderRadius: '50%', background: dotColor, flexShrink: 0 }}
        aria-hidden="true"
      />
      <span style={{ color: 'var(--ink-soft)' }}>{message}</span>
      <span style={{ flex: 1 }} />
      <button
        type="button"
        className="btn-ghost"
        style={{ padding: '5px 12px', fontSize: 12 }}
        onClick={onReRunCheck}
      >
        Re-run check
      </button>
    </div>
  );
}
