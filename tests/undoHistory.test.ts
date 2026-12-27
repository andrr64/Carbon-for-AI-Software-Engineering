import { describe, expect, it } from 'vitest';
import {
  HISTORY_COALESCE_MS,
  MAX_UNDO_HISTORY,
  createEmptyHistoryState,
  popRedo,
  popUndo,
  pushHistorySnapshot,
} from '../src/shared/undoHistory';

describe('undoHistory', () => {
  it('supports basic push, undo, and redo', () => {
    let history = createEmptyHistoryState<string>();
    history = pushHistorySnapshot(history, 'v0', { now: 100 });
    history = pushHistorySnapshot(history, 'v1', { now: 1000 });

    const u1 = popUndo(history, 'v2');
    expect(u1.restored).toBe('v1');
    expect(u1.nextState.past).toEqual(['v0']);
    expect(u1.nextState.future).toEqual(['v2']);

    const u2 = popUndo(u1.nextState, 'v1');
    expect(u2.restored).toBe('v0');
    expect(u2.nextState.past).toEqual([]);
    expect(u2.nextState.future).toEqual(['v2', 'v1']);

    const u3 = popUndo(u2.nextState, 'v0');
    expect(u3.restored).toBeNull();

    const r1 = popRedo(u2.nextState, 'v0');
    expect(r1.restored).toBe('v1');
    expect(r1.nextState.past).toEqual(['v0']);
    expect(r1.nextState.future).toEqual(['v2']);
  });

  it('clears redo stack when a new edit is pushed', () => {
    let history = createEmptyHistoryState<number>();
    history = pushHistorySnapshot(history, 1, { now: 100 });
    const undone = popUndo(history, 2);
    expect(undone.nextState.future).toEqual([2]);

    const branched = pushHistorySnapshot(undone.nextState, 1, { now: 200 });
    expect(branched.future).toEqual([]);
    expect(branched.past).toEqual([1]);
  });

  it('enforces maximum stack size', () => {
    let history = createEmptyHistoryState<number>();
    for (let i = 0; i < MAX_UNDO_HISTORY + 15; i += 1) {
      history = pushHistorySnapshot(history, i, { now: i * 1000 });
    }
    expect(history.past.length).toBe(MAX_UNDO_HISTORY);
    expect(history.past[0]).toBe(15);
    expect(history.past[history.past.length - 1]).toBe(MAX_UNDO_HISTORY + 14);
  });

  it('coalesces rapid edits with the same coalesceKey within the window', () => {
    let history = createEmptyHistoryState<string>();
    history = pushHistorySnapshot(history, 'initial', {
      coalesceKey: 'page:p1',
      now: 1000,
    });
    history = pushHistorySnapshot(history, 't', {
      coalesceKey: 'page:p1',
      now: 1000 + HISTORY_COALESCE_MS - 100,
    });
    expect(history.past).toEqual(['initial']);

    // Different key pushes a separate snapshot
    history = pushHistorySnapshot(history, 'te', {
      coalesceKey: 'page:p2',
      now: 1000 + HISTORY_COALESCE_MS,
    });
    expect(history.past).toEqual(['initial', 'te']);

    // Same key after window expires pushes a separate snapshot
    history = pushHistorySnapshot(history, 'tex', {
      coalesceKey: 'page:p2',
      now: 1000 + HISTORY_COALESCE_MS * 2 + 50,
    });
    expect(history.past).toEqual(['initial', 'te', 'tex']);
  });

  it('skips invoking lazy snapshot factory while coalescing', () => {
    let cloneCalls = 0;
    const makeSnapshot = (value: string) => () => {
      cloneCalls += 1;
      return value;
    };

    let history = createEmptyHistoryState<string>();
    history = pushHistorySnapshot(history, makeSnapshot('initial'), {
      coalesceKey: 'page:p1',
      now: 1000,
    });
    expect(cloneCalls).toBe(1);

    history = pushHistorySnapshot(history, makeSnapshot('second-ignored'), {
      coalesceKey: 'page:p1',
      now: 1000 + HISTORY_COALESCE_MS - 50,
    });
    expect(cloneCalls).toBe(1);
    expect(history.past).toEqual(['initial']);

    history = pushHistorySnapshot(history, makeSnapshot('after-window'), {
      coalesceKey: 'page:p1',
      now: 1000 + HISTORY_COALESCE_MS * 2 + 10,
    });
    expect(cloneCalls).toBe(2);
    expect(history.past).toEqual(['initial', 'after-window']);
  });
});
