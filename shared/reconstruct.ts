// Eerdere maanden berekenen uit het verband met andere meetwaarden (weer, bodem, lucht), voor een reeks die te
// kort is om te voorspellen, zoals eigen pH-metingen. Gewone kleinste kwadraten met hoogstens twee verklarende
// reeksen (die maand of de maand ervoor), stap voor stap gekozen. De toets is eerlijk: elke maand wordt
// weggelaten, het hele kiezen en schatten opnieuw gedaan, en die maand voorspeld. Zonder sterk verband geen
// berekende maanden: dan zou het verzonnen zijn.
import { nextMonth, type Month } from './monthly';

export type Driver = { id: string; lag: 0 | 1 };
export type Relation = {
  drivers: Driver[];
  intercept: number;
  slopes: number[];
  /** Deel van de schommelingen dat het verband verklaart, bij de toets (1 = alles). */
  r2: number;
  /** Gemiddelde absolute fout en wortel van de gemiddelde kwadratische fout, bij de toets. */
  mae: number;
  rmse: number;
  /** Maanden met een meting én de verklarende waarden. */
  n: number;
  /** Sterk genoeg om eerdere maanden mee te berekenen (zie MIN_R2). */
  strong: boolean;
};

/** Zoveel maanden met metingen zijn minstens nodig, en zoveel moet het verband bij de toets verklaren. */
export const MIN_OVERLAP = 12;
export const MIN_R2 = 0.5;
const MAX_DRIVERS = 2;
/** Een extra verklarende reeks moet de toetsfout minstens zoveel kleiner maken. */
const GAIN = 0.95;

type Table = Map<string, number>;
type Row = { month: string; value: number };

const tableOf = (months: Month[]): Table => new Map(months.flatMap((m) => (m.value === null ? [] : [[m.month, m.value] as [string, number]])));
const valueAt = (tables: Record<string, Table>, d: Driver, month: string) => tables[d.id]?.get(d.lag ? nextMonth(month, -d.lag) : month);

/** Oplossen van A·x = b (Gauss met rijwissel); null als het stelsel niet op te lossen is. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
    if (Math.abs(m[pivot][c]) < 1e-12) return null;
    [m[c], m[pivot]] = [m[pivot], m[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** Kleinste kwadraten met een constante; geeft de coëfficiënten (constante eerst). */
function leastSquares(x: number[][], y: number[]) {
  const p = x[0].length + 1;
  const xtx = Array.from({ length: p }, () => Array<number>(p).fill(0));
  const xty = Array<number>(p).fill(0);
  x.forEach((row, i) => {
    const full = [1, ...row];
    for (let a = 0; a < p; a++) {
      xty[a] += full[a] * y[i];
      for (let b = 0; b < p; b++) xtx[a][b] += full[a] * full[b];
    }
  });
  return solve(xtx, xty);
}

const predict = (beta: number[], row: number[]) => beta[0] + row.reduce((s, v, k) => s + beta[k + 1] * v, 0);

/** Fout bij weglaten-en-voorspellen voor vaste verklarende reeksen (snel genoeg bij deze aantallen). */
function looRmse(rows: Row[], drivers: Driver[], tables: Record<string, Table>) {
  const usable = rows.flatMap((r) => {
    const x = drivers.map((d) => valueAt(tables, d, r.month));
    return x.every((v) => v !== undefined) ? [{ x: x as number[], y: r.value }] : [];
  });
  if (usable.length < MIN_OVERLAP) return null;
  let sum = 0;
  for (let i = 0; i < usable.length; i++) {
    const rest = usable.filter((_, j) => j !== i);
    if (!drivers.length) {
      sum += (usable[i].y - rest.reduce((a, r) => a + r.y, 0) / rest.length) ** 2;
      continue;
    }
    const beta = leastSquares(rest.map((r) => r.x), rest.map((r) => r.y));
    if (!beta) return null;
    sum += (usable[i].y - predict(beta, usable[i].x)) ** 2;
  }
  return Math.sqrt(sum / usable.length);
}

/** Stap voor stap de verklarende reeks kiezen die de toetsfout het meest verkleint. */
function choose(rows: Row[], candidates: Driver[], tables: Record<string, Table>) {
  const drivers: Driver[] = [];
  let best = looRmse(rows, [], tables) ?? Infinity;
  for (let step = 0; step < MAX_DRIVERS; step++) {
    let pick: { driver: Driver; error: number } | null = null;
    for (const driver of candidates) {
      if (drivers.some((d) => d.id === driver.id)) continue;
      const error = looRmse(rows, [...drivers, driver], tables);
      if (error !== null && error < best * GAIN && (!pick || error < pick.error)) pick = { driver, error };
    }
    if (!pick) break;
    drivers.push(pick.driver);
    best = pick.error;
  }
  const usable = rows.flatMap((r) => {
    const x = drivers.map((d) => valueAt(tables, d, r.month));
    return x.every((v) => v !== undefined) ? [{ x: x as number[], y: r.value }] : [];
  });
  const beta = drivers.length ? leastSquares(usable.map((r) => r.x), usable.map((r) => r.y)) : null;
  return beta ? { drivers, beta } : null;
}

/**
 * Het sterkste verband tussen een reeks en de andere meetwaarden. `others` zijn maandreeksen per id; de reeks
 * zelf hoort er niet in.
 */
export function relate(target: Month[], others: Record<string, Month[]>): Relation | 'tooFew' {
  const rows: Row[] = target.flatMap((m) => (m.value === null ? [] : [{ month: m.month, value: m.value }]));
  if (rows.length < MIN_OVERLAP) return 'tooFew';
  const tables = Object.fromEntries(Object.entries(others).map(([id, months]) => [id, tableOf(months)]));
  const candidates: Driver[] = Object.keys(others).flatMap((id) => [{ id, lag: 0 as const }, { id, lag: 1 as const }]);
  const model = choose(rows, candidates, tables);
  const none: Relation = { drivers: [], intercept: 0, slopes: [], r2: 0, mae: 0, rmse: 0, n: rows.length, strong: false };
  if (!model) return none;

  // De eerlijke toets: per weggelaten maand opnieuw kiezen en schatten.
  const errors: number[] = [];
  const truths: number[] = [];
  rows.forEach((row, i) => {
    const fit = choose(rows.filter((_, j) => j !== i), candidates, tables);
    const x = fit?.drivers.map((d) => valueAt(tables, d, row.month));
    if (!fit || !x || x.some((v) => v === undefined)) return;
    errors.push(row.value - predict(fit.beta, x as number[]));
    truths.push(row.value);
  });
  if (errors.length < MIN_OVERLAP) return none;
  const mean = truths.reduce((a, b) => a + b, 0) / truths.length;
  const total = truths.reduce((a, v) => a + (v - mean) ** 2, 0);
  const squared = errors.reduce((a, e) => a + e * e, 0);
  const r2 = total > 0 ? 1 - squared / total : 0;
  const relation: Relation = {
    drivers: model.drivers, intercept: model.beta[0], slopes: model.beta.slice(1), r2,
    mae: errors.reduce((a, e) => a + Math.abs(e), 0) / errors.length, rmse: Math.sqrt(squared / errors.length), n: rows.length,
    strong: r2 >= MIN_R2,
  };
  return relation;
}

/**
 * De reeks aangevuld met berekende maanden, van de eerste maand waarin alle verklarende reeksen er zijn tot de
 * laatste meting. Gemeten maanden blijven zoals ze zijn.
 */
export function rebuild(target: Month[], others: Record<string, Month[]>, relation: Relation) {
  const tables = Object.fromEntries(Object.entries(others).map(([id, months]) => [id, tableOf(months)]));
  const measured = tableOf(target);
  const known = target.filter((m) => m.value !== null);
  const starts = relation.drivers.map((d) => {
    const first = others[d.id]?.find((m) => m.value !== null)?.month;
    return first ? nextMonth(first, d.lag) : null;
  });
  if (!known.length || starts.some((s) => s === null)) return { months: target, computed: target.map(() => false) };
  // Pas als alle verklarende reeksen er zijn; nooit later dan de eerste meting.
  const ready = (starts as string[]).sort().at(-1)!;
  const from = ready < known[0].month ? ready : known[0].month;
  const until = known.at(-1)!.month;
  const months: Month[] = [];
  const computed: boolean[] = [];
  for (let month = from; month <= until; month = nextMonth(month)) {
    const value = measured.get(month);
    if (value !== undefined) {
      months.push({ month, value });
      computed.push(false);
      continue;
    }
    const x = relation.drivers.map((d) => valueAt(tables, d, month));
    const ok = x.every((v) => v !== undefined);
    months.push({ month, value: ok ? relation.intercept + relation.slopes.reduce((s, b, k) => s + b * (x[k] as number), 0) : null });
    computed.push(ok);
  }
  return { months, computed };
}
