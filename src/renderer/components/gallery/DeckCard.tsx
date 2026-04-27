import { useState, type ReactElement } from 'react';
import type { DeckMeta, SessionState } from '../../../main/ipc';
import { useSessionStatusStore } from '../../store/session-status-store';
import { useViewerStore } from '../../store/viewer-store';
import { CoverFallback, humanizeSlug } from './CoverFallback';

interface DeckCardProps {
  deck: DeckMeta;
  onOpen: (slug: string) => void;
}

function relativeTime(mtime: number): string {
  const now = Date.now();
  const diffSeconds = (now - mtime) / 1000;
  if (diffSeconds < 60) return 'just now';
  if (diffSeconds < 3600) return `${Math.round(diffSeconds / 60)} minutes ago`;
  if (diffSeconds < 86400) return `${Math.round(diffSeconds / 3600)} hours ago`;
  if (diffSeconds < 172800) return 'yesterday';
  if (diffSeconds < 604800) return `${Math.round(diffSeconds / 86400)} days ago`;
  return new Date(mtime).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function dotForState(
  state: SessionState | undefined,
): { color: string; pulse: boolean; tooltip: string } | null {
  if (!state) return null;
  if (state === 'IDLE' || state === 'STREAMING' || state === 'TOOL_PENDING') {
    return { color: 'var(--ok)', pulse: false, tooltip: 'Session warm' };
  }
  if (state === 'SPAWNING') {
    return { color: 'var(--ok)', pulse: true, tooltip: 'Spawning agent…' };
  }
  return null;
}

export function DeckCard({ deck, onOpen }: DeckCardProps): ReactElement {
  const port = useViewerStore((state) => state.currentPort);
  const sessionState = useSessionStatusStore((state) => state.sessionStateBySlug[deck.slug]);
  const dot = dotForState(sessionState);
  const [thumbErrored, setThumbErrored] = useState(false);

  const showThumb = deck.hasThumb && port !== null && !thumbErrored;
  const thumbUrl =
    port !== null
      ? `http://127.0.0.1:${port}/${encodeURIComponent(deck.slug)}/screenshots/slide-01.png`
      : null;

  return (
    <button
      type="button"
      onClick={() => onOpen(deck.slug)}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--glass-strong)',
        backdropFilter: 'blur(20px) saturate(1.4)',
        WebkitBackdropFilter: 'blur(20px) saturate(1.4)',
        border: '1px solid var(--glass-edge)',
        borderRadius: 12,
        overflow: 'hidden',
        padding: 0,
        textAlign: 'left',
        cursor: 'pointer',
        color: 'var(--paper)',
        boxShadow: '0 1px 0 rgba(255,255,255,0.18) inset, 0 8px 24px rgba(0,0,0,0.35)',
        transition: 'box-shadow 120ms ease-out',
        minHeight: 240,
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.boxShadow =
          '0 1px 0 rgba(255,255,255,0.18) inset, 0 16px 40px rgba(0,0,0,0.45)';
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.boxShadow =
          '0 1px 0 rgba(255,255,255,0.18) inset, 0 8px 24px rgba(0,0,0,0.35)';
      }}
      onFocus={(event) => {
        event.currentTarget.style.outline = '2px solid var(--accent-edge)';
        event.currentTarget.style.outlineOffset = '2px';
      }}
      onBlur={(event) => {
        event.currentTarget.style.outline = 'none';
      }}
    >
      <div style={{ position: 'relative', aspectRatio: '16 / 9', background: '#0a0d18' }}>
        {showThumb && thumbUrl ? (
          <img
            src={thumbUrl}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            onError={() => setThumbErrored(true)}
          />
        ) : (
          <CoverFallback slug={deck.slug} />
        )}
        {dot && (
          <span
            role="img"
            aria-label={dot.tooltip}
            title={dot.tooltip}
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: dot.color,
              animation: dot.pulse ? 'warm-dot-pulse 1.2s ease-in-out infinite' : 'none',
            }}
          />
        )}
      </div>
      <div style={{ padding: 16 }}>
        <div
          style={{
            font: '600 14px var(--sans-font)',
            color: 'var(--paper)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {humanizeSlug(deck.slug)}
        </div>
        <div
          style={{
            font: '400 12px var(--sans-font)',
            color: 'var(--muted-soft)',
            marginTop: 4,
          }}
        >
          {relativeTime(deck.mtime)}
        </div>
      </div>
    </button>
  );
}
