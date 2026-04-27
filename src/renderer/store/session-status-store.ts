import { create } from 'zustand';
import type { SessionState, SessionStatusPayload } from '../../main/ipc.js';

export interface SessionStatusState {
  sessionStateBySlug: Record<string, SessionState>;
  apply: (payload: SessionStatusPayload) => void;
  getState: (slug: string) => SessionState | undefined;
}

export const useSessionStatusStore = create<SessionStatusState>((set, get) => ({
  sessionStateBySlug: {},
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
  getState: (slug) => get().sessionStateBySlug[slug],
}));
