import { create } from 'zustand';
import type { DeckMeta } from '../../main/ipc';

export interface GalleryState {
  decks: DeckMeta[];
  isLoading: boolean;
  lastError: string | null;
  refresh: () => Promise<void>;
}

export const useGalleryStore = create<GalleryState>((set) => ({
  decks: [],
  isLoading: false,
  lastError: null,
  refresh: async () => {
    set({ isLoading: true, lastError: null });
    try {
      const decks = await window.electronAPI.galleryList();
      set({ decks, isLoading: false });
    } catch (err) {
      set({ isLoading: false, lastError: String(err) });
    }
  },
}));
