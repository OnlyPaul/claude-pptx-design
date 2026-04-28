import { useState, type ReactElement } from 'react';

import { CoverFallback } from './CoverFallback';

const STACK_SHADOW =
  '0 1px 2px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.10), 0 0 0 0.5px rgba(0,0,0,0.08)';

function slideUrl(port: number, slug: string, slideIndex: number): string {
  return `http://127.0.0.1:${port}/${encodeURIComponent(slug)}/screenshots/slide-${String(slideIndex).padStart(2, '0')}.png`;
}

interface DeckCoverStackProps {
  slug: string;
  port: number | null;
  previewLayers: number;
  hovered: boolean;
}

/** Fan-out thumbs from `design/components/gallery.jsx` — back slides painted first; slide 01 on top. */
export function DeckCoverStack({
  slug,
  port,
  previewLayers,
  hovered,
}: DeckCoverStackProps): ReactElement {
  const [leadFailed, setLeadFailed] = useState(false);
  const showImages = port !== null && previewLayers > 0 && !leadFailed;

  if (!showImages) {
    return (
      <div style={{ position: 'relative', height: 200, width: '100%' }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 4,
            overflow: 'hidden',
            boxShadow: STACK_SHADOW,
          }}
        >
          <CoverFallback slug={slug} />
        </div>
      </div>
    );
  }

  const n = Math.min(previewLayers, 3);
  const slideNums: number[] = [];
  for (let s = n; s >= 1; s--) slideNums.push(s);

  return (
    <div style={{ position: 'relative', height: 200, width: '100%' }}>
      {slideNums.map((slideNum, stackPos) => {
        const idx = stackPos;
        const offset = hovered ? idx * 18 : idx * 6;
        const rotate = hovered ? idx * 2.5 - 2 : idx * 0.8 - 0.4;
        return (
          <div
            key={slideNum}
            style={{
              position: 'absolute',
              inset: 0,
              transform: `translate(${offset}px, ${-offset * 0.5}px) rotate(${rotate}deg)`,
              transition: 'transform 320ms cubic-bezier(0.2, 0.7, 0.2, 1)',
              zIndex: stackPos + 1,
              borderRadius: 4,
              overflow: 'hidden',
              boxShadow: STACK_SHADOW,
            }}
          >
            <img
              src={slideUrl(port, slug, slideNum)}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              onError={() => {
                if (slideNum === 1) setLeadFailed(true);
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
