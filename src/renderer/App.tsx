import { useEffect, type ReactElement } from 'react';
import { BootstrapView } from './components/bootstrap/BootstrapView';
import { Titlebar } from './components/chrome/Titlebar';
import { GalleryView } from './components/gallery/GalleryView';
import { Composer } from './components/workspace/Composer';
import { WorkspaceView } from './components/workspace/WorkspaceView';
import { useAppShellStore } from './store/app-shell';
import { useSessionStatusStore } from './store/session-status-store';

/**
 * App shell — Phase 3.
 * Routing per D-69. The app-shell store controls bootstrap/gallery/workspace
 * view selection, while session-status-store caches the per-slug warm state
 * used by Plans 07 and 08.
 */
export default function App(): ReactElement {
  const view = useAppShellStore((state) => state.view);
  const activeSlug = useAppShellStore((state) => state.activeSlug);
  const setView = useAppShellStore((state) => state.setView);
  const goToGallery = useAppShellStore((state) => state.goToGallery);
  const applySessionStatus = useSessionStatusStore((state) => state.apply);

  useEffect(() => {
    const offBootstrapStatus = window.electronAPI.onBootstrapStatus((payload) => {
      if (!payload.ok && useAppShellStore.getState().view === 'workspace') return;
      setView(payload.ok ? 'gallery' : 'bootstrap');
    });
    const offSessionStatus = window.electronAPI.onSessionStatus(applySessionStatus);

    return () => {
      offBootstrapStatus();
      offSessionStatus();
    };
  }, [applySessionStatus, setView]);

  const onAllRequiredGreen = (): void => setView('gallery');
  const onCreateNewDeck = (): void => {
    useAppShellStore.getState().setActiveSlug(null);
    useAppShellStore.getState().setView('fresh');
  };
  const deckTitle = activeSlug ?? undefined;

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        color: 'var(--ink)',
        background: 'var(--paper)',
      }}
    >
      <Titlebar
        view={view}
        {...(deckTitle ? { deckTitle } : {})}
        onBackToGallery={goToGallery}
        onCreateNew={onCreateNewDeck}
      />
      <main
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--paper)',
        }}
      >
        {view === 'bootstrap' && <BootstrapView onAllRequiredGreen={onAllRequiredGreen} />}
        {view === 'gallery' && <GalleryView onCreateNew={onCreateNewDeck} />}
        {view === 'fresh' && <Composer />}
        {view === 'workspace' && <WorkspaceView />}
      </main>
    </div>
  );
}

void useAppShellStore.getState().openWorkspaceForSlug;
