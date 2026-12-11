// Het verschil tussen twee reeksen in woorden: wat je ziet (met de getallen), wat dat voor dit soort meetwaarde
// betekent, wanneer de pieken vallen, of ze samen op en neer gaan, en waar je op moet letten.
import type { Contrast, Gap, Mode, Pattern, Size } from '../../../shared/contrast';
import type { VariableId } from '../../data/types';
import type { Messages } from '../../i18n';

/** Soorten meetwaarden met dezelfde uitleg: wat een hoge of lage waarde betekent en waar het verschil vandaan komt. */
export type Kind = 'soilWater' | 'depth' | 'rain' | 'dry' | 'warm' | 'air' | 'humid' | 'wind' | 'sun' | 'count' | 'green';

export const KIND_OF: Record<VariableId, Kind> = {
  soilMoisture: 'soilWater', deepSoilMoisture: 'soilWater', groundwater: 'depth',
  precipitation: 'rain', waterBalance: 'rain', riverDischarge: 'rain', droughtDeficit: 'dry', evaporation: 'dry', fireRisk: 'dry', fires: 'dry',
  temperature: 'warm', maxTemperature: 'warm', minTemperature: 'warm', soilTemperature: 'warm', sunshine: 'sun',
  ammonia: 'air', nitrogenDioxide: 'air', pm25: 'air', humidity: 'humid', wind: 'wind',
  observations: 'count', speciesCount: 'count', ndvi: 'green', ndmi: 'green',
};

/** Waar de lezer op moet letten. */
export type Caveat = { id: 'sameCell' | 'model'; km: number } | { id: 'wells' };

export type Explanation = {
  what: string;
  meaning: string;
  timing: string | null;
  together: string | null;
  caveats: string[];
};

const ORDER: Size[] = ['same', 'somewhat', 'much'];
const largest = (...gaps: Gap[]) => gaps.reduce<Size>((s, g) => (ORDER.indexOf(g.size) > ORDER.indexOf(s) ? g.size : s), 'same');

/** Afstand in km tussen twee punten (bol). */
export function distanceKm(p: { lat: number; lon: number }, q: { lat: number; lon: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin(((q.lat - p.lat) * rad) / 2) ** 2
    + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin(((q.lon - p.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export type ExplainInput = {
  /** a is het vertrekpunt (de eerste plek of het andere jaar), b wordt ertegenover beschreven. */
  a: string;
  b: string;
  kind: Kind;
  mode: Mode;
  /** Een waarde met eenheid. */
  value: (v: number) => string;
  /** Een getal zonder eenheid (correlatie). */
  number: (v: number, digits: number) => string;
  monthName: (month: number) => string;
  caveats: Caveat[];
};

export function explain(result: Contrast | 'tooFew', input: ExplainInput, e: Messages['compare']['explain']): Explanation | string {
  if (result === 'tooFew') return e.tooFew(input.mode === 'places' ? 12 : 3);
  const { a, b, kind, mode, value } = input;
  const words = e.kinds[kind];
  const { level, lows, peaks, pattern } = result;
  const size = (s: Size) => (s === 'much' ? e.much : e.somewhat);
  const facts = {
    a, b, low: words.low, high: words.high,
    la: value(lows.a), lb: value(lows.b), pa: value(peaks.a), pb: value(peaks.b), ma: value(level.a), mb: value(level.b),
  };
  const sizeOf: Record<Pattern, Size> = {
    same: 'same', up: largest(level, lows, peaks), down: largest(level, lows, peaks),
    peaksUp: peaks.size, peaksDown: peaks.size, lowsUp: lows.size, lowsDown: lows.size,
    wider: largest(lows, peaks), narrower: largest(lows, peaks),
  };
  const what = e.patterns[pattern]({ ...facts, size: size(sizeOf[pattern]) });
  const meaning = pattern === 'same' ? e.noDifference : mode === 'years' ? words.years : words.places[pattern](b);

  let timing: string | null = null;
  if (result.timing && result.timing.shift !== 0) {
    const { peakA, peakB, shift } = result.timing;
    timing = e.timing(b, Math.abs(shift), shift > 0, input.monthName(peakB), input.monthName(peakA));
    const later = 'later' in words ? words.later : null;
    if (shift > 0 && later) timing += ` ${later}`;
  }

  let together: string | null = null;
  if (result.together) {
    const { r, withoutSeason } = result.together;
    const measure = withoutSeason ?? r;
    const text = withoutSeason === null ? e.r(input.number(r, 2)) : e.rWithoutSeason(input.number(r, 2), input.number(withoutSeason, 2));
    together = measure >= 0.7 ? e.strong(text) : measure >= 0.4 ? e.moderate(text) : e.weak(text);
  }

  const caveats = input.caveats.map((c) => (c.id === 'wells' ? e.wells : c.id === 'sameCell' ? e.sameCell(c.km) : e.model(c.km)));
  return { what, meaning, timing, together, caveats };
}
