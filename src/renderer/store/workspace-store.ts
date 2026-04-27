import { create } from 'zustand';

export type ViewerStateName = 'EMPTY' | 'MOUNTED' | 'ERROR';

export interface WorkspaceState {
  workspaceSplit: number;
  isFirstMessageBySlug: Record<string, boolean>;
  includesSpeakerNotesBySlug: Record<string, boolean>;
  viewerStateBySlug: Record<string, ViewerStateName>;
  viewerLastErrorPathBySlug: Record<string, string>;
  setWorkspaceSplit: (ratio: number) => void;
  setIsFirstMessage: (slug: string, isFirst: boolean) => void;
  setSpeakerNotes: (slug: string, on: boolean) => void;
  setViewerState: (slug: string, state: ViewerStateName, errorPath?: string) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  workspaceSplit: 0.38,
  isFirstMessageBySlug: {},
  includesSpeakerNotesBySlug: {},
  viewerStateBySlug: {},
  viewerLastErrorPathBySlug: {},
  setWorkspaceSplit: (workspaceSplit) => set({ workspaceSplit }),
  setIsFirstMessage: (slug, isFirst) =>
    set((state) => ({
      isFirstMessageBySlug: {
        ...state.isFirstMessageBySlug,
        [slug]: isFirst,
      },
    })),
  setSpeakerNotes: (slug, on) =>
    set((state) => ({
      includesSpeakerNotesBySlug: {
        ...state.includesSpeakerNotesBySlug,
        [slug]: on,
      },
    })),
  setViewerState: (slug, viewerState, errorPath) =>
    set((state) => ({
      viewerStateBySlug: {
        ...state.viewerStateBySlug,
        [slug]: viewerState,
      },
      viewerLastErrorPathBySlug:
        errorPath !== undefined
          ? {
              ...state.viewerLastErrorPathBySlug,
              [slug]: errorPath,
            }
          : viewerState === 'ERROR'
            ? state.viewerLastErrorPathBySlug
            : {
                ...state.viewerLastErrorPathBySlug,
                [slug]: '',
              },
    })),
}));
