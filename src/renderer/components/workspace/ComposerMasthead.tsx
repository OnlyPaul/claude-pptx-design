import type { ReactElement } from 'react';

export function ComposerMasthead(): ReactElement {
  return (
    <div
      style={{
        padding: '48px 28px 32px',
        maxWidth: 680,
      }}
    >
      <div className="eyebrow" style={{ marginBottom: 16 }}>
        New presentation
      </div>
      <h1
        className="display"
        style={{
          fontSize: 64,
          fontWeight: 600,
          lineHeight: 1,
          margin: 0,
          letterSpacing: '-0.03em',
          color: 'var(--ink)',
        }}
      >
        What do you want to <span style={{ color: 'var(--accent-deep)' }}>present</span>?
      </h1>
      <p
        style={{
          fontSize: 19,
          lineHeight: 1.45,
          color: 'var(--muted)',
          margin: '24px 0 0',
          maxWidth: 560,
          fontFamily: 'var(--sans-font)',
          fontWeight: 400,
        }}
      >
        Add{' '}
        <code style={{ fontFamily: 'var(--mono-font)', fontSize: 16 }}>--use-speak-notes</code> if
        you&apos;re presenting live. Everything else - palette, fonts, density, QC - is on the
        house.
      </p>
    </div>
  );
}
