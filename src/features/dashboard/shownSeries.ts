// Wat de lezer van een reeks ziet, los van wat de score gebruikt: grondwater als diepte onder maaiveld (standaard) of als
// stand ten opzichte van NAP (Instellingen → Eenheden). De score rekent altijd met de diepte.
import { useMemo } from 'react';
import { depthToLevel } from '../../../shared/units';
import { useDefaults } from '../../data/local';
import type { Series } from '../../data/types';

/** De grondwaterstand ten opzichte van NAP; null zonder maaiveldhoogte (alleen de BRO heeft die). */
export function asLevel(series: Series): Series | null {
  if (series.variable !== 'groundwater' || series.unit !== 'm -mv' || series.ground === undefined) return null;
  const ground = series.ground;
  return {
    ...series, unit: 'm NAP', members: undefined,
    points: series.points.map((p) => ({ ...p, value: +depthToLevel(ground, p.value).toFixed(3) })),
  };
}

/** De reeks zoals hij getoond wordt; `missingGround`: NAP gekozen, maar deze put heeft geen maaiveldhoogte. */
export function useShownSeries<T extends Series | undefined>(series: T): { series: T; missingGround: boolean } {
  const { groundwater } = useDefaults();
  return useMemo(() => {
    if (groundwater !== 'level' || !series || series.variable !== 'groundwater') return { series, missingGround: false };
    const level = asLevel(series);
    return level ? { series: level as T, missingGround: false } : { series, missingGround: true };
  }, [series, groundwater]);
}
