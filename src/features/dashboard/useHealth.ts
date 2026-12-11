import { useMemo } from 'react';
import { closeEnough, health, type Dated, type HealthOptions, type ScoreWindow } from '../../../shared/score';
import { AIR_STATION_MAX_KM } from '../../../shared/stations';
import type { StationAir } from '../../data/live/luchtmeetnet';
import type { Series, VariableId } from '../../data/types';

/** Reeksen naar de invoer van de score: de punten, wat te ver van het gebied gemeten is en de breedtegraad. */
export function scoreInput(
  series: Partial<Record<VariableId, Series>>, latitude?: number, references?: HealthOptions['references'], stations: StationAir[] = [],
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
  return { points, options: { far, latitude, references, members } satisfies HealthOptions };
}

export function useHealth(
  series: Partial<Record<VariableId, Series>>, until: string, window: ScoreWindow = 'year', latitude?: number, references?: HealthOptions['references'],
  stations?: StationAir[],
) {
  return useMemo(() => {
    const { points, options } = scoreInput(series, latitude, references, stations);
    return health(points, until, { ...options, window });
  }, [series, until, window, latitude, references, stations]);
}
