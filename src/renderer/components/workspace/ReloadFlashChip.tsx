// src/renderer/components/workspace/ReloadFlashChip.tsx
//
// D-99 — green "reloaded" chip surfaced in the viewer toolbar after the
// existing viewer:reload IPC fires. Uses the existing 800ms trailing-edge
// debounce in src/main/file-watcher.ts:33 — no new debounce here.

import type { ReactElement } from 'react';

export interface ReloadFlashChipProps {
  flashing: boolean;
}

export function ReloadFlashChip({ flashing }: ReloadFlashChipProps): ReactElement | null {
  if (!flashing) return null;
  return (
    <span
      style={{
        padding: '2px 8px',
        fontSize: 10,
        color: '#7be3a8',
        border: '0.5px solid rgba(70,192,138,0.35)',
        background: 'rgba(70,192,138,0.12)',
        borderRadius: 999,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        animation: 'fadeUp 240ms ease',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 5,
          height: 5,
          borderRadius: '50%',
          background: 'var(--ok)',
          flex: '0 0 auto',
        }}
      />
      reloaded
    </span>
  );
}
