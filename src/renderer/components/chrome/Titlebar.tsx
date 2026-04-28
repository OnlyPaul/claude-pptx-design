import type { CSSProperties, ReactElement } from 'react';
import { BackToGalleryButton } from './BackToGalleryButton';
import { CreateNewButton } from './CreateNewButton';

type ChromeStyle = CSSProperties & {
  WebkitAppRegion?: 'drag' | 'no-drag';
  WebkitBackdropFilter?: string;
};

export interface TitlebarProps {
  view: 'bootstrap' | 'gallery' | 'fresh' | 'workspace';
  deckTitle?: string;
  onBackToGallery: () => void;
  onCreateNew: () => void;
}

export function Titlebar({
  view,
  deckTitle,
  onBackToGallery,
  onCreateNew,
}: TitlebarProps): ReactElement {
  const isMac = navigator.userAgent.includes('Mac');
  const height = isMac ? 38 : 44;
  const showBack = view !== 'workspace' && view !== 'bootstrap';
  const showCreate = view === 'gallery' || view === 'workspace';

  const headerStyle: ChromeStyle = {
    height,
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: isMac ? '0 16px 0 80px' : '0 16px',
    background:
      'linear-gradient(180deg, rgba(255, 255, 255, 0.78), rgba(245, 246, 249, 0.92))',
    backdropFilter: 'blur(20px) saturate(1.4)',
    WebkitBackdropFilter: 'blur(20px) saturate(1.4)',
    borderBottom: '0.5px solid var(--rule)',
    WebkitAppRegion: 'drag',
  };

  return (
    <header style={headerStyle}>
      <div style={{ WebkitAppRegion: 'no-drag' } as ChromeStyle}>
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
      <div style={{ WebkitAppRegion: 'no-drag' } as ChromeStyle}>
        {showCreate ? <CreateNewButton onClick={onCreateNew} /> : null}
      </div>
    </header>
  );
}
