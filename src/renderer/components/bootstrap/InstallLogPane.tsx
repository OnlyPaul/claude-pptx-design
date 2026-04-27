import { useEffect, useRef, type ReactElement } from 'react';
import type { DepName } from '../../../main/ipc.js';
import { useBootstrapStore } from '../../store/bootstrap-store.js';

interface InstallLogPaneProps {
  dep: DepName;
}

export function InstallLogPane({ dep }: InstallLogPaneProps): ReactElement {
  const lines = useBootstrapStore((state) => state.installLogByDep[dep] ?? []);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
    }
  });

  return (
    <div
      ref={ref}
      aria-label={`Install log for ${dep}`}
      role="log"
      style={{
        background: 'var(--paper)',
        borderTop: '1px solid var(--rule)',
        color: 'var(--muted)',
        font: '400 12px var(--mono-font)',
        lineHeight: 1.4,
        maxHeight: 200,
        overflowY: 'auto',
        padding: '8px 16px',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      }}
    >
      {lines.length === 0 ? (
        <div style={{ color: 'var(--muted-soft)' }}>(no log yet)</div>
      ) : (
        lines.map((line) => (
          <div
            key={`${line.ts}-${line.stream}-${line.line}`}
            style={{ color: line.stream === 'stderr' ? 'var(--warn)' : 'var(--muted)' }}
          >
            {line.line}
          </div>
        ))
      )}
    </div>
  );
}
