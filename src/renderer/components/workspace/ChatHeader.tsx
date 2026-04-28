import type { ReactElement } from 'react';
import type { SessionState } from '../../../main/ipc';
import { useAppShellStore } from '../../store/app-shell';
import { useSessionStatusStore } from '../../store/session-status-store';

/**
 * Map a canonical SessionState (src/main/ipc.ts:43-50) to the status-dot color
 * shown in the chat header. Note: CONTEXT D-95 uses placeholder names
 * (READY / CRASHED) that DO NOT EXIST in the enum — this mapping uses the
 * canonical literals only. TTL_PENDING is treated as transitional gray.
 */
function statusDotColor(state: SessionState | undefined): string {
  if (state === 'IDLE' || state === 'STREAMING' || state === 'TOOL_PENDING') {
    return 'var(--ok)';
  }
  if (state === 'SPAWNING') {
    return 'var(--warn)';
  }
  if (state === 'KILLED' || state === 'SHUTTING_DOWN') {
    return 'var(--err)';
  }
  // TTL_PENDING (transitional) and undefined (no entry) both fall through to gray.
  return 'var(--muted-soft)';
}

export interface ChatHeaderProps {
  slug: string | null;
}

export function ChatHeader({ slug }: ChatHeaderProps): ReactElement {
  const sessionState = useSessionStatusStore((s) =>
    slug ? s.sessionStateBySlug[slug] : undefined,
  );
  const goToGallery = useAppShellStore((s) => s.goToGallery);

  const dotColor = statusDotColor(sessionState);

  return (
    <div
      style={{
        padding: '14px 18px',
        borderBottom: '0.5px solid var(--rule)',
        background: 'rgba(255, 255, 255, 0.55)',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <button
        type="button"
        onClick={goToGallery}
        aria-label="Back to gallery"
        style={{
          padding: '5px 10px',
          border: 'none',
          background: 'transparent',
          color: 'var(--ink)',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 12,
          borderRadius: 6,
        }}
      >
        <svg
          width={14}
          height={14}
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <title>Back chevron</title>
          <path d="M9 11L5 7l4-4" />
        </svg>
      </button>

      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--ink)',
            lineHeight: 1.3,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {slug ?? 'Untitled deck'}
        </div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            marginTop: 2,
            fontFamily: 'var(--mono-font)',
            fontSize: 10.5,
            color: 'var(--muted)',
            letterSpacing: '0.05em',
          }}
        >
          <span
            style={{
              width: 5,
              height: 5,
              borderRadius: '50%',
              background: dotColor,
              flex: '0 0 auto',
              display: 'inline-block',
            }}
            aria-hidden="true"
          />
          ACP · claude-sonnet-4-5
        </div>
      </div>

      <button
        type="button"
        disabled
        title="Coming in a later phase"
        aria-label="Settings"
        style={{
          padding: 6,
          border: 'none',
          background: 'transparent',
          color: 'var(--muted)',
          cursor: 'not-allowed',
          opacity: 0.6,
          borderRadius: 6,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg
          width={16}
          height={16}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <title>Settings (disabled)</title>
          <circle cx={8} cy={8} r={2.5} />
          <path d="M8 1v2" />
          <path d="M8 13v2" />
          <path d="M1 8h2" />
          <path d="M13 8h2" />
          <path d="M2.93 2.93l1.41 1.41" />
          <path d="M11.66 11.66l1.41 1.41" />
          <path d="M2.93 13.07l1.41-1.41" />
          <path d="M11.66 4.34l1.41-1.41" />
        </svg>
      </button>
    </div>
  );
}
