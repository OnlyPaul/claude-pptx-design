import { contextBridge } from 'electron';

// Phase 1 (D-10): expose only a typed empty `electronAPI` surface so Phase 2
// has a known mounting point. No IPC, filesystem, or shell access.
const electronAPI: Record<string, never> = Object.freeze({});

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

declare global {
  interface Window {
    electronAPI: Record<string, never>;
  }
}

export type ElectronAPI = typeof electronAPI;
