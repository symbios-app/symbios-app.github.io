// Wat de gebruiker zelf vastlegt, bewaard in de eigen browser: volglijst, beheermaatregelen,
// waarschuwingsgrenzen, geüploade metingen, kaartweergave en standaardkeuzes.
import { useSyncExternalStore } from 'react';
import type { RainUnit, TemperatureUnit, WindUnit } from '../../shared/units';
import type { AirLimits } from '../../shared/score';
import type { ForecastMethod } from '../../shared/forecast';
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
/** De tabbalk van het dashboard ingeklapt (alleen het gekozen tabblad zichtbaar), onthouden in deze browser. */
export const tabbarFolded = createStore<boolean>('symbios:tabbalk-in', false);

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

/**
 * Standaardkeuzes die overal gelden zolang de URL niets anders zegt (Instellingen → Geavanceerd). Een gedeelde link
 * met een expliciete keuze toont altijd hetzelfde; zonder keuze geldt de standaard van wie kijkt.
 */
export type Defaults = {
  /**
   * De ene tijdkeuze van een gebiedspagina: toestand, tegels, kaart, soorten en grafieken (zie
   * docs/decisions/029-een-tijdkeuze.md). Dag, week, maand en jaar zijn ook het venster van de toestand.
   */
  period: DefaultPeriod;
  /** Stapgrootte in grafieken. */
  step: DefaultStep;
  /** Voorspellen: methode, hoe ver vooruit (maanden) en hoeveel jaren verleden ('0' = alles). De band is altijd 95%. */
  method: ForecastMethod;
  horizon: '3' | '6' | '12' | '24';
  base: '3' | '5' | '0';
  /** Advieswaarden en beheermaatregelen in grafieken. */
  reference: boolean;
  measures: boolean;
  /** Waar de waardeas begint: bij 0 (niet bij temperatuur, pH en hoogtes) of rond de waarden. */
  axis: 'zero' | 'values';
  /** De weersverwachting als stippellijn, en een meetstation als tweede lijn naast het model. */
  outlook: boolean;
  stations: boolean;
  /** "Eerdere jaren" standaard aan in een grafiek. */
  years: boolean;
  /** Technische details: waar gemeten (modelcel, afstand), r-waarden, uitleg van vensters en gewichten. */
  details: boolean;
  /** Tekstgrootte en beweging (zoals het apparaat, of altijd minder). */
  text: 'normal' | 'large' | 'larger';
  motion: 'system' | 'reduce';
  /** Achtergrond van de kaarten, en welke lagen op de gebiedskaart standaard aan staan. */
  basemap: 'map' | 'photo';
  showWells: boolean;
  showObservations: boolean;
  showFires: boolean;
  /** Grondwater als diepte onder maaiveld of als stand ten opzichte van NAP (alleen BRO-putten). */
  groundwater: 'depth' | 'level';
  /** Eenheden in beeld (shared/units.ts); de score en downloads blijven metrisch. */
  temperature: TemperatureUnit;
  wind: WindUnit;
  rain: RainUnit;
  /** De score: luchtgrenzen en gewicht per thema (0–100, stappen van 5; 0 = telt niet mee). */
  air: AirLimits;
  weightAir: number;
  weightWater: number;
  weightSoil: number;
  weightClimate: number;
};
export type DefaultPeriod = 'day' | 'week' | 'month' | 'year' | '5year' | 'all';
export type DefaultStep = 'auto' | 'day' | 'week' | 'month' | 'year';
export const DEFAULT_STEPS: DefaultStep[] = ['auto', 'day', 'week', 'month', 'year'];
export const DEFAULT_PERIODS: DefaultPeriod[] = ['day', 'week', 'month', 'year', '5year', 'all'];
export const FORECAST_METHODS: ForecastMethod[] = ['auto', 'seasonalAnomaly', 'seasonalTrend', 'holtWinters', 'movingAverage', 'linear'];
export const DEFAULTS: Defaults = {
  period: 'week', step: 'auto',
  method: 'auto', horizon: '12', base: '0', reference: true, measures: true,
  axis: 'zero', outlook: true, stations: true, years: false, details: false, text: 'normal', motion: 'system',
  basemap: 'map', showWells: true, showObservations: true, showFires: true, groundwater: 'depth',
  temperature: 'C', wind: 'kmh', rain: 'mm',
  air: 'who', weightAir: 35, weightWater: 35, weightSoil: 15, weightClimate: 15,
};

/** Gewichten per thema: 0 tot 100 in stappen van 5. */
export const WEIGHTS = Array.from({ length: 21 }, (_, i) => i * 5);
const ALLOWED: { [K in keyof Defaults]: readonly Defaults[K][] } = {
  period: DEFAULT_PERIODS, step: DEFAULT_STEPS,
  method: FORECAST_METHODS, horizon: ['3', '6', '12', '24'], base: ['3', '5', '0'],
  reference: [true, false], measures: [true, false],
  axis: ['zero', 'values'], outlook: [true, false], stations: [true, false], years: [false, true], details: [false, true],
  text: ['normal', 'large', 'larger'], motion: ['system', 'reduce'], basemap: ['map', 'photo'],
  showWells: [true, false], showObservations: [true, false], showFires: [true, false], groundwater: ['depth', 'level'],
  temperature: ['C', 'F'], wind: ['kmh', 'ms', 'bft', 'mph'], rain: ['mm', 'inch'],
  air: ['who', 'eu2030', 'eu'], weightAir: WEIGHTS, weightWater: WEIGHTS, weightSoil: WEIGHTS, weightClimate: WEIGHTS,
};

/** Wat er bewaard is, aangevuld en gecontroleerd: een oude of kapotte waarde valt terug op de standaard. */
export function cleanDefaults(stored: Partial<Defaults> | null | undefined): Defaults {
  const out = { ...DEFAULTS };
  // Van vóór de ene tijdkeuze: de periodebalk, anders het venster van de score.
  const old = stored as { range?: unknown; score?: unknown } | null | undefined;
  const earlier = [old?.range, old?.score].find((v) => (DEFAULT_PERIODS as unknown[]).includes(v)) as DefaultPeriod | undefined;
  if (earlier && stored?.period === undefined) out.period = earlier;
  for (const key of Object.keys(DEFAULTS) as (keyof Defaults)[]) {
    const value = stored?.[key];
    if ((ALLOWED[key] as readonly unknown[]).includes(value)) (out as Record<string, unknown>)[key] = value;
  }
  // Minstens één thema telt mee in de score; alles op 0 is de standaard.
  if (!out.weightAir && !out.weightWater && !out.weightSoil && !out.weightClimate) {
    Object.assign(out, { weightAir: DEFAULTS.weightAir, weightWater: DEFAULTS.weightWater, weightSoil: DEFAULTS.weightSoil, weightClimate: DEFAULTS.weightClimate });
  }
  return out;
}

export const defaults = createStore<Partial<Defaults>>('symbios:standaard', {});
let lastStored: Partial<Defaults> | undefined;
let lastClean = DEFAULTS;
const cleanOnce = (stored: Partial<Defaults>) => {
  if (stored !== lastStored) { lastStored = stored; lastClean = cleanDefaults(stored); }
  return lastClean;
};
/** De standaardkeuzes, als hook (werkt bij als ze veranderen) en los. */
export const useDefaults = () => cleanOnce(defaults.use());
export const currentDefaults = () => cleanOnce(defaults.get());
export const setDefaults = (part: Partial<Defaults>) => defaults.set(cleanDefaults({ ...currentDefaults(), ...part }));
export const resetDefaults = () => defaults.set({});
