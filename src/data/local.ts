// Wat de gebruiker zelf vastlegt, bewaard in de eigen browser: volglijst en beheermaatregelen.
import { useSyncExternalStore } from 'react';
import type { Measure, MeasureKind } from './types';

export type Followed = { ref: string; name: string };

function createStore<T>(key: string, fallback: T) {
  let value: T | undefined;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (value === undefined) {
      try {
        value = JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
      } catch {
        value = fallback;
      }
    }
    return value as T;
  };
  const set = (next: T) => {
    value = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* opslag vol of geblokkeerd: geldt dan alleen nu */
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  /** Alleen voor tests: opnieuw uit de opslag lezen. */
  const reset = () => { value = undefined; };
  return { get, set, reset, use: () => useSyncExternalStore(subscribe, get) };
}

export const followed = createStore<Followed[]>('symbios:volglijst', []);
export const measures = createStore<Record<string, Measure[]>>('symbios:maatregelen', {});

export function toggleFollow(area: Followed) {
  const list = followed.get();
  followed.set(list.some((a) => a.ref === area.ref) ? list.filter((a) => a.ref !== area.ref) : [...list, { ref: area.ref, name: area.name }]);
}

const NONE: Measure[] = [];
export const useMeasures = (ref: string) => measures.use()[ref] ?? NONE;

export function addMeasure(ref: string, date: string, kind: MeasureKind, note: string) {
  const all = measures.get();
  const list = [...(all[ref] ?? []), { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, date, kind, note: note.trim().slice(0, 200) }];
  measures.set({ ...all, [ref]: list.sort((a, b) => a.date.localeCompare(b.date)) });
}

export function removeMeasure(ref: string, id: string) {
  const all = measures.get();
  measures.set({ ...all, [ref]: (all[ref] ?? []).filter((m) => m.id !== id) });
}
