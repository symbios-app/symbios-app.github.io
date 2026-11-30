import { useMemo } from 'react';
import { closeEnough, health, type Dated, type HealthOptions, type ScoreWindow } from '../../../shared/score';
import type { Series, VariableId } from '../../data/types';

/** Reeksen naar de invoer van de score: de punten, en wat te ver van het gebied gemeten is. */
export function scoreInput(series: Partial<Record<VariableId, Series>>) {
  const points: Record<string, Dated[]> = {};
  const far: Record<string, number> = {};
  for (const [id, s] of Object.entries(series) as [VariableId, Series][]) {
    points[id] = s.points;
    if (!closeEnough(s.where, s.resolution_m) && s.where?.km != null) far[id] = s.where.km;
  }
  return { points, options: { far } satisfies HealthOptions };
}

export function useHealth(series: Partial<Record<VariableId, Series>>, until: string, window: ScoreWindow = 'year') {
  return useMemo(() => {
    const { points, options } = scoreInput(series);
    return health(points, until, { ...options, window });
  }, [series, until, window]);
}
