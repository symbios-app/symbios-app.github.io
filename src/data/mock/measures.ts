// Verzonnen beheermaatregelen. Hun effect zit in de voorbeeldreeksen, zodat je het in grafieken kunt zien.
import { daysBetween } from '../../../shared/dates';
import type { AreaType, Measure, MeasureKind } from '../types';
import { seeded } from './random';

const KINDS: Record<AreaType, MeasureKind[]> = {
  heide: ['sodCutting', 'grazing', 'mowing', 'rewetting'],
  bos: ['thinning', 'grazing', 'rewetting'],
  stuifzand: ['sodCutting', 'thinning', 'grazing'],
  laagveen: ['mowing', 'rewetting'],
  hoogveen: ['rewetting', 'mowing', 'grazing'],
  rivier: ['grazing', 'mowing', 'thinning'],
};
const SEASON: Record<MeasureKind, number> = { mowing: 7, sodCutting: 10, rewetting: 4, grazing: 5, thinning: 11 };

export function measuresFor(slug: string, type: AreaType, hectares: number, until: string): Measure[] {
  const random = seeded(`measures:${slug}`);
  const kinds = KINDS[type];
  const out: Measure[] = [];
  // Om het andere jaar of vaker, vanaf 2017.
  for (let year = 2017; year <= Number(until.slice(0, 4)); year += random.next() < 0.45 ? 2 : 1) {
    const kind = random.pick(kinds);
    const day = 1 + Math.floor(random.next() * 27);
    const date = `${year}-${String(SEASON[kind]).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const size = Math.max(2, Math.round(hectares * random.between(0.004, 0.03)));
    if (date <= until) out.push({ id: `${slug}-${date}`, date, kind, hectares: size });
  }
  return out;
}

/** 0 vóór de maatregel, daarna oplopend naar 1 in `build` dagen en (optioneel) weer uitdovend. */
function effect(measures: Measure[], kind: MeasureKind, date: string, build: number, fade?: number) {
  let sum = 0;
  for (const m of measures) {
    if (m.kind !== kind || m.date > date) continue;
    const days = daysBetween(m.date, date);
    sum += Math.min(1, days / build) * (fade ? Math.exp(-Math.max(0, days - build) / fade) : 1);
  }
  return sum;
}

export const measureEffect = {
  /** Meter dat de grondwaterstand ondieper wordt. */
  groundwater: (m: Measure[], date: string) => 0.07 * effect(m, 'rewetting', date, 300),
  /** kg N/ha/jr minder in de bodem. */
  nitrogen: (m: Measure[], date: string) => 2.2 * effect(m, 'sodCutting', date, 60, 900) + 0.5 * effect(m, 'grazing', date, 365, 1400),
  ph: (m: Measure[], date: string) => 0.09 * effect(m, 'sodCutting', date, 180, 1500),
  species: (m: Measure[], date: string) =>
    7 * effect(m, 'mowing', date, 200, 500) + 6 * effect(m, 'grazing', date, 365, 900) + 5 * effect(m, 'thinning', date, 365, 900),
};
