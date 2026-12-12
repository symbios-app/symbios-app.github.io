// Maandreeks van een meetwaarde, voor analyse en verbanden.
import { monthly, type Month } from '../../../shared/monthly';
import type { Series } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { today } from './useSources';

/** Bewaard per reeks: komt er een bron bij, dan hoeven de andere maandreeksen niet opnieuw. */
const memo = new WeakMap<Series, { day: string; months: Month[] }>();

/** Maandreeks van een variabele; de jaarreeks (soorten) is hier niet bruikbaar. */
export function monthlyOf(series: Series): Month[] {
  const day = today();
  const kept = memo.get(series);
  if (kept?.day === day) return kept.months;
  const variable = VARIABLES[series.variable];
  const months = monthly(series.points, variable.aggregate, day, variable.frequency === 'month' ? 'month' : 'day');
  memo.set(series, { day, months });
  return months;
}
