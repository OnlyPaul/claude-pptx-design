// src/renderer/components/workspace/SlidePager.tsx
//
// D-100 — slide pager rendered inside the viewer toolbar. Posts
// deck-stage:navigate to the iframe contentWindow with an EXPLICIT
// http://127.0.0.1:${currentPort} targetOrigin (never wildcard) per Pitfall 3.
// Index + total are read from useViewerStore, populated by Viewer.tsx's
// deck-stage:slide bridge listener.

import type { ReactElement, RefObject } from 'react';
import { useViewerStore } from '../../store/viewer-store';

export interface SlidePagerProps {
  slug: string | null;
  iframeRef: RefObject<HTMLIFrameElement | null>;
}

export function SlidePager({ slug, iframeRef }: SlidePagerProps): ReactElement {
  const currentIndex = useViewerStore((s) => (slug ? (s.currentSlideIndexBySlug[slug] ?? 0) : 0));
  const total = useViewerStore((s) => (slug ? (s.slideTotalBySlug[slug] ?? 0) : 0));
  const currentPort = useViewerStore((s) => s.currentPort);

  const postNavigate = (direction: 'prev' | 'next' | 'reset'): void => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !currentPort) return;
    win.postMessage(
      { type: 'deck-stage:navigate', direction },
      `http://127.0.0.1:${currentPort}`,
    );
  };

  const prevDisabled = currentIndex === 0;
  const nextDisabled = total === 0 || currentIndex >= total - 1;

  const buttonStyle = (disabled: boolean): React.CSSProperties => ({
    padding: '5px 7px',
    color: 'rgba(255,255,255,0.7)',
    background: 'rgba(255,255,255,0.04)',
    border: '0.5px solid rgba(255,255,255,0.1)',
    borderRadius: 6,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.4 : 1,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: 0,
  });

  const indicatorText =
    total === 0
      ? '-- / --'
      : `${String(currentIndex + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <button
        type="button"
        onClick={() => postNavigate('prev')}
        disabled={prevDisabled}
        aria-label="Previous slide"
        style={buttonStyle(prevDisabled)}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <title>Previous</title>
          <path d="M9 3 L5 7 L9 11" />
        </svg>
      </button>
      <span
        style={{
          fontFamily: 'var(--mono-font)',
          fontSize: 11,
          color: 'rgba(255,255,255,0.55)',
          padding: '0 6px',
          minWidth: 48,
          textAlign: 'center',
        }}
      >
        {indicatorText}
      </span>
      <button
        type="button"
        onClick={() => postNavigate('next')}
        disabled={nextDisabled}
        aria-label="Next slide"
        style={buttonStyle(nextDisabled)}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <title>Next</title>
          <path d="M5 3 L9 7 L5 11" />
        </svg>
      </button>
    </div>
  );
}
