import { create } from 'zustand';
import { MAX_DEV_LOG_LINES } from '@/shared/devRunnerUtils';
import type {
  DevActionResult,
  DevLogEntry,
  DevRunnerSnapshot,
  DevRunnerStatus,
  TrackedDevProcess,
} from '@/shared/types';

interface DevRunnerStoreState {
  folderPath: string | null;
  status: DevRunnerStatus;
  pid: number | null;
  exitCode: number | null;
  detectedUrl: string | null;
  errorMessage: string | null;
  logs: DevLogEntry[];
  runningProcesses: TrackedDevProcess[];
  consoleOpen: boolean;
  isBusy: boolean;

  applySnapshot: (snapshot: DevRunnerSnapshot) => void;
  appendLogEntries: (folderPath: string, entries: DevLogEntry[]) => void;
  syncStatus: (folderPath: string) => Promise<void>;
  refreshRunningProcesses: () => Promise<void>;
  killTrackedProcess: (pid: number) => Promise<void>;
  killAllTrackedProcesses: () => Promise<void>;
  start: (folderPath: string) => Promise<DevActionResult | null>;
  stop: (folderPath: string) => Promise<DevActionResult | null>;
  restart: (folderPath: string) => Promise<DevActionResult | null>;
  clearLogs: (folderPath: string) => Promise<void>;
  toggleConsole: () => void;
  setConsoleOpen: (open: boolean) => void;
  reset: () => void;
}

function sameFolder(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  return a.replace(/[\\/]+$/, '').toLowerCase() === b.replace(/[\\/]+$/, '').toLowerCase();
}

export function mergeDevLogEntries(
  existing: DevLogEntry[],
  incoming: DevLogEntry[],
  maxLines = MAX_DEV_LOG_LINES,
): DevLogEntry[] {
  if (incoming.length === 0) return existing;
  const lastId = existing.length > 0 ? existing[existing.length - 1].id : -1;
  let prevId = lastId;
  let strictlyIncreasing = true;
  for (let i = 0; i < incoming.length; i += 1) {
    if (incoming[i].id <= prevId) {
      strictlyIncreasing = false;
      break;
    }
    prevId = incoming[i].id;
  }

  let fresh: DevLogEntry[];
  if (strictlyIncreasing) {
    fresh = incoming;
  } else {
    const existingIds = new Set<number>();
    for (let i = 0; i < existing.length; i += 1) {
      existingIds.add(existing[i].id);
    }
    fresh = [];
    for (let i = 0; i < incoming.length; i += 1) {
      const entry = incoming[i];
      if (!existingIds.has(entry.id)) {
        existingIds.add(entry.id);
        fresh.push(entry);
      }
    }
  }

  if (fresh.length === 0) return existing;
  const combined = [...existing, ...fresh];
  return combined.length > maxLines ? combined.slice(combined.length - maxLines) : combined;
}

export const useDevRunnerStore = create<DevRunnerStoreState>((set, get) => ({
  folderPath: null,
  status: 'idle',
  pid: null,
  exitCode: null,
  detectedUrl: null,
  errorMessage: null,
  logs: [],
  runningProcesses: [],
  consoleOpen: false,
  isBusy: false,

  applySnapshot: (snapshot) => {
    const prevStatus = get().status;
    set({
      folderPath: snapshot.folderPath,
      status: snapshot.status,
      pid: snapshot.pid,
      exitCode: snapshot.exitCode,
      detectedUrl: snapshot.detectedUrl,
      errorMessage: snapshot.errorMessage,
      logs: snapshot.logs,
    });
    if (
      snapshot.status !== prevStatus &&
      (snapshot.status === 'running' ||
        snapshot.status === 'stopped' ||
        snapshot.status === 'error')
    ) {
      void get().refreshRunningProcesses();
    }
  },

  appendLogEntries: (folderPath, entries) => {
    if (entries.length === 0) return;
    set((state) => {
      if (state.folderPath && !sameFolder(state.folderPath, folderPath)) {
        return state;
      }
      const logs = mergeDevLogEntries(state.logs, entries, MAX_DEV_LOG_LINES);
      if (logs === state.logs) return state;
      return {
        folderPath,
        logs,
      };
    });
  },

  syncStatus: async (folderPath) => {
    if (!window.vcmApi?.devGetStatus) return;
    try {
      const snapshot = await window.vcmApi.devGetStatus(folderPath);
      get().applySnapshot(snapshot);
    } catch {
      // Keep current renderer state if IPC lookup fails transiently.
    }
  },

  refreshRunningProcesses: async () => {
    if (!window.vcmApi?.devListRunning) return;
    try {
      const processes = await window.vcmApi.devListRunning();
      set({ runningProcesses: processes });
    } catch {
      // Ignore transient IPC errors.
    }
  },

  killTrackedProcess: async (pid) => {
    if (!window.vcmApi?.devKillProcess) return;
    set({ isBusy: true });
    try {
      const res = await window.vcmApi.devKillProcess(pid);
      set({ runningProcesses: res.processes });
      const activeFolder = get().folderPath;
      if (activeFolder) {
        await get().syncStatus(activeFolder);
      }
    } finally {
      set({ isBusy: false });
    }
  },

  killAllTrackedProcesses: async () => {
    if (!window.vcmApi?.devKillAll) return;
    set({ isBusy: true });
    try {
      const res = await window.vcmApi.devKillAll();
      set({ runningProcesses: res.processes });
      const activeFolder = get().folderPath;
      if (activeFolder) {
        await get().syncStatus(activeFolder);
      }
    } finally {
      set({ isBusy: false });
    }
  },

  start: async (folderPath) => {
    if (!window.vcmApi?.devStart) return null;
    set({ consoleOpen: true, isBusy: true, folderPath });
    try {
      const res = await window.vcmApi.devStart(folderPath);
      get().applySnapshot(res.snapshot);
      await get().refreshRunningProcesses();
      return res;
    } finally {
      set({ isBusy: false });
    }
  },

  stop: async (folderPath) => {
    if (!window.vcmApi?.devStop) return null;
    set({ isBusy: true });
    try {
      const res = await window.vcmApi.devStop(folderPath);
      get().applySnapshot(res.snapshot);
      await get().refreshRunningProcesses();
      return res;
    } finally {
      set({ isBusy: false });
    }
  },

  restart: async (folderPath) => {
    if (!window.vcmApi?.devRestart) return null;
    set({ consoleOpen: true, isBusy: true, folderPath });
    try {
      const res = await window.vcmApi.devRestart(folderPath);
      get().applySnapshot(res.snapshot);
      await get().refreshRunningProcesses();
      return res;
    } finally {
      set({ isBusy: false });
    }
  },

  clearLogs: async (folderPath) => {
    if (!window.vcmApi?.devClearLogs) return;
    const snapshot = await window.vcmApi.devClearLogs(folderPath);
    get().applySnapshot(snapshot);
  },

  toggleConsole: () => set((state) => ({ consoleOpen: !state.consoleOpen })),

  setConsoleOpen: (consoleOpen) => set({ consoleOpen }),

  reset: () => {
    set({
      folderPath: null,
      status: 'idle',
      pid: null,
      exitCode: null,
      detectedUrl: null,
      errorMessage: null,
      logs: [],
      consoleOpen: false,
      isBusy: false,
    });
    void get().refreshRunningProcesses();
  },
}));
