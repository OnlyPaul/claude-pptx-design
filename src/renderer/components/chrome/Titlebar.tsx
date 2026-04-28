import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { BackToGalleryButton } from './BackToGalleryButton';
import { useWorkspaceStore } from '../../store/workspace-store';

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
  const settingsTooltipFlashTs = useWorkspaceStore((state) => state.settingsTooltipFlashTs);
  const [showSettingsHint, setShowSettingsHint] = useState(false);

  useEffect(() => {
    if (!settingsTooltipFlashTs) return;
    setShowSettingsHint(true);
    const timer = window.setTimeout(() => setShowSettingsHint(false), 1500);
    return () => window.clearTimeout(timer);
  }, [settingsTooltipFlashTs]);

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
      <div
        style={{
          minWidth: 120,
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          position: 'relative',
        }}
      >
        <button
          type="button"
          disabled
          title="Settings coming in a later version"
          style={{
            width: 28,
            height: 28,
            borderRadius: 999,
            border: '1px solid var(--rule)',
            opacity: 0.6,
            background: 'rgba(255,255,255,0.72)',
            color: 'var(--muted)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'not-allowed',
            WebkitAppRegion: 'no-drag',
          }}
        >
          <span aria-hidden="true" style={{ fontSize: 14 }}>
            ⚙
          </span>
        </button>
        {showSettingsHint ? (
          <div
            role="status"
            style={{
              position: 'absolute',
              right: 36,
              top: '50%',
              transform: 'translateY(-50%)',
              borderRadius: 999,
              border: '1px solid var(--rule)',
              background: 'rgba(255,255,255,0.94)',
              color: 'var(--ink)',
              font: '500 11px/1 var(--sans-font)',
              padding: '7px 10px',
              whiteSpace: 'nowrap',
            }}
          >
            Settings coming in a later version
          </div>
        ) : null}
      </div>
    </header>
  );
}
