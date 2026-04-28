import type { ReactElement, ReactNode } from 'react';

export interface ComposerMastheadProps {
  subtitle?: ReactNode;
}

const DEFAULT_SUBTITLE: ReactNode = (
  <>
    Sketch the deck you need. Claude Code drafts it, you iterate, and it stays a real{' '}
    <code style={{ fontFamily: 'var(--mono-font)', fontSize: 16 }}>/deck</code> session — speakable
    in 90 seconds, ready to export.
  </>
);

export function ComposerMasthead({ subtitle }: ComposerMastheadProps = {}): ReactElement {
  return (
    <div>
      <div className="fade-up" style={{ marginBottom: 12 }}>
        <span className="eyebrow">New presentation</span>
      </div>
      <h1
        className="display fade-up"
        style={{
          fontSize: 64,
          fontWeight: 600,
          lineHeight: 1.0,
          margin: 0,
          letterSpacing: '-0.03em',
          textWrap: 'balance',
          animationDelay: '60ms',
          color: 'var(--ink)',
        }}
      >
        What do you want <br/>to <span style={{ color: 'var(--accent-deep)' }}>present</span>?
      </h1>
      <p
        className="fade-up"
        style={{
          fontSize: 19,
          lineHeight: 1.45,
          color: 'var(--muted)',
          margin: '24px 0 40px',
          maxWidth: 620,
          fontFamily: 'var(--sans-font)',
          fontWeight: 400,
          animationDelay: '120ms',
        }}
      >
        {subtitle ?? DEFAULT_SUBTITLE}
      </p>
    </div>
  );
}
