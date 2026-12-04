// Twee maandreeksen naast elkaar leggen en het verschil in een paar vaste trekken vangen: het niveau, de dalen,
// de pieken, wanneer de pieken vallen en of ze samen op en neer gaan. Daaruit volgt één patroon ("gelijke dalen,
// hogere pieken"), dat de vergelijkpagina in woorden uitlegt. Alleen maanden waarin beide een waarde hebben tellen.
import type { Month } from './monthly';

/** Hoe groot een verschil is, gemeten aan de gewone slingering van de reeksen (zie `relativeTo`). */
export type Size = 'same' | 'somewhat' | 'much';
export type Gap = { a: number; b: number; size: Size; up: boolean };
export type Pattern = 'same' | 'up' | 'down' | 'peaksUp' | 'peaksDown' | 'lowsUp' | 'lowsDown' | 'wider' | 'narrower';
export type Contrast = {
  /** Maanden waarin beide een waarde hebben. */
  n: number;
  level: Gap;
  /** Plekken: het 10e percentiel van de maanden ("de dalen"); jaren: de laagste maand. */
  lows: Gap;
  /** Plekken: het 90e percentiel ("de pieken"); jaren: de hoogste maand. */
  peaks: Gap;
  pattern: Pattern;
  /** Kalendermaand (1–12) van de pieken en het verschil in maanden (b min a, −6 tot 6); alleen bij een duidelijk seizoen. */
  timing: { peakA: number; peakB: number; shift: number } | null;
  /** Correlatie van de maanden, en zonder het seizoen (de afwijking van het maandgemiddelde) bij twee jaar of meer. */
  together: { r: number; withoutSeason: number | null } | null;
};
export type Mode = 'places' | 'years';

/** Zoveel gedeelde maanden zijn minstens nodig: plekken een jaar, twee jaren drie maanden. */
export const MIN_SHARED: Record<Mode, number> = { places: 12, years: 3 };
/** Onder 15% van de slingering heet een verschil "ongeveer gelijk", vanaf 40% "veel". */
export const SAME = 0.15;
export const MUCH = 0.4;

const mean = (values: number[]) => values.reduce((s, v) => s + v, 0) / values.length;

/** Percentiel met lineaire interpolatie (p tussen 0 en 1) van een gesorteerde lijst. */
export function quantile(sorted: number[], p: number) {
  const at = (sorted.length - 1) * p;
  const low = Math.floor(at);
  const high = Math.ceil(at);
  return sorted[low] + (sorted[high] - sorted[low]) * (at - low);
}

export function pearson(x: number[], y: number[]) {
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  x.forEach((v, i) => {
    sxy += (v - mx) * (y[i] - my);
    sxx += (v - mx) ** 2;
    syy += (y[i] - my) ** 2;
  });
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

/** Gemiddelde per kalendermaand (index 0–11); null voor maanden zonder waarde. */
function climatology(pairs: { month: string; value: number }[]) {
  const sums = Array.from({ length: 12 }, () => ({ sum: 0, n: 0 }));
  for (const p of pairs) {
    const slot = sums[Number(p.month.slice(5, 7)) - 1];
    slot.sum += p.value;
    slot.n++;
  }
  return sums.map((s) => (s.n ? s.sum / s.n : null));
}

/** Verschil in kalendermaanden van a naar b, rond het jaar: −6 tot 6. */
export const monthShift = (a: number, b: number) => {
  const d = (((b - a) % 12) + 12) % 12;
  return d > 6 ? d - 12 : d;
};

function patternOf(level: Gap, lows: Gap, peaks: Gap): Pattern {
  const l = lows.size === 'same' ? 0 : lows.up ? 1 : -1;
  const p = peaks.size === 'same' ? 0 : peaks.up ? 1 : -1;
  if (l === 0 && p === 0) return level.size === 'same' ? 'same' : level.up ? 'up' : 'down';
  if (l === 0) return p > 0 ? 'peaksUp' : 'peaksDown';
  if (p === 0) return l > 0 ? 'lowsUp' : 'lowsDown';
  if (l === p) return l > 0 ? 'up' : 'down';
  return p > 0 ? 'wider' : 'narrower';
}

/**
 * Het verschil tussen reeks b en reeks a (b tegenover a). Bij twee jaren van dezelfde plek staan beide jaren op
 * dezelfde maanden (de vergelijkpagina legt ze op één as), zodat ze op `month` te koppelen zijn.
 */
export function contrast(a: Month[], b: Month[], mode: Mode = 'places'): Contrast | 'tooFew' {
  const other = new Map(b.flatMap((m) => (m.value === null ? [] : [[m.month, m.value] as const])));
  const pairs = a.flatMap((m) => (m.value === null || !other.has(m.month) ? [] : [{ month: m.month, x: m.value, y: other.get(m.month)! }]));
  if (pairs.length < MIN_SHARED[mode]) return 'tooFew';
  const xs = pairs.map((p) => p.x);
  const ys = pairs.map((p) => p.y);
  const sx = [...xs].sort((p, q) => p - q);
  const sy = [...ys].sort((p, q) => p - q);
  const [lo, hi] = mode === 'places' ? [0.1, 0.9] : [0, 1];
  const ends = { lowA: quantile(sx, lo), lowB: quantile(sy, lo), highA: quantile(sx, hi), highB: quantile(sy, hi) };
  // De maat voor "groot": de gewone slingering van beide reeksen; zonder slingering het niveau zelf.
  const swing = ((ends.highA - ends.lowA) + (ends.highB - ends.lowB)) / 2;
  const relativeTo = swing > 1e-9 ? swing : Math.max(Math.abs(mean(xs)), Math.abs(mean(ys))) || 1;
  const gap = (x: number, y: number): Gap => {
    const relative = Math.abs(y - x) / relativeTo;
    return { a: x, b: y, up: y > x, size: relative < SAME ? 'same' : relative < MUCH ? 'somewhat' : 'much' };
  };
  const level = gap(mean(xs), mean(ys));
  const lows = gap(ends.lowA, ends.lowB);
  const peaks = gap(ends.highA, ends.highB);

  // Wanneer de pieken vallen: per kalendermaand gemiddeld, alleen als het seizoen duidelijk is.
  const climateA = climatology(pairs.map((p) => ({ month: p.month, value: p.x })));
  const climateB = climatology(pairs.map((p) => ({ month: p.month, value: p.y })));
  const known = climateA.filter((v) => v !== null).length;
  let timing: Contrast['timing'] = null;
  if ((mode === 'places' ? pairs.length >= 24 : pairs.length >= 6) && known >= (mode === 'places' ? 10 : 6)) {
    const peakOf = (c: (number | null)[]) => c.reduce<number>((best, v, i) => (v !== null && (c[best] === null || v > c[best]!) ? i : best), 0);
    const range = (c: (number | null)[]) => {
      const values = c.filter((v): v is number => v !== null);
      return Math.max(...values) - Math.min(...values);
    };
    if (range(climateA) >= 0.5 * relativeTo && range(climateB) >= 0.5 * relativeTo) {
      const peakA = peakOf(climateA) + 1;
      const peakB = peakOf(climateB) + 1;
      timing = { peakA, peakB, shift: monthShift(peakA, peakB) };
    }
  }

  // Samen op en neer? Bij plekken; zonder seizoen alleen bij minstens twee jaar.
  let together: Contrast['together'] = null;
  const r = mode === 'places' ? pearson(xs, ys) : null;
  if (r !== null) {
    let withoutSeason: number | null = null;
    if (pairs.length >= 24) {
      const index = (p: { month: string }) => Number(p.month.slice(5, 7)) - 1;
      withoutSeason = pearson(pairs.map((p) => p.x - climateA[index(p)]!), pairs.map((p) => p.y - climateB[index(p)]!));
    }
    together = { r, withoutSeason };
  }

  return { n: pairs.length, level, lows, peaks, pattern: patternOf(level, lows, peaks), timing, together };
}
