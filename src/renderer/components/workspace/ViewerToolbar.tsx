// src/renderer/components/workspace/ViewerToolbar.tsx
//
// D-98 — 44px viewer toolbar: folder icon + mono path + flash chip + spacer
// + slide pager. Phase 4 owns the deferred affordances (notes/tweaks/present/
// export) — DO NOT add dead buttons for them here.

import type { ReactElement, RefObject } from 'react';
import { useViewerStore } from '../../store/viewer-store';
import { ExportButton } from '../viewer/ExportButton';
import { TweaksToggle } from '../viewer/TweaksToggle';
import { ReloadFlashChip } from './ReloadFlashChip';
import { SlidePager } from './SlidePager';

export interface ViewerToolbarProps {
  slug: string | null;
  iframeRef: RefObject<HTMLIFrameElement | null>;
  flashing: boolean;
}

export function ViewerToolbar({ slug, iframeRef, flashing }: ViewerToolbarProps): ReactElement {
  // D-114 — sequence: folder + path → reload-flash chip → [flex spacer]
  // → TweaksToggle → ExportButton → SlidePager.
  const currentPort = useViewerStore((state) => state.currentPort);
  return (
    <div
      style={{
        padding: '0 14px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        borderBottom: '0.5px solid rgba(255,255,255,0.08)',
        background: 'rgba(255,255,255,0.04)',
        backdropFilter: 'blur(20px) saturate(1.4)',
        WebkitBackdropFilter: 'blur(20px) saturate(1.4)',
        height: 44,
        flex: '0 0 auto',
      }}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ color: 'rgba(255,255,255,0.55)', flex: '0 0 auto' }}
        aria-hidden="true"
      >
        <title>Folder</title>
        <path d="M1.5 4.5 L1.5 11 a1 1 0 0 0 1 1 H11.5 a1 1 0 0 0 1 -1 V5.5 a1 1 0 0 0 -1 -1 H6.5 L5 3 H2.5 a1 1 0 0 0 -1 1 Z" />
      </svg>
      <span
        style={{
          fontFamily: 'var(--mono-font)',
          fontSize: 11,
          color: 'rgba(255,255,255,0.6)',
          letterSpacing: '0.05em',
        }}
      >
        {`output/${slug ?? '...'}/presentation.html`}
      </span>
      <ReloadFlashChip flashing={flashing} />
      <span style={{ flex: 1 }} />
      <TweaksToggle slug={slug} iframeRef={iframeRef} port={currentPort} />
      <ExportButton slug={slug} />
      <SlidePager slug={slug} iframeRef={iframeRef} />
    </div>
  );
}
