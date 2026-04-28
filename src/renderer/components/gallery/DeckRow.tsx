import { useState, type ReactElement } from 'react';
import type { DeckMeta } from '../../../main/ipc';
import { DeckCoverStack } from './DeckCoverStack';
import { humanizeSlug } from './CoverFallback';

interface DeckRowProps {
  deck: DeckMeta;
  index: number;
  port: number | null;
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

function buildSubtitle(deck: DeckMeta): string {
  const parts: string[] = [];
  if (deck.slideCount !== null) {
    parts.push(`${deck.slideCount} slide${deck.slideCount === 1 ? '' : 's'} ready`);
  } else {
    parts.push('Deck ready in workspace');
  }
  parts.push(deck.hasNotes ? 'speaker notes included' : 'no speaker notes attached');
  if (deck.designSystem) {
    parts.push(`design system: ${deck.designSystem}`);
  }
  return `${parts.join(' · ')}.`;
}

export function DeckRow({ deck, index, port, onOpen }: DeckRowProps): ReactElement {
  const [hovered, setHovered] = useState(false);

  function open(): void {
    onOpen(deck.slug);
  }

  return (
    <button
      type="button"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 360px',
        gap: 56,
        padding: '44px 0 40px',
        borderBottom: '0.5px solid var(--rule)',
        cursor: 'pointer',
        width: '100%',
        borderTop: 0,
        borderRight: 0,
        borderLeft: 0,
        background: 'transparent',
        textAlign: 'left',
      }}
      onClick={open}
      aria-label={`Open ${humanizeSlug(deck.slug)}`}
    >
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: 18,
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--mono-font)',
              fontSize: 11,
              color: 'var(--muted)',
              letterSpacing: '0.12em',
            }}
          >
            {String(index).padStart(2, '0')} · {deck.slug}
          </span>
          {deck.hasNotes ? <span className="chip">notes</span> : null}
          {deck.slideCount !== null ? <span className="chip">{deck.slideCount} slides</span> : null}
          {deck.designSystem !== null ? <span className="chip">{deck.designSystem}</span> : null}
        </div>
        <h2
          className="display"
          style={{
            fontSize: 44,
            fontWeight: 600,
            lineHeight: 1.05,
            margin: 0,
            letterSpacing: '-0.025em',
            color: hovered ? 'var(--accent-deep)' : 'var(--ink)',
            transition: 'color 200ms ease',
          }}
        >
          {humanizeSlug(deck.slug)}
        </h2>
        <p
          style={{
            fontSize: 17,
            lineHeight: 1.5,
            color: 'var(--muted)',
            margin: '16px 0 0',
            maxWidth: 560,
          }}
        >
          {buildSubtitle(deck)}
        </p>
        <div
          style={{
            marginTop: 28,
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            fontSize: 12,
            color: 'var(--muted)',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontFamily: 'var(--mono-font)', letterSpacing: '0.05em' }}>
            {relativeTime(deck.mtime)}
          </span>
          {deck.designSystem ? (
            <>
              <span
                style={{
                  width: 3,
                  height: 3,
                  borderRadius: '50%',
                  background: 'var(--muted)',
                  flexShrink: 0,
                }}
                aria-hidden="true"
              />
              <span style={{ fontFamily: 'var(--mono-font)', letterSpacing: '0.04em' }}>
                {deck.designSystem}
              </span>
            </>
          ) : null}
          <span
            style={{
              width: 3,
              height: 3,
              borderRadius: '50%',
              background: 'var(--muted)',
              flexShrink: 0,
            }}
            aria-hidden="true"
          />
          <span style={{ fontFamily: 'var(--mono-font)', letterSpacing: '0.05em' }}>
            output/{deck.slug}/
          </span>
        </div>
      </div>
      <div style={{ alignSelf: 'center' }}>
        <DeckCoverStack
          key={`${deck.slug}-${deck.previewLayers}-${deck.hasThumb}`}
          slug={deck.slug}
          port={port}
          previewLayers={deck.previewLayers}
          hovered={hovered}
        />
      </div>
    </button>
  );
}
