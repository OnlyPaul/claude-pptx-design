import { useEffect, type ReactElement } from 'react';
import { useAppShellStore } from '../../store/app-shell';
import { useGalleryStore } from '../../store/gallery-store';
import { DeckCard } from './DeckCard';
import { EmptyState } from './EmptyState';

interface GalleryViewProps {
  onCreateNew: () => void;
}

export function GalleryView({ onCreateNew }: GalleryViewProps): ReactElement {
  const decks = useGalleryStore((state) => state.decks);
  const isLoading = useGalleryStore((state) => state.isLoading);
  const refresh = useGalleryStore((state) => state.refresh);
  const openWorkspaceForSlug = useAppShellStore((state) => state.openWorkspaceForSlug);

  useEffect(() => {
    void refresh();
  }, [refresh]);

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
        padding: '32px',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: 32,
          maxWidth: 1440,
          margin: '0 auto',
        }}
      >
        {decks.map((deck) => (
          <DeckCard key={deck.slug} deck={deck} onOpen={openWorkspaceForSlug} />
        ))}
      </div>
    </main>
  );
}
