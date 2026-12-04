// Maandreeks van een meetwaarde, voor analyse en verbanden.
import { monthly, type Month } from '../../../shared/monthly';
import type { Series } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { today } from './useSources';

/** Maandreeks van een variabele; de jaarreeks (soorten) is hier niet bruikbaar. */
export function monthlyOf(series: Series): Month[] {
  const variable = VARIABLES[series.variable];
  return monthly(series.points, variable.aggregate, today(), variable.frequency === 'month' ? 'month' : 'day');
}
