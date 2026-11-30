// Wat de gebruiker zelf vastlegt, bewaard in de eigen browser: volglijst, beheermaatregelen,
// waarschuwingsgrenzen en geüploade metingen.
import { useSyncExternalStore } from 'react';
import type { Operator } from '../../shared/threshold';
import type { Measure, MeasureKind, VariableId } from './types';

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

export type Threshold = { id: string; ref: string; area: string; variable: VariableId; operator: Operator; limit: number };
export const thresholds = createStore<Threshold[]>('symbios:drempels', []);
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

export const addThreshold = (threshold: Omit<Threshold, 'id'>) => thresholds.set([...thresholds.get(), { ...threshold, id: newId() }]);
export const removeThreshold = (id: string) => thresholds.set(thresholds.get().filter((t) => t.id !== id));

export type Upload = {
  id: string; ref: string; area: string; name: string; unit: string; uploaded: string;
  points: { observed_at: string; value: number }[];
};
export const uploads = createStore<Upload[]>('symbios:uploads', []);

/** Geeft false als de browser het niet kon bewaren (opslag vol), zodat de gebruiker dat hoort. */
export function addUpload(upload: Omit<Upload, 'id'>) {
  const next = [...uploads.get(), { ...upload, id: newId() }];
  uploads.set(next);
  try {
    return (localStorage.getItem('symbios:uploads')?.length ?? 0) >= JSON.stringify(next).length;
  } catch {
    return false;
  }
}
export const removeUpload = (id: string) => uploads.set(uploads.get().filter((u) => u.id !== id));

/** Hoe omgevingskaarten getekend worden: rechthoeken (met vervaging 0–100) en/of punten. */
export type MapStyle = { cells: boolean; points: boolean; fade: number };
export const DEFAULT_MAP_STYLE: MapStyle = { cells: true, points: false, fade: 0 };
export const mapStyle = createStore<MapStyle>('symbios:kaartweergave', DEFAULT_MAP_STYLE);

/** Altijd minstens één van beide aan; vervaging tussen 0 en 100. */
export function setMapStyle(part: Partial<MapStyle>) {
  const next = { ...DEFAULT_MAP_STYLE, ...mapStyle.get(), ...part };
  if (!next.cells && !next.points) return;
  mapStyle.set({ ...next, fade: Math.max(0, Math.min(100, Math.round(next.fade))) });
}
