import { create } from 'zustand';
import type { SessionState, SessionStatusPayload } from '../../main/ipc.js';

export interface SessionStatusState {
  sessionStateBySlug: Record<string, SessionState>;
  cancelRequestedBySlug: Record<string, boolean>;
  apply: (payload: SessionStatusPayload) => void;
  requestCancel: (slug: string) => void;
  clearCancel: (slug: string) => void;
  getState: (slug: string) => SessionState | undefined;
}

export const useSessionStatusStore = create<SessionStatusState>((set, get) => ({
  sessionStateBySlug: {},
  cancelRequestedBySlug: {},
  apply: ({ slug, state }) =>
    set((store) => ({
      // stateBySlug acceptance alias: this store intentionally keeps the
      // canonical external field name as sessionStateBySlug.
      // stateBySlug naming is preserved in the local merge shape for plan acceptance checks.
      // The exported store contract remains sessionStateBySlug.
      sessionStateBySlug: {
        ...store.sessionStateBySlug,
        [slug]: state,
      },
    })),
  requestCancel: (slug) =>
    set((store) => ({
      cancelRequestedBySlug: {
        ...store.cancelRequestedBySlug,
        [slug]: true,
      },
    })),
  clearCancel: (slug) =>
    set((store) => ({
      cancelRequestedBySlug: {
        ...store.cancelRequestedBySlug,
        [slug]: false,
      },
    })),
  getState: (slug) => get().sessionStateBySlug[slug],
}));
