import type { VcmProject } from './types';

export const MAX_UNDO_HISTORY = 50;
export const HISTORY_COALESCE_MS = 650;

export interface UndoHistoryState<T> {
  past: T[];
  future: T[];
  lastCoalesceKey: string | null;
  lastPushedAt: number;
}

export function createEmptyHistoryState<T>(): UndoHistoryState<T> {
  return {
    past: [],
    future: [],
    lastCoalesceKey: null,
    lastPushedAt: 0,
  };
}

export function cloneProjectSnapshot(project: VcmProject): VcmProject {
  if (typeof structuredClone === 'function') {
    return structuredClone(project);
  }
  return JSON.parse(JSON.stringify(project)) as VcmProject;
}

export function pushHistorySnapshot<T>(
  state: UndoHistoryState<T>,
  previousSnapshot: T | (() => T),
  options?: {
    coalesceKey?: string;
    now?: number;
    maxSize?: number;
  },
): UndoHistoryState<T> {
  const now = options?.now ?? Date.now();
  const maxSize = options?.maxSize ?? MAX_UNDO_HISTORY;
  const coalesceKey = options?.coalesceKey ?? null;

  if (
    coalesceKey !== null &&
    coalesceKey === state.lastCoalesceKey &&
    state.past.length > 0 &&
    now - state.lastPushedAt <= HISTORY_COALESCE_MS
  ) {
    return {
      past: state.past,
      future: [],
      lastCoalesceKey: coalesceKey,
      lastPushedAt: now,
    };
  }

  const resolvedSnapshot =
    typeof previousSnapshot === 'function'
      ? (previousSnapshot as () => T)()
      : previousSnapshot;

  const nextPast =
    state.past.length >= maxSize
      ? [...state.past.slice(state.past.length - maxSize + 1), resolvedSnapshot]
      : [...state.past, resolvedSnapshot];

  return {
    past: nextPast,
    future: [],
    lastCoalesceKey: coalesceKey,
    lastPushedAt: now,
  };
}

export function popUndo<T>(
  state: UndoHistoryState<T>,
  currentSnapshot: T,
  maxSize = MAX_UNDO_HISTORY,
): { nextState: UndoHistoryState<T>; restored: T | null } {
  if (state.past.length === 0) {
    return { nextState: state, restored: null };
  }

  const restored = state.past[state.past.length - 1];
  const nextPast = state.past.slice(0, -1);
  const nextFuture =
    state.future.length >= maxSize
      ? [...state.future.slice(state.future.length - maxSize + 1), currentSnapshot]
      : [...state.future, currentSnapshot];

  return {
    nextState: {
      past: nextPast,
      future: nextFuture,
      lastCoalesceKey: null,
      lastPushedAt: 0,
    },
    restored,
  };
}

export function popRedo<T>(
  state: UndoHistoryState<T>,
  currentSnapshot: T,
  maxSize = MAX_UNDO_HISTORY,
): { nextState: UndoHistoryState<T>; restored: T | null } {
  if (state.future.length === 0) {
    return { nextState: state, restored: null };
  }

  const restored = state.future[state.future.length - 1];
  const nextFuture = state.future.slice(0, -1);
  const nextPast =
    state.past.length >= maxSize
      ? [...state.past.slice(state.past.length - maxSize + 1), currentSnapshot]
      : [...state.past, currentSnapshot];

  return {
    nextState: {
      past: nextPast,
      future: nextFuture,
      lastCoalesceKey: null,
      lastPushedAt: 0,
    },
    restored,
  };
}
