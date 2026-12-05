// Verbanden tussen meetwaarden: wat een maatstaf beter of slechter maakt, getoetst op de eigen gegevens van een plek,
// en wat de verwachte verandering van de oorzaken (shared/prospect.ts) daarvoor betekent. Alles deterministisch; geen AI, geen bron.
import { pairs, pearson, strength, type Strength } from './analysis';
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

export type Dated = { observed_at: string; value: number };
/** Gaat een meetwaarde in de volgende periode omhoog of omlaag ten opzichte van de huidige (zie shared/prospect.ts)? */
export type Move = 'up' | 'down' | 'same';

export type Driver = {
  link: Link;
  /** Welke kant de oorzaak op moet om het gevolg te verbeteren (null: het gevolg is niet goed of slecht). */
  needed: Direction | null;
  evidence: Evidence | null;
  /** Wat de oorzaak in de volgende periode doet, of null zonder verwachting. */
  move: Move | null;
  /** Wat die verandering waarschijnlijk met het gevolg doet. */
  effect: 'helps' | 'worsens' | 'none' | null;
};

/** Wat de verwachte verandering van de oorzaak met het gevolg doet; null zonder verwachting of als goed/slecht niet bestaat. */
export function effectOf(link: Link, move: Move | null | undefined): Driver['effect'] {
  const want = needed(link);
  if (!move || !want) return null;
  return move === 'same' ? 'none' : move === want ? 'helps' : 'worsens';
}

/** Alle oorzaken van één gevolg, met de toets en de verwachting; de best onderbouwde eerst. */
export function driversOf(effect: string, months: Record<string, Month[] | undefined>, moves: Record<string, Move | null | undefined>): Driver[] {
  return LINKS.filter((l) => l.effect === effect).map((link) => {
    const move = moves[link.cause] ?? null;
    return { link, needed: needed(link), evidence: evidence(months[link.cause], months[link.effect], link), move, effect: effectOf(link, move) };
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
 * Wat de volgende periode waarschijnlijk met het gevolg doet volgens de oorzaken die veranderen, gewogen naar hoe goed
 * het verband onderbouwd is. Null als geen oorzaak een verwachting heeft.
 */
export function expectation(drivers: Driver[]): Expectation {
  const moving = drivers.filter((d) => d.effect !== null);
  if (!moving.length) return null;
  const total = moving.reduce((sum, d) => (d.effect === 'none' ? sum : sum + (d.effect === 'helps' ? 1 : -1) * weight(d)), 0);
  return total >= 0.4 ? 'better' : total <= -0.4 ? 'worse' : 'mixed';
}
