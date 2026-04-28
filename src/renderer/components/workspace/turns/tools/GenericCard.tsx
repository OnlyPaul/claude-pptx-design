import type { ReactElement, ReactNode } from 'react';
import type { ToolCardProps } from '../types';
import { firstLines, primaryArg, statusTone, textFrom } from './utils';

export function ToolCardShell({
  icon,
  name,
  primary,
  status,
  summary,
  children,
}: {
  icon: string;
  name: string;
  primary: string;
  status: ReturnType<typeof statusTone>;
  summary: string;
  children: ReactNode;
}): ReactElement {
  return (
    <div
      style={{
        border: '1px solid var(--rule)',
        borderRadius: 10,
        padding: '10px 12px',
        background: 'rgba(255,255,255,0.46)',
        color: 'var(--ink)',
        fontFamily: 'var(--sans-font)',
        fontSize: 12,
        lineHeight: 1.45,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <span style={{ width: 16, color: 'var(--muted)', flex: '0 0 auto' }}>{icon}</span>
        <strong style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>{name}</strong>
        <span
          style={{
            minWidth: 0,
            flex: 1,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            color: 'var(--ink-soft)',
          }}
        >
          {primary}
        </span>
        <span
          style={{
            color: status.color,
            fontFamily: 'var(--mono-font)',
            fontSize: 10.5,
            whiteSpace: 'nowrap',
          }}
        >
          {status.label}
        </span>
      </div>
      <details style={{ marginTop: 8 }}>
        <summary
          style={{
            cursor: 'pointer',
            color: 'var(--muted)',
            fontFamily: 'var(--mono-font)',
            fontSize: 11,
          }}
        >
          {summary}
        </summary>
        <div
          style={{
            marginTop: 8,
            padding: 10,
            borderRadius: 8,
            background: 'rgba(14,17,25,0.045)',
            color: 'var(--ink-soft)',
            fontFamily: 'var(--mono-font)',
            fontSize: 11,
            whiteSpace: 'pre-wrap',
            overflowX: 'auto',
          }}
        >
          {children}
        </div>
      </details>
    </div>
  );
}

export default function GenericCard({ turn }: ToolCardProps): ReactElement {
  const raw = JSON.stringify({ rawInput: turn.rawInput, rawOutput: turn.rawOutput }, null, 2);
  return (
    <ToolCardShell
      icon="◇"
      name={turn.title || 'Tool'}
      primary={primaryArg(turn)}
      status={statusTone(turn.status)}
      summary={firstLines(textFrom(turn.rawOutput || turn.rawInput), 1).slice(0, 60) || 'Raw tool data'}
    >
      <pre style={{ margin: 0 }}>{raw}</pre>
    </ToolCardShell>
  );
}
