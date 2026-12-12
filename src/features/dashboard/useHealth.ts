import { useMemo } from 'react';
import { useLocale, useMessages } from '../../app/preferences';
import { formatValue } from '../../charts/format';
import { THEME_WEIGHTS, closeEnough, health, percents, type Dated, type HealthOptions, type ScoreWindow, type ThemeWeights } from '../../../shared/score';
import { AIR_STATION_MAX_KM } from '../../../shared/stations';
import type { StationAir } from '../../data/live/luchtmeetnet';
import type { Series, VariableId } from '../../data/types';
import { currentDefaults, useDefaults, type Defaults } from '../../data/local';

/** Luchtgrenzen en gewichten per thema uit Instellingen → Score. */
export function scoreSettings(d: Defaults): { air: Defaults['air']; weights: ThemeWeights } {
  return { air: d.air, weights: { air: d.weightAir, water: d.weightWater, soil: d.weightSoil, climate: d.weightClimate } };
}

/** Wijkt de score af van de standaard (andere luchtgrenzen of gewichten)? Dan zegt de toestand dat. */
export function customScore(d: Defaults) {
  const { air, weights } = scoreSettings(d);
  return air !== 'who' || (Object.keys(THEME_WEIGHTS) as (keyof ThemeWeights)[]).some((t) => weights[t] !== Math.round(THEME_WEIGHTS[t] * 100));
}

/** De instellingen voor de score, voor componenten (opnieuw rekenen als ze veranderen). */
export function useScoreSettings() {
  const d = useDefaults();
  const { air, weights } = scoreSettings(d);
  const { air: a, water, soil, climate } = weights;
  return useMemo(() => ({ air, weights: { air: a, water, soil, climate } }), [air, a, water, soil, climate]);
}

/** Reeksen naar de invoer van de score: de punten, wat te ver van het gebied gemeten is en de breedtegraad. */
export function scoreInput(
  series: Partial<Record<VariableId, Series>>, latitude?: number, references?: HealthOptions['references'], stations: StationAir[] = [],
  settings = scoreSettings(currentDefaults()),
) {
  const points: Record<string, Dated[]> = {};
  const far: Record<string, number> = {};
  const members: Record<string, Dated[][]> = {};
  for (const [id, s] of Object.entries(series) as [VariableId, Series][]) {
    points[id] = s.points;
    // Meetpunten dicht genoeg bij het gebied gaan allemaal mee; dan maakt het niet uit hoe ver de getoonde reeks ligt.
    if (s.members?.length) members[id] = s.members;
    else if (!closeEnough(s.where, s.resolution_m) && s.where?.km != null) far[id] = s.where.km;
  }
  // Een luchtmeetstation tot 25 km is een eigen maatstaf naast het model (shared/score.ts: input `<stof>@station`).
  for (const s of stations) if (s.km <= AIR_STATION_MAX_KM && s.points.length) points[`${s.variable}@station`] = s.points;
  return { points, options: { far, latitude, references, members, ...settings } satisfies HealthOptions };
}

export function useHealth(
  series: Partial<Record<VariableId, Series>>, until: string, window: ScoreWindow = 'year', latitude?: number, references?: HealthOptions['references'],
  stations?: StationAir[],
) {
  const settings = useScoreSettings();
  return useMemo(() => {
    const { points, options } = scoreInput(series, latitude, references, stations, settings);
    return health(points, until, { ...options, window });
  }, [series, until, window, latitude, references, stations, settings]);
}

/** De gewichten als deel van het geheel, in woorden: "lucht 35%, water 35%, bodem 15%, klimaat en weer 15%". */
export function useWeightText() {
  const t = useMessages();
  const locale = useLocale();
  const { weights } = useScoreSettings();
  const themes = Object.keys(THEME_WEIGHTS) as (keyof ThemeWeights)[];
  const sum = themes.reduce((a, th) => a + weights[th], 0);
  // Op hele procenten, samen precies 100 (5, 5 en 5 is 34%, 33% en 33%, niet drie keer 33%).
  const shares = percents(themes.map((th) => (sum ? weights[th] / sum : 0)), 1);
  return themes.map((th, i) => `${t.themes[th].toLowerCase()} ${formatValue(shares[i], '%', 0, locale)}`).join(', ');
}
