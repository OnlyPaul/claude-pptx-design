import { create } from 'zustand';
import type {
  BootstrapInstallDonePayload,
  BootstrapInstallLinePayload,
  BootstrapStatusPayload,
  DepName,
} from '../../main/ipc.js';

export type InstallStatus = 'idle' | 'installing' | 'installed' | 'failed';

export interface InstallLogLine {
  ts: number;
  line: string;
  stream: 'stdout' | 'stderr';
}

export interface BootstrapState {
  status: BootstrapStatusPayload | null;
  installStatusByDep: Partial<Record<DepName, InstallStatus>>;
  installLogByDep: Partial<Record<DepName, InstallLogLine[]>>;
  expandedDeps: Set<DepName>;
  setStatus: (status: BootstrapStatusPayload) => void;
  setInstallStatus: (dep: DepName, status: InstallStatus) => void;
  appendInstallLine: (payload: BootstrapInstallLinePayload) => void;
  clearInstallLog: (dep: DepName) => void;
  onInstallDone: (payload: BootstrapInstallDonePayload) => void;
  toggleExpanded: (dep: DepName) => void;
}

const MAX_LOG_PER_DEP = 200;

function pushBounded(list: InstallLogLine[], entry: InstallLogLine): InstallLogLine[] {
  const next = list.length >= MAX_LOG_PER_DEP ? list.slice(-(MAX_LOG_PER_DEP - 1)) : list.slice();
  next.push(entry);
  return next;
}

function deriveInstallStatus(status: BootstrapStatusPayload): Partial<Record<DepName, InstallStatus>> {
  return Object.fromEntries(
    status.deps.map((dep) => [dep.name, dep.status === 'ok' ? 'installed' : 'idle']),
  ) as Partial<Record<DepName, InstallStatus>>;
}

export const useBootstrapStore = create<BootstrapState>((set) => ({
  status: null,
  installStatusByDep: {},
  installLogByDep: {},
  expandedDeps: new Set<DepName>(),
  setStatus: (status) =>
    set((state) => ({
      status,
      installStatusByDep: {
        ...state.installStatusByDep,
        ...deriveInstallStatus(status),
      },
    })),
  setInstallStatus: (dep, status) =>
    set((state) => ({
      installStatusByDep: { ...state.installStatusByDep, [dep]: status },
    })),
  appendInstallLine: (payload) =>
    set((state) => ({
      installLogByDep: {
        ...state.installLogByDep,
        [payload.dep]: pushBounded(state.installLogByDep[payload.dep] ?? [], {
          ts: Date.now(),
          line: payload.line,
          stream: payload.stream,
        }),
      },
    })),
  clearInstallLog: (dep) =>
    set((state) => ({
      installLogByDep: { ...state.installLogByDep, [dep]: [] },
    })),
  onInstallDone: (payload) =>
    set((state) => ({
      installStatusByDep: {
        ...state.installStatusByDep,
        [payload.dep]: payload.ok ? 'installed' : 'failed',
      },
    })),
  toggleExpanded: (dep) =>
    set((state) => {
      const next = new Set(state.expandedDeps);
      if (next.has(dep)) {
        next.delete(dep);
      } else {
        next.add(dep);
      }
      return { expandedDeps: next };
    }),
}));
