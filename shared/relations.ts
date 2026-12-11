// Verbanden tussen meetwaarden: welke oorzaken natuurkundig of ecologisch mogelijk zijn, of ze op déze plek te zien
// zijn (en na hoeveel tijd), en wat dat zegt over de volgende periode. Zie docs/decisions/025-verbanden-per-plek.md.
// Alles deterministisch; geen AI, geen bron.
import { LAGS, dateOf, indexOf, searchLags, type Anomalies, type Fit, type Lag } from './lagged';
import type { Prospect } from './prospect';

export type Direction = 'up' | 'down';

export type Link = {
  /** De meetwaarde die invloed heeft (de oorzaak). */
  cause: string;
  /** De meetwaarde die erdoor verandert (het gevolg). */
  effect: string;
  /** +1: meer van de oorzaak geeft een hogere waarde van het gevolg; −1: een lagere. */
  sign: 1 | -1;
  /** 'definition': het gevolg wordt (deels) uit de oorzaak berekend; 'process': een natuurkundig of ecologisch verband. */
  kind: 'definition' | 'process';
};

/**
 * De verbanden die mogelijk zijn. Of ze op een plek gelden, en na hoeveel tijd, volgt uit de gegevens van die plek:
 * waar water slecht wordt vastgehouden, is neerslag → grondwater daar niet te zien en telt het niet mee.
 * Grondwater staat in meter onder maaiveld: meer water geeft een kleiner getal (−1).
 * Bronnen: waterbalans (neerslag − verdamping), Penman-Monteith (verdamping), de Canadese FWI, verdunning,
 * uitspoeling en vorming van luchtvervuiling, temperatuurafhankelijke vervluchtiging van ammoniak.
 */
export const LINKS: Link[] = [
  { cause: 'waterBalance', effect: 'soilMoisture', sign: 1, kind: 'process' },
  { cause: 'precipitation', effect: 'soilMoisture', sign: 1, kind: 'process' },
  { cause: 'evaporation', effect: 'soilMoisture', sign: -1, kind: 'process' },
  { cause: 'waterBalance', effect: 'deepSoilMoisture', sign: 1, kind: 'process' },
  { cause: 'soilMoisture', effect: 'deepSoilMoisture', sign: 1, kind: 'process' },
  { cause: 'evaporation', effect: 'deepSoilMoisture', sign: -1, kind: 'process' },
  { cause: 'waterBalance', effect: 'groundwater', sign: -1, kind: 'process' },
  { cause: 'precipitation', effect: 'groundwater', sign: -1, kind: 'process' },
  { cause: 'evaporation', effect: 'groundwater', sign: 1, kind: 'process' },
  // Regen en het overschot voeden de rivier, met vertraging door het stroomgebied.
  { cause: 'waterBalance', effect: 'riverDischarge', sign: 1, kind: 'process' },
  { cause: 'precipitation', effect: 'riverDischarge', sign: 1, kind: 'process' },
  { cause: 'soilMoisture', effect: 'groundwater', sign: -1, kind: 'process' },
  { cause: 'droughtDeficit', effect: 'groundwater', sign: 1, kind: 'process' },
  { cause: 'precipitation', effect: 'droughtDeficit', sign: -1, kind: 'definition' },
  { cause: 'evaporation', effect: 'droughtDeficit', sign: 1, kind: 'definition' },
  { cause: 'precipitation', effect: 'waterBalance', sign: 1, kind: 'definition' },
  { cause: 'evaporation', effect: 'waterBalance', sign: -1, kind: 'definition' },
  { cause: 'temperature', effect: 'evaporation', sign: 1, kind: 'process' },
  { cause: 'humidity', effect: 'evaporation', sign: -1, kind: 'process' },
  { cause: 'wind', effect: 'evaporation', sign: 1, kind: 'process' },
  { cause: 'maxTemperature', effect: 'fireRisk', sign: 1, kind: 'definition' },
  { cause: 'humidity', effect: 'fireRisk', sign: -1, kind: 'definition' },
  { cause: 'wind', effect: 'fireRisk', sign: 1, kind: 'definition' },
  { cause: 'precipitation', effect: 'fireRisk', sign: -1, kind: 'definition' },
  { cause: 'temperature', effect: 'soilTemperature', sign: 1, kind: 'process' },
  { cause: 'wind', effect: 'nitrogenDioxide', sign: -1, kind: 'process' },
  { cause: 'temperature', effect: 'nitrogenDioxide', sign: -1, kind: 'process' },
  { cause: 'wind', effect: 'pm25', sign: -1, kind: 'process' },
  { cause: 'precipitation', effect: 'pm25', sign: -1, kind: 'process' },
  { cause: 'humidity', effect: 'pm25', sign: 1, kind: 'process' },
  { cause: 'wind', effect: 'ammonia', sign: -1, kind: 'process' },
  { cause: 'temperature', effect: 'ammonia', sign: 1, kind: 'process' },
  { cause: 'precipitation', effect: 'ammonia', sign: -1, kind: 'process' },
];

/** Welke kant op beter is voor de natuur. Wat hier niet staat (temperatuur, wind) is niet goed of slecht. */
export const BETTER: Partial<Record<string, Direction>> = {
  soilMoisture: 'up', deepSoilMoisture: 'up', waterBalance: 'up', riverDischarge: 'up',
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

/** Gaat een meetwaarde in de volgende periode omhoog of omlaag ten opzichte van de huidige (zie shared/prospect.ts)? */
export type Move = 'up' | 'down' | 'same';

/** Wat de verwachte verandering van de oorzaak met het gevolg doet; null zonder verwachting of als goed/slecht niet bestaat. */
export function effectOf(link: Link, move: Move | null | undefined): 'helps' | 'worsens' | 'none' | null {
  const want = needed(link);
  if (!move || !want) return null;
  return move === 'same' ? 'none' : move === want ? 'helps' : 'worsens';
}

/** Vertragingen die bij een venster passen: dezelfde periode, of helemaal eerder (gemeten, niet half voorspeld). */
export const lagsFor = (len: number): Lag[] => LAGS.filter((lag) => lag === 0 || lag >= len);

/** Een verband zoals het op deze plek in de gegevens staat. */
export type Found = {
  link: Link;
  /** Alle vertragingen die kloppen, de duidelijkste eerst. Leeg: hier niet te zien. */
  found: Fit[];
  /** Hier duidelijk de andere kant op. */
  against: boolean;
  /** Te weinig gegevens om te toetsen. */
  untested: boolean;
};

/** Vensters zonder seizoen van een meetwaarde (null als die er niet is). */
export type AnomaliesOf = (id: string) => Anomalies | null;

/** Elk mogelijk verband van één gevolg, getoetst op deze plek met vensters van `len` dagen. */
export function relationsHere(effect: string, of: AnomaliesOf, len: number): Found[] {
  const y = of(effect);
  return LINKS.filter((l) => l.effect === effect).map((link) => {
    const x = of(link.cause);
    if (!y || !x) return { link, found: [], against: false, untested: true };
    const lags = lagsFor(len);
    const { fits, found, against } = searchLags(y, x, len, link.sign);
    return { link, found: found.filter((f) => lags.includes(f.lag)), against, untested: !fits.length };
  });
}

/** Waarom het gevolg verandert: een oorzaak in dezelfde periode (ten opzichte van nu) of eerder (tegen gewoonlijk). */
export type Reason = { link: Link; lag: Lag; cause: Direction; effect: Direction };

export type ViaRelation = {
  /** De verwachte waarde van het gevolg over het volgende venster. */
  value: number;
  /** De gewone fout van die verwachting. */
  sd: number;
  fit: Fit;
  link: Link;
  reason: Reason | null;
};

/**
 * Het gevolg over het volgende venster (direct na `until`), via het duidelijkste verband waarvan de oorzaak in het
 * juiste venster bekend is: gemeten, of voorspeld (de weersverwachting loopt door in de vensters). Een oorzaak wordt
 * als reden genoemd als haar bijdrage minstens een kwart van de gewone fout is: in dezelfde periode haar verandering
 * ten opzichte van nu, eerder haar afwijking van gewoonlijk.
 */
export function viaRelations(effect: string, until: string, len: number, found: Found[], of: AnomaliesOf): ViaRelation | null {
  const y = of(effect);
  if (!y) return null;
  const now = indexOf(y, until);
  const yNow = y.anomaly[now];
  const normalNext = y.normalAt(now + len);
  if (yNow === undefined || Number.isNaN(yNow) || Number.isNaN(normalNext)) return null;
  let best: ViaRelation | null = null;
  for (const { link, found: fits } of found) {
    const x = of(link.cause);
    if (!x) continue;
    for (const fit of fits) {
      if (best && Math.abs(best.fit.t) >= Math.abs(fit.t)) continue;
      const at = indexOf(x, dateOf(y, now + len - fit.lag));
      const cause = x.anomaly[at];
      if (cause === undefined || Number.isNaN(cause)) continue;
      const before = fit.lag === 0 ? x.anomaly[indexOf(x, until)] : 0;
      if (before === undefined || Number.isNaN(before)) continue;
      const push = fit.b * (cause - before);
      const reason: Reason | null = Math.abs(push) >= fit.sd / 4 && cause !== before
        ? { link, lag: fit.lag, cause: cause > before ? 'up' : 'down', effect: push > 0 ? 'up' : 'down' }
        : null;
      best = { value: fit.c + fit.phi * yNow + fit.b * cause + normalNext, sd: fit.sd, fit, link, reason };
    }
  }
  return best;
}

export type Verdict = {
  change: Prospect['change'];
  prospect: Prospect;
  reason: Reason | null;
  /** Waar de verwachting vandaan komt: de eigen verwachting van de meetwaarde, of het verband. */
  from: 'own' | 'relation';
};

/**
 * Wat de volgende periode brengt. Een eigen weersverwachting die de periode dekt gaat voor; anders het verband (dat
 * de weersverwachting en de gemeten oorzaken gebruikt) en pas daarna de maandvoorspelling. Een verandering via het
 * verband telt pas als ze minstens de helft van de gewone fout is. De reden staat er alleen bij als ze dezelfde kant
 * op wijst als de uitkomst.
 */
export function verdictOf(effect: string, own: Prospect | null, related: Prospect | null, via: ViaRelation | null): Verdict | null {
  const better = BETTER[effect];
  const fits = (change: Prospect['change'], reason: Reason | null) => (reason && better && change !== 'same'
    && (reason.effect === better) === (change === 'better') ? reason : null);
  if (own && own.via === 'forecast') return { change: own.change, prospect: own, reason: fits(own.change, via?.reason ?? null), from: 'own' };
  if (related && via) {
    const change = Math.abs(related.next - related.now) < via.sd / 2 ? 'same' : related.change;
    return { change, prospect: related, reason: fits(change, via.reason), from: 'relation' };
  }
  return own ? { change: own.change, prospect: own, reason: null, from: 'own' } : null;
}

