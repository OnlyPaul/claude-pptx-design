import { useEffect, type ReactElement } from 'react';
import { BootstrapView } from './components/bootstrap/BootstrapView';
import { Titlebar } from './components/chrome/Titlebar';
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
  const deckTitle = activeSlug ?? undefined;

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
          onBackToGallery={goToGallery}
          onCreateNew={() => {
            // Plan 07 owns the gallery surface and new-deck affordance.
            setView('gallery');
          }}
        />
        <main
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            background: view === 'bootstrap' ? 'var(--paper)' : 'transparent',
          }}
        >
          {view === 'bootstrap' && <BootstrapView onAllRequiredGreen={onAllRequiredGreen} />}
          {view === 'gallery' && (
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--paper)',
                font: '400 14px var(--sans-font)',
              }}
            >
              Gallery placeholder — wired in Plan 07
            </div>
          )}
          {view === 'workspace' && (
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--paper)',
                font: '400 14px var(--sans-font)',
              }}
            >
              Workspace placeholder for slug={activeSlug ?? '(none)'} — wired in Plan 08
            </div>
          )}
        </main>
      </div>
    </>
  );
}

void useAppShellStore.getState().openWorkspaceForSlug;
