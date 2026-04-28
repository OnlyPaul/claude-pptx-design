import { useEffect, type ReactElement } from 'react';
import { useAppShellStore } from '../../store/app-shell';
import { useGalleryStore } from '../../store/gallery-store';
import { useViewerStore } from '../../store/viewer-store';
import { DeckRow } from './DeckRow';
import { EmptyState } from './EmptyState';
import { FilterRail } from './FilterRail';
import { Masthead } from './Masthead';
import { VerifierBanner } from './VerifierBanner';

interface GalleryViewProps {
  onCreateNew: () => void;
}

export function GalleryView({ onCreateNew }: GalleryViewProps): ReactElement {
  const decks = useGalleryStore((state) => state.decks);
  const filteredDecks = useGalleryStore((state) => state.filteredDecks);
  const isLoading = useGalleryStore((state) => state.isLoading);
  const filter = useGalleryStore((state) => state.filter);
  const searchQuery = useGalleryStore((state) => state.searchQuery);
  const regressionBanner = useGalleryStore((state) => state.regressionBanner);
  const refresh = useGalleryStore((state) => state.refresh);
  const setFilter = useGalleryStore((state) => state.setFilter);
  const setSearchQuery = useGalleryStore((state) => state.setSearchQuery);
  const setRegressionBanner = useGalleryStore((state) => state.setRegressionBanner);
  const openExistingWorkspaceForSlug = useAppShellStore(
    (state) => state.openExistingWorkspaceForSlug,
  );
  const port = useViewerStore((state) => state.currentPort);
  const setPort = useViewerStore((state) => state.setPort);

  useEffect(() => {
    if (port !== null) return;
    void window.electronAPI.serverGetPort().then((p) => setPort(p));
  }, [port, setPort]);

  useEffect(() => {
    void refresh();
    const offRegression = window.electronAPI.onBootstrapRegressionDetected((payload) => {
      setRegressionBanner({ severity: payload.severity, message: payload.message });
    });
    const offStatus = window.electronAPI.onBootstrapStatus((payload) => {
      if (payload.ok) {
        setRegressionBanner(null);
      }
    });
    return () => {
      offRegression();
      offStatus();
    };
  }, [refresh, setRegressionBanner]);

  if (isLoading && decks.length === 0) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--muted-soft)',
          font: '400 14px var(--sans-font)',
        }}
      >
        Loading decks…
      </div>
    );
  }

  if (decks.length === 0) {
    return <EmptyState onCreateNew={onCreateNew} />;
  }

  return (
    <main
      aria-label="Gallery"
      style={{
        flex: 1,
        overflow: 'auto',
        background: 'var(--paper)',
      }}
    >
      <div
        style={{
          padding: '56px 64px 0',
          maxWidth: 1280,
          margin: '0 auto',
        }}
      >
        <Masthead deckCount={decks.length} onCreateNew={onCreateNew} />
        {regressionBanner ? (
          <VerifierBanner
            severity={regressionBanner.severity}
            message={regressionBanner.message}
            onReRunCheck={() => {
              void window.electronAPI.bootstrapProbe().then((status) => {
                if (status.ok) {
                  setRegressionBanner(null);
                }
              });
            }}
          />
        ) : null}
        <FilterRail
          activeFilter={filter}
          searchQuery={searchQuery}
          onFilterChange={setFilter}
          onSearchChange={setSearchQuery}
        />
      </div>
      <div
        style={{
          padding: '0 64px 80px',
          maxWidth: 1280,
          margin: '0 auto',
        }}
      >
        {filteredDecks.length === 0 ? (
          <div
            style={{
              padding: '64px 0',
              textAlign: 'center',
              color: 'var(--muted)',
              font: '400 14px var(--sans-font)',
            }}
          >
            No decks match your filter.
            <button
              type="button"
              className="btn-ghost"
              style={{ marginLeft: 8, padding: '6px 12px', fontSize: 12 }}
              onClick={() => {
                setFilter('all');
                setSearchQuery('');
              }}
            >
              Clear
            </button>
          </div>
        ) : (
          filteredDecks.map((deck, index) => (
            <DeckRow
              key={deck.slug}
              deck={deck}
              index={index + 1}
              port={port}
              onOpen={openExistingWorkspaceForSlug}
            />
          ))
        )}
      </div>
    </main>
  );
}
