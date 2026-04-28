import { create } from 'zustand';

export type AppView = 'bootstrap' | 'gallery' | 'fresh' | 'workspace';

export interface AppShellState {
  view: AppView;
  activeSlug: string | null;
  openExistingSlug: string | null;
  setView: (view: AppView) => void;
  setActiveSlug: (slug: string | null) => void;
  openWorkspaceForSlug: (slug: string) => void;
  openExistingWorkspaceForSlug: (slug: string) => void;
  clearOpenExistingSlug: (slug: string) => void;
  goToGallery: () => void;
}

export const useAppShellStore = create<AppShellState>((set) => ({
  view: 'bootstrap',
  activeSlug: null,
  openExistingSlug: null,
  setView: (view) => set({ view }),
  setActiveSlug: (activeSlug) => set({ activeSlug }),
  openWorkspaceForSlug: (slug) => set({ view: 'workspace', activeSlug: slug }),
  openExistingWorkspaceForSlug: (slug) =>
    set({ view: 'workspace', activeSlug: slug, openExistingSlug: slug }),
  clearOpenExistingSlug: (slug) =>
    set((state) => ({
      openExistingSlug: state.openExistingSlug === slug ? null : state.openExistingSlug,
    })),
  goToGallery: () => set({ view: 'gallery' }),
}));
