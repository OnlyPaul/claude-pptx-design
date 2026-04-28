import { create } from 'zustand';

export type AppView = 'bootstrap' | 'gallery' | 'fresh' | 'workspace';

export interface AppShellState {
  view: AppView;
  activeSlug: string | null;
  setView: (view: AppView) => void;
  setActiveSlug: (slug: string | null) => void;
  openWorkspaceForSlug: (slug: string) => void;
  goToGallery: () => void;
}

export const useAppShellStore = create<AppShellState>((set) => ({
  view: 'bootstrap',
  activeSlug: null,
  setView: (view) => set({ view }),
  setActiveSlug: (activeSlug) => set({ activeSlug }),
  openWorkspaceForSlug: (slug) => set({ view: 'workspace', activeSlug: slug }),
  goToGallery: () => set({ view: 'gallery' }),
}));
