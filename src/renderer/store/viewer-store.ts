// src/renderer/store/viewer-store.ts
//
// Zustand store for viewer state (D-44, LIVE-02).
//
// - slideIndexBySlug — restored on every WS reload via App.tsx onLoad handler
// - currentPort     — set by onServerReady IPC subscription, used to build iframe src
//
// Phase 2 only — Phase 3 may swap this for a zutron-bridged store (RESEARCH A3).

import { create } from 'zustand';

export interface ViewerState {
  slideIndexBySlug: Record<string, number>;
  currentPort: number | null;
  /** D-100 — current pager index per slug, driven by deck-stage:slide events. */
  currentSlideIndexBySlug: Record<string, number>;
  /** D-100 — total slide count per slug, reported by the deck-stage:slide bridge. */
  slideTotalBySlug: Record<string, number>;
  deckNavigationBySlug: Record<
    string,
    { seq: number; label?: string; index?: number; direction?: 'prev' | 'next' }
  >;
  setSlideIndex: (slug: string, index: number) => void;
  getSlideIndex: (slug: string) => number;
  setPort: (port: number) => void;
  /** D-100 — atomic update of pager index + total for a slug. */
  setSlidePagerState: (slug: string, index: number, total: number) => void;
  requestDeckNavigation: (
    slug: string,
    target: { label?: string; index?: number; direction?: 'prev' | 'next' },
  ) => void;
}

export const useViewerStore = create<ViewerState>((set, get) => ({
  slideIndexBySlug: {},
  currentPort: null,
  currentSlideIndexBySlug: {},
  slideTotalBySlug: {},
  deckNavigationBySlug: {},
  setSlideIndex: (slug, index) =>
    set((s) => ({
      slideIndexBySlug: { ...s.slideIndexBySlug, [slug]: index },
    })),
  getSlideIndex: (slug) => get().slideIndexBySlug[slug] ?? 0,
  setPort: (port) => set({ currentPort: port }),
  setSlidePagerState: (slug, index, total) =>
    set((s) => ({
      currentSlideIndexBySlug: { ...s.currentSlideIndexBySlug, [slug]: index },
      slideTotalBySlug: { ...s.slideTotalBySlug, [slug]: total },
    })),
  requestDeckNavigation: (slug, target) =>
    set((s) => ({
      deckNavigationBySlug: {
        ...s.deckNavigationBySlug,
        [slug]: {
          seq: (s.deckNavigationBySlug[slug]?.seq ?? 0) + 1,
          ...target,
        },
      },
    })),
}));
