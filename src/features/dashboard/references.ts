// Advieswaarden die op deze plek anders zijn dan de standaard (ammoniak: zie shared/ammonia.ts). De score, de grafieken
// en de tegels lezen ze hier, zodat overal dezelfde grens staat.
import { createContext, useContext } from 'react';
import { INDICATORS, withAirLimits, type AirLimits } from '../../../shared/score';
import { useDefaults } from '../../data/local';
import type { VariableId } from '../../data/types';

/** De standaard advies- of kritische waarde van een variabele, als die er is (lucht: de gekozen grenzen). */
export function guidelineOf(variable: VariableId, air: AirLimits = 'who') {
  const found = INDICATORS.find((i) => i.variable === variable);
  const indicator = found && withAirLimits(found, air);
  return indicator?.method === 'norm' ? indicator.reference : null;
}

export type PlaceReferences = Partial<Record<VariableId, number>>;
export const PlaceReferencesContext = createContext<PlaceReferences>({});
export const usePlaceReferences = () => useContext(PlaceReferencesContext);

/** De advieswaarde van een variabele op deze plek. */
export function useGuideline(variable: VariableId) {
  const own = usePlaceReferences()[variable];
  const base = guidelineOf(variable, useDefaults().air);
  return base && own !== undefined ? { ...base, max: own } : base;
}
