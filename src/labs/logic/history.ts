// Undo and redo for the circuit editor. Pure reducer plus a small hook.
// Continuous edits (dragging a component) are merged into one step by
// passing the same `group` key.
import { useCallback, useReducer } from 'react';

export type History<T> = { past: T[]; present: T; future: T[]; group?: string };

export type HistoryAction<T> =
  | { type: 'set'; value: T; group?: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; value: T };

const LIMIT = 100;

export function historyReducer<T>(h: History<T>, a: HistoryAction<T>): History<T> {
  switch (a.type) {
    case 'set':
      if (a.value === h.present) return h;
      if (a.group && a.group === h.group) return { ...h, present: a.value };
      return { past: [...h.past, h.present].slice(-LIMIT), present: a.value, future: [], group: a.group };
    case 'undo':
      if (!h.past.length) return h;
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], group: undefined };
    case 'redo':
      if (!h.future.length) return h;
      return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), group: undefined };
    case 'reset':
      return { past: [], present: a.value, future: [] };
  }
}

export function useHistory<T>(initial: () => T) {
  const [h, dispatch] = useReducer(historyReducer<T>, undefined, () => ({ past: [], present: initial(), future: [] }));
  return {
    value: h.present,
    set: useCallback((value: T, group?: string) => dispatch({ type: 'set', value, group }), []),
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    reset: useCallback((value: T) => dispatch({ type: 'reset', value }), []),
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
  };
}
