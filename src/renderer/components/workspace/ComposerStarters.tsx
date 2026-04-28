import type { ReactElement } from 'react';

type StarterIconKind = 'presentation' | 'notes' | 'spark' | 'deck';

const STARTERS: ReadonlyArray<{ icon: StarterIconKind; label: string }> = [
  {
    icon: 'presentation',
    label: '10-slide pitch about our analytics product, exec audience, follow our brand kit',
  },
  {
    icon: 'notes',
    label: '20-minute keynote on the H2 roadmap, with speaker notes',
  },
  {
    icon: 'spark',
    label: '6-slide explainer on butter history for a curious general audience',
  },
  {
    icon: 'deck',
    label: '12-slide Q1 retrospective for the board — use design-systems/internal.md',
  },
];

export interface ComposerStartersProps {
  onPick: (label: string) => void;
}

export function ComposerStarters({ onPick }: ComposerStartersProps): ReactElement {
  return (
    <div className="fade-up" style={{ marginTop: 56, animationDelay: '320ms' }}>
      <div className="eyebrow" style={{ marginBottom: 16 }}>
        Or start from a brief
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {STARTERS.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => onPick(s.label)}
            style={{
              appearance: 'none',
              cursor: 'pointer',
              textAlign: 'left',
              background: 'rgba(255,255,255,0.55)',
              border: '0.5px solid var(--rule)',
              borderRadius: 10,
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              transition: 'background 140ms ease, border-color 140ms ease',
              fontFamily: 'inherit',
              color: 'var(--ink)',
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.85)';
              e.currentTarget.style.borderColor = 'var(--accent-edge)';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.55)';
              e.currentTarget.style.borderColor = 'var(--rule)';
            }}
            onFocus={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.85)';
              e.currentTarget.style.borderColor = 'var(--accent-edge)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.55)';
              e.currentTarget.style.borderColor = 'var(--rule)';
            }}
          >
            <StarterIcon kind={s.icon} />
            <span style={{ font: '500 13.5px/1.45 var(--sans-font)' }}>{s.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function StarterIcon({ kind }: { kind: StarterIconKind }): ReactElement {
  const iconStyle = { flexShrink: 0, marginTop: 2 };
  switch (kind) {
    case 'presentation':
      return (
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="var(--accent-deep)"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={iconStyle}
        >
          <title>presentation</title>
          <rect x="2" y="3" width="12" height="8" rx="1" />
          <path d="M8 11v2" />
          <path d="M5 14h6" />
        </svg>
      );
    case 'notes':
      return (
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="var(--accent-deep)"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={iconStyle}
        >
          <title>notes</title>
          <rect x="3" y="2" width="10" height="12" rx="1" />
          <path d="M5.5 5.5h5" />
          <path d="M5.5 8h5" />
          <path d="M5.5 10.5h3" />
        </svg>
      );
    case 'spark':
      return (
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="var(--accent-deep)"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={iconStyle}
        >
          <title>spark</title>
          <path d="M8 2v4" />
          <path d="M8 10v4" />
          <path d="M2 8h4" />
          <path d="M10 8h4" />
        </svg>
      );
    case 'deck':
      return (
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="var(--accent-deep)"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={iconStyle}
        >
          <title>deck</title>
          <rect x="3" y="5" width="10" height="7" rx="1" />
          <path d="M4.5 3.5h7" />
          <path d="M5.5 2h5" />
        </svg>
      );
  }
}
