// Het verschil tussen twee reeksen in woorden: wat je ziet (met de getallen), wat dat voor dit soort meetwaarde
// betekent, wanneer de pieken vallen, of ze samen op en neer gaan, en waar je op moet letten.
import { strength } from '../../../shared/analysis';
import type { Contrast, Gap, Mode, Pattern, Size } from '../../../shared/contrast';
import type { VariableId } from '../../data/types';
import type { Messages } from '../../i18n';

/** Soorten meetwaarden met dezelfde uitleg: wat een hoge of lage waarde betekent en waar het verschil vandaan komt. */
export type Kind = 'soilWater' | 'depth' | 'rain' | 'river' | 'dry' | 'warm' | 'air' | 'humid' | 'wind' | 'sun' | 'count' | 'green';

export const KIND_OF: Record<VariableId, Kind> = {
  soilMoisture: 'soilWater', deepSoilMoisture: 'soilWater', groundwater: 'depth',
  precipitation: 'rain', waterBalance: 'rain', riverDischarge: 'river', droughtDeficit: 'dry', evaporation: 'dry', fireRisk: 'dry',
  temperature: 'warm', maxTemperature: 'warm', minTemperature: 'warm', soilTemperature: 'warm', sunshine: 'sun',
  ammonia: 'air', nitrogenDioxide: 'air', pm25: 'air', humidity: 'humid', wind: 'wind',
  observations: 'count', speciesCount: 'count', ndvi: 'green', ndmi: 'green',
};

/** Waar de lezer op moet letten. */
export type Caveat = { id: 'sameCell' | 'model'; km: number } | { id: 'wells' };

export type Explanation = {
  what: string;
  meaning: string;
  /** Wat vaststaat over de ligging (dichter bij de evenaar), of null. */
  place: string | null;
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
  /** De r-waarden erbij (Instellingen → Meer details); standaard zonder. */
  details?: boolean;
  /** Waar de plekken liggen (alleen bij plekken): voor het halfrond, de evenaar en de afstand. */
  where?: { a: { lat: number; lon: number }; b: { lat: number; lon: number } };
};

/** Buiten de tropen (vanaf 15°) heeft een plek een duidelijk seizoen van zijn halfrond. */
const SEASONAL_LATITUDE = 15;
/** Vanaf zoveel graden verschil in afstand tot de evenaar noemen we het. */
const EQUATOR_DEGREES = 3;
/** Verder dan dit (km) uit elkaar is het weer zo verschillend dat los van het seizoen geen samenhang te verwachten is. */
const FAR_KM = 500;
/** Kinds waarbij de afstand tot de evenaar er direct toe doet. */
const LATITUDE_KINDS: Kind[] = ['warm', 'sun'];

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

  // Op verschillende halfronden (beide buiten de tropen) zijn de seizoenen omgekeerd.
  const where = mode === 'places' ? input.where : undefined;
  const reversed = !!where && Math.abs(where.a.lat) >= SEASONAL_LATITUDE && Math.abs(where.b.lat) >= SEASONAL_LATITUDE
    && Math.sign(where.a.lat) !== Math.sign(where.b.lat);
  const south = where && where.b.lat < 0 ? b : a;

  let timing: string | null = null;
  if (result.timing && result.timing.shift !== 0) {
    const { peakA, peakB, shift } = result.timing;
    if (reversed && Math.abs(shift) >= 4) {
      timing = e.reversed(south, input.monthName(peakB), input.monthName(peakA));
    } else {
      timing = e.timing(b, Math.abs(shift), shift > 0, input.monthName(peakB), input.monthName(peakA));
      const later = 'later' in words ? words.later : null;
      if (shift > 0 && later) timing += ` ${later}`;
    }
  }

  // Wat vaststaat over de ligging: bij temperatuur en zon de afstand tot de evenaar.
  let place: string | null = null;
  if (where && LATITUDE_KINDS.includes(kind) && pattern !== 'same') {
    const gap = Math.abs(where.a.lat) - Math.abs(where.b.lat);
    if (Math.abs(gap) >= EQUATOR_DEGREES) place = e.equator(b, gap > 0, Math.round(Math.abs(gap)));
  }

  // Samenhang: eerst over het jaar (met het seizoen), dan los van het seizoen. Het teken telt: −0,9 is sterk tegengesteld.
  let together: string | null = null;
  if (result.together) {
    const { r, withoutSeason } = result.together;
    const n = (v: number) => (input.details ? input.number(v, 2) : '');
    const s = e.season;
    const parts = [r >= 0.7 ? s.strong(n(r)) : r >= 0.4 ? s.some(n(r)) : r <= -0.4 ? (reversed ? s.reversed(n(r)) : s.opposite(n(r))) : s.none(n(r))];
    if (withoutSeason !== null) {
      const w = withoutSeason;
      const level = strength(w);
      const x = e.anomaly;
      parts.push(w <= -0.4 ? x.opposite(n(w)) : level === 'strong' ? x.strong(n(w)) : level === 'moderate' ? x.some(n(w)) : level === 'weak' ? x.weak(n(w)) : x.none(n(w)));
      if (Math.abs(w) < 0.4 && where && distanceKm(where.a, where.b) > FAR_KM) parts.push(e.far);
    }
    together = parts.join(' ');
  }

  const caveats = input.caveats.map((c) => (c.id === 'wells' ? e.wells : c.id === 'sameCell' ? e.sameCell(c.km) : e.model(c.km)));
  return { what, meaning, place, timing, together, caveats };
}
