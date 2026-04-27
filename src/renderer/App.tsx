import type { ReactElement } from 'react';
import { Titlebar } from './components/chrome/Titlebar';

/**
 * App shell — Phase 3 SHELL-02 / SHELL-03.
 *
 * View routing is wired in Plan 06 (`src/renderer/store/app-shell.ts`).
 * This file currently renders the chrome + an aurora-desktop interior background
 * with a placeholder content area. Plan 06 swaps the placeholder for the
 * BootstrapView / GalleryView / WorkspaceView switch.
 */
export default function App(): ReactElement {
  // PLAN-06-PLACEHOLDER: replace with Zustand view selector.
  const view = 'gallery' as const;
  const deckTitle: string | undefined = undefined;

  const onBackToGallery = (): void => {
    /* PLAN-06-PLACEHOLDER: useAppShellStore.getState().setView('gallery') */
  };
  const onCreateNew = (): void => {
    /* PLAN-06-PLACEHOLDER: open composer */
  };

  return (
    <>
      <div className="aurora-desktop" aria-hidden="true" />
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh',
          color: 'var(--ink)',
        }}
      >
        <Titlebar
          view={view}
          {...(deckTitle ? { deckTitle } : {})}
          onBackToGallery={onBackToGallery}
          onCreateNew={onCreateNew}
        />
        <main
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--paper)',
          }}
        >
          {/* PLAN-06-PLACEHOLDER: <BootstrapView/> | <GalleryView/> | <WorkspaceView/> */}
          <span style={{ font: '400 14px var(--sans-font)', color: 'var(--muted)' }}>
            Phase 3 shell ready — views wired in Plan 06
          </span>
        </main>
      </div>
    </>
  );
}
