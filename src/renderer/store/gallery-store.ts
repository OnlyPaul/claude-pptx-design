import { create } from 'zustand';
import type { DeckMeta } from '../../main/ipc';

export type GalleryFilter = 'all' | 'recent' | 'has-design-system' | 'with-notes';

export interface RegressionBanner {
  severity: 'warn' | 'err';
  message: string;
}

export interface GalleryState {
  decks: DeckMeta[];
  isLoading: boolean;
  lastError: string | null;
  filter: GalleryFilter;
  searchQuery: string;
  regressionBanner: RegressionBanner | null;
  filteredDecks: DeckMeta[];
  refresh: () => Promise<void>;
  setFilter: (filter: GalleryFilter) => void;
  setSearchQuery: (query: string) => void;
  setRegressionBanner: (banner: RegressionBanner | null) => void;
}

function applyFilter(decks: DeckMeta[], filter: GalleryFilter, query: string): DeckMeta[] {
  let result = decks;
  if (filter === 'recent') {
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    result = result.filter((deck) => deck.mtime > oneDayAgo);
  } else if (filter === 'has-design-system') {
    result = result.filter((deck) => deck.designSystem !== null);
  } else if (filter === 'with-notes') {
    result = result.filter((deck) => deck.hasNotes);
  }

  const normalized = query.trim().toLowerCase();
  if (!normalized) return result;

  return result.filter((deck) => {
    const haystacks = [
      deck.slug,
      deck.designSystem ?? '',
      deck.slideCount !== null ? String(deck.slideCount) : '',
    ];
    return haystacks.some((value) => value.toLowerCase().includes(normalized));
  });
}

export const useGalleryStore = create<GalleryState>((set) => ({
  decks: [],
  isLoading: false,
  lastError: null,
  filter: 'all',
  searchQuery: '',
  regressionBanner: null,
  filteredDecks: [],
  refresh: async () => {
    set({ isLoading: true, lastError: null });
    try {
      const decks = await window.electronAPI.galleryList();
      set((state) => ({
        decks,
        isLoading: false,
        filteredDecks: applyFilter(decks, state.filter, state.searchQuery),
      }));
    } catch (err) {
      set({ isLoading: false, lastError: String(err) });
    }
  },
  setFilter: (filter) =>
    set((state) => ({
      filter,
      filteredDecks: applyFilter(state.decks, filter, state.searchQuery),
    })),
  setSearchQuery: (searchQuery) =>
    set((state) => ({
      searchQuery,
      filteredDecks: applyFilter(state.decks, state.filter, searchQuery),
    })),
  setRegressionBanner: (regressionBanner) => set({ regressionBanner }),
}));
