import { create } from 'zustand';
import type { Turn } from '../components/workspace/turns/types';

interface TranscriptStoreState {
  historyBySlug: Record<string, Turn[]>;
  sessionStartBySlug: Record<string, number>;
  hydrate: (slug: string, turns: Turn[]) => void;
  markFreshSessionStart: (slug: string, timestamp: number) => void;
  clear: (slug: string) => void;
}

export const useTranscriptStore = create<TranscriptStoreState>((set) => ({
  historyBySlug: {},
  sessionStartBySlug: {},
  hydrate: (slug, turns) =>
    set((state) => ({
      historyBySlug: {
        ...state.historyBySlug,
        [slug]: turns,
      },
    })),
  markFreshSessionStart: (slug, timestamp) =>
    set((state) => ({
      sessionStartBySlug: {
        ...state.sessionStartBySlug,
        [slug]: timestamp,
      },
    })),
  clear: (slug) =>
    set((state) => {
      const { [slug]: _history, ...historyBySlug } = state.historyBySlug;
      const { [slug]: _sessionStart, ...sessionStartBySlug } = state.sessionStartBySlug;
      return { historyBySlug, sessionStartBySlug };
    }),
}));
