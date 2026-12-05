// Verbanden tussen meetwaarden: wat een maatstaf beter of slechter maakt, getoetst op de eigen gegevens van een plek,
// en wat de weersverwachting voor de komende dagen daarvoor betekent. Alles deterministisch; geen AI, geen bron.
import { pairs, pearson, strength, type Strength } from './analysis';
import { addDays, addYears, daysBetween } from './dates';
import type { Month } from './monthly';

export type Direction = 'up' | 'down';

export type Link = {
  /** De meetwaarde die invloed heeft (de oorzaak). */
  cause: string;
  /** De meetwaarde die erdoor verandert (het gevolg). */
  effect: string;
  /** +1: meer van de oorzaak geeft een hogere waarde van het gevolg; −1: een lagere. */
  sign: 1 | -1;
  /** Na hoeveel maanden het gevolg meestal reageert (voor de toets in de eigen gegevens). */
  lag: 0 | 1;
  /** 'definition': het gevolg wordt (deels) uit de oorzaak berekend; 'process': een natuurkundig of ecologisch verband. */
  kind: 'definition' | 'process';
};

/**
 * De verbanden die Symbios kent. Grondwater staat in meter onder maaiveld: meer water geeft een kleiner getal (−1).
 * Bronnen: waterbalans (neerslag − verdamping), Penman-Monteith (verdamping), de Canadese FWI, verdunning en
 * uitspoeling van luchtvervuiling, en temperatuurafhankelijke vervluchtiging van ammoniak.
 */
export const LINKS: Link[] = [
  { cause: 'waterBalance', effect: 'soilMoisture', sign: 1, lag: 0, kind: 'process' },
  { cause: 'precipitation', effect: 'soilMoisture', sign: 1, lag: 0, kind: 'process' },
  { cause: 'evaporation', effect: 'soilMoisture', sign: -1, lag: 0, kind: 'process' },
  { cause: 'waterBalance', effect: 'deepSoilMoisture', sign: 1, lag: 1, kind: 'process' },
  { cause: 'soilMoisture', effect: 'deepSoilMoisture', sign: 1, lag: 1, kind: 'process' },
  { cause: 'waterBalance', effect: 'groundwater', sign: -1, lag: 1, kind: 'process' },
  { cause: 'droughtDeficit', effect: 'groundwater', sign: 1, lag: 1, kind: 'process' },
  { cause: 'precipitation', effect: 'droughtDeficit', sign: -1, lag: 0, kind: 'definition' },
  { cause: 'evaporation', effect: 'droughtDeficit', sign: 1, lag: 0, kind: 'definition' },
  { cause: 'precipitation', effect: 'waterBalance', sign: 1, lag: 0, kind: 'definition' },
  { cause: 'evaporation', effect: 'waterBalance', sign: -1, lag: 0, kind: 'definition' },
  { cause: 'temperature', effect: 'evaporation', sign: 1, lag: 0, kind: 'process' },
  { cause: 'humidity', effect: 'evaporation', sign: -1, lag: 0, kind: 'process' },
  { cause: 'wind', effect: 'evaporation', sign: 1, lag: 0, kind: 'process' },
  { cause: 'maxTemperature', effect: 'fireRisk', sign: 1, lag: 0, kind: 'definition' },
  { cause: 'humidity', effect: 'fireRisk', sign: -1, lag: 0, kind: 'definition' },
  { cause: 'wind', effect: 'fireRisk', sign: 1, lag: 0, kind: 'definition' },
  { cause: 'precipitation', effect: 'fireRisk', sign: -1, lag: 0, kind: 'definition' },
  { cause: 'temperature', effect: 'soilTemperature', sign: 1, lag: 0, kind: 'process' },
  { cause: 'wind', effect: 'nitrogenDioxide', sign: -1, lag: 0, kind: 'process' },
  { cause: 'wind', effect: 'pm25', sign: -1, lag: 0, kind: 'process' },
  { cause: 'precipitation', effect: 'pm25', sign: -1, lag: 0, kind: 'process' },
  { cause: 'wind', effect: 'ammonia', sign: -1, lag: 0, kind: 'process' },
  { cause: 'temperature', effect: 'ammonia', sign: 1, lag: 0, kind: 'process' },
];

/** Welke kant op beter is voor de natuur. Wat hier niet staat (temperatuur, wind) is niet goed of slecht. */
export const BETTER: Partial<Record<string, Direction>> = {
  soilMoisture: 'up', deepSoilMoisture: 'up', waterBalance: 'up',
  groundwater: 'down', droughtDeficit: 'down', fireRisk: 'down',
  ammonia: 'down', nitrogenDioxide: 'down', pm25: 'down',
};

export const linkId = (link: Link) => `${link.cause}>${link.effect}`;

/** Welke kant de oorzaak op moet om het gevolg te verbeteren. */
export function needed(link: Link): Direction | null {
  const better = BETTER[link.effect];
  if (!better) return null;
  return (better === 'up') === (link.sign > 0) ? 'up' : 'down';
}

export type Evidence = {
  /** Pearson-correlatie van de maandwaarden zonder seizoen, met de vertraging van het verband. */
  r: number;
  /** Aantal maanden waarover is gerekend. */
  n: number;
  strength: Strength;
  /** Wijst de samenhang dezelfde kant op als het verband, en is hij er echt (|r| ≥ 0,2)? */
  agrees: boolean;
};

export const MIN_PAIRS = 12;

/** Is het verband in de eigen gegevens van deze plek terug te zien? Null bij te weinig overlappende maanden. */
export function evidence(cause: Month[] | undefined, effect: Month[] | undefined, link: Link): Evidence | null {
  if (!cause || !effect) return null;
  const matched = pairs(cause, effect, link.lag, true);
  if (matched.length < MIN_PAIRS) return null;
  const r = pearson(matched.map((p) => p.x), matched.map((p) => p.y));
  if (r === null || !Number.isFinite(r)) return null;
  const s = strength(r);
  return { r, n: matched.length, strength: s, agrees: s !== 'none' && Math.sign(r) === link.sign };
}

export type Summary = 'sum' | 'mean' | 'last';

/**
 * Per meetwaarde: hoe een week wordt samengevat en de kleinste spreiding waarmee wordt vergeleken (in de eenheid
 * van de reeks, over een week). Zo telt 2 mm meer regen in een droge week niet als "veel hoger".
 */
export const OUTLOOK_RULES: Partial<Record<string, { summary: Summary; minSpread: number }>> = {
  precipitation: { summary: 'sum', minSpread: 6 },
  evaporation: { summary: 'sum', minSpread: 3 },
  waterBalance: { summary: 'sum', minSpread: 6 },
  droughtDeficit: { summary: 'last', minSpread: 10 },
  temperature: { summary: 'mean', minSpread: 1.5 },
  maxTemperature: { summary: 'mean', minSpread: 1.5 },
  humidity: { summary: 'mean', minSpread: 4 },
  wind: { summary: 'mean', minSpread: 3 },
  fireRisk: { summary: 'mean', minSpread: 2 },
};
export type Dated = { observed_at: string; value: number };
export type Shift = 'muchHigher' | 'higher' | 'usual' | 'lower' | 'muchLower';

export type Outlook = {
  /** Hoeveel dagen vooruit (vanaf vandaag). */
  days: number;
  /** De verwachting over die dagen: opgeteld, gemiddeld of de stand aan het eind. */
  next: number;
  /** Hetzelfde over de afgelopen dagen (tot gisteren), of null. */
  last: number | null;
  /** Gemiddelde over dezelfde kalenderdagen in eerdere jaren, en hoeveel jaren. */
  normal: number | null;
  years: number;
  /** Hoe de verwachting zich verhoudt tot gewoonlijk (of, zonder genoeg eerdere jaren, tot de afgelopen dagen). */
  shift: Shift;
};

const summarise = (values: number[], summary: Summary) =>
  summary === 'sum' ? values.reduce((a, b) => a + b, 0)
    : summary === 'last' ? values[values.length - 1]
      : values.reduce((a, b) => a + b, 0) / values.length;

/** Waarden in [from, to]; null als er meer dan één dag ontbreekt. */
function windowOf(points: Dated[], from: string, to: string, summary: Summary) {
  const values = points.filter((p) => p.observed_at >= from && p.observed_at <= to).map((p) => p.value);
  return values.length >= daysBetween(from, to) ? summarise(values, summary) : null;
}

const MIN_YEARS = 3;

/**
 * De verwachting voor de komende `days` dagen (vanaf `today`) naast wat gewoon is voor die dagen van het jaar.
 * Gewoon = het gemiddelde over dezelfde kalenderdagen in eerdere jaren; de spreiding daartussen bepaalt of iets
 * "hoger" (een halve standaardafwijking) of "veel hoger" (een hele) is. `minSpread` voorkomt dat een heel stabiele
 * historie van elk verschil iets groots maakt. Zonder drie eerdere jaren wordt met de afgelopen dagen vergeleken.
 */
export function outlookOf(points: Dated[], outlook: Dated[], today: string, summary: Summary, minSpread: number, days = 7): Outlook | null {
  const end = addDays(today, days - 1);
  const next = windowOf(outlook, today, end, summary);
  if (next === null) return null;
  const last = summary === 'last'
    ? (points.filter((p) => p.observed_at < today).at(-1)?.value ?? null)
    : windowOf(points, addDays(today, -days), addDays(today, -1), summary);
  const history: number[] = [];
  for (let k = 1; k <= 40; k++) {
    const from = addYears(today, -k);
    if (points.length && from < points[0].observed_at) break;
    const value = windowOf(points, from, addYears(end, -k), summary);
    if (value !== null) history.push(value);
  }
  const normal = history.length >= MIN_YEARS ? history.reduce((a, b) => a + b, 0) / history.length : null;
  const spread = normal === null ? null : Math.sqrt(history.reduce((a, v) => a + (v - normal) ** 2, 0) / Math.max(1, history.length - 1));
  const base = normal ?? last;
  const sd = Math.max(spread ?? 0, minSpread, base === null ? 0 : Math.abs(base) * 0.05);
  const z = base === null || !sd ? 0 : (next - base) / sd;
  const shift: Shift = z >= 1 ? 'muchHigher' : z >= 0.5 ? 'higher' : z <= -1 ? 'muchLower' : z <= -0.5 ? 'lower' : 'usual';
  return { days, next, last, normal, years: history.length, shift };
}

const MOVES: Record<Shift, Direction | null> = { muchHigher: 'up', higher: 'up', usual: null, lower: 'down', muchLower: 'down' };

export type Driver = {
  link: Link;
  /** Welke kant de oorzaak op moet om het gevolg te verbeteren (null: het gevolg is niet goed of slecht). */
  needed: Direction | null;
  evidence: Evidence | null;
  outlook: Outlook | null;
  /** Wat de verwachte verandering van de oorzaak waarschijnlijk met het gevolg doet. */
  effect: 'helps' | 'worsens' | 'none' | null;
};

/** Wat de verwachte verandering van de oorzaak met het gevolg doet; null zonder verwachting of als goed/slecht niet bestaat. */
export function effectOf(link: Link, outlook: Outlook | null): Driver['effect'] {
  const want = needed(link);
  if (!outlook || !want) return null;
  const move = MOVES[outlook.shift];
  return !move ? 'none' : move === want ? 'helps' : 'worsens';
}

/** Alle oorzaken van één gevolg, met de toets en de verwachting; de best onderbouwde eerst. */
export function driversOf(effect: string, months: Record<string, Month[] | undefined>, outlooks: Record<string, Outlook | null | undefined>): Driver[] {
  return LINKS.filter((l) => l.effect === effect).map((link) => {
    const outlook = outlooks[link.cause] ?? null;
    return { link, needed: needed(link), evidence: evidence(months[link.cause], months[link.effect], link), outlook, effect: effectOf(link, outlook) };
  }).sort((a, b) => weight(b) - weight(a));
}

/** Hoe zwaar een verband telt: een definitie altijd, anders de samenhang hier (en niets als die de andere kant op wijst). */
function weight(driver: Driver) {
  if (driver.link.kind === 'definition') return 1;
  if (!driver.evidence) return 0.3;
  return driver.evidence.agrees ? Math.abs(driver.evidence.r) : 0;
}

/**
 * Telt deze oorzaak mee op het overzicht? Alleen als ze iets uitmaakt voor de natuur en het verband in de gegevens
 * van deze plek minstens matig is (|r| ≥ 0,4) en dezelfde kant op wijst. Ook een rekenregel moet hier zichtbaar zijn.
 */
export function solid(driver: Driver): boolean {
  const e = driver.evidence;
  return driver.needed !== null && e !== null && e.agrees && (e.strength === 'moderate' || e.strength === 'strong');
}

export type Expectation = 'better' | 'worse' | 'mixed' | null;

/**
 * Wat de komende dagen waarschijnlijk met het gevolg gebeurt: de oorzaken die volgens de verwachting veranderen,
 * gewogen naar hoe goed het verband onderbouwd is ("veel" telt dubbel). Null als geen oorzaak een verwachting heeft.
 */
export function expectation(drivers: Driver[]): Expectation {
  const moving = drivers.filter((d) => d.effect !== null);
  if (!moving.length) return null;
  const total = moving.reduce((sum, d) => {
    if (d.effect === 'none') return sum;
    const much = d.outlook!.shift === 'muchHigher' || d.outlook!.shift === 'muchLower' ? 2 : 1;
    return sum + (d.effect === 'helps' ? 1 : -1) * weight(d) * much;
  }, 0);
  return total >= 0.5 ? 'better' : total <= -0.5 ? 'worse' : 'mixed';
}
