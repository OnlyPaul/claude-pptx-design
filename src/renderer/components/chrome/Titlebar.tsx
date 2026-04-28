import type { CSSProperties, ReactElement } from 'react';
import { BackToGalleryButton } from './BackToGalleryButton';

type ChromeStyle = CSSProperties & {
  WebkitAppRegion?: 'drag' | 'no-drag';
  WebkitBackdropFilter?: string;
};

export interface TitlebarProps {
  view: 'bootstrap' | 'gallery' | 'fresh' | 'workspace';
  deckTitle?: string;
  onBackToGallery: () => void;
}

export function Titlebar({
  view,
  deckTitle,
  onBackToGallery,
}: TitlebarProps): ReactElement {
  const isMac = navigator.userAgent.includes('Mac');
  const height = isMac ? 38 : 44;
  const showBack = view !== 'workspace' && view !== 'bootstrap';

  const headerStyle: ChromeStyle = {
    position: 'sticky',
    top: 0,
    zIndex: 20,
    flexShrink: 0,
    height,
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    justifyContent: 'space-between',
    padding: isMac ? '0 20px 0 80px' : '0 20px',
    background:
      'linear-gradient(180deg, rgba(255, 255, 255, 0.88), rgba(245, 246, 249, 0.94))',
    backdropFilter: 'blur(24px) saturate(1.5)',
    WebkitBackdropFilter: 'blur(24px) saturate(1.5)',
    borderBottom: '0.5px solid var(--rule)',
    boxShadow: '0 6px 20px rgba(14, 17, 25, 0.04)',
    WebkitAppRegion: 'drag',
  };

  return (
    <header style={headerStyle}>
      <div style={{ minWidth: 120, WebkitAppRegion: 'no-drag' } as ChromeStyle}>
        <BackToGalleryButton onClick={onBackToGallery} visible={showBack} />
      </div>
      <div
        style={{
          flex: 1,
          textAlign: 'center',
          font: '400 12px var(--mono-font)',
          color: 'var(--muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
        }}
      >
        {view === 'workspace' && deckTitle
          ? deckTitle
          : view === 'fresh'
            ? (
                <>
                  claude-pptx-design{' '}
                  <span style={{ color: 'var(--ink)', fontWeight: 600 }}>· New presentation</span>
                </>
              )
            : 'claude-pptx-design'}
      </div>
      <div style={{ minWidth: 120 }} />
    </header>
  );
}
