// Verbanden zoeken in de gegevens van één plek, met vertraging. Per meetwaarde vensters van de lengte van de score
// (een dag, week of maand), zonder seizoen (min hetzelfde venster in andere jaren). Daarna per oorzaak en vertraging
// (0, 1 week, 2 weken, 1 maand) de regressie straks = c + φ·nu + b·oorzaak: de eigen stand nu telt mee, zodat een
// trage maatstaf als grondwater niet aan de oorzaak wordt toegeschreven. Deterministisch; zie
// docs/decisions/025-verbanden-per-plek.md.
import { daysBetween, addDays } from './dates';
import type { Summary } from './score';

/** Vertragingen in dagen: dezelfde periode, 1 week, 2 weken en 1 maand eerder. */
export const LAGS = [0, 7, 14, 30] as const;
export type Lag = (typeof LAGS)[number];

/** Zoveel paren (venster nu, volgend venster) zijn nodig om een verband te toetsen. */
export const MIN_SAMPLES = 30;
/** Een verband telt alleen als het duidelijk is (t ≥ 3, ook na het proberen van vier vertragingen) en niet te klein. */
export const MIN_T = 3;
export const MIN_PARTIAL = 0.2;

export type Dated = { observed_at: string; value: number; status?: 'ok' | 'suspect' };

/** Vensterwaarden zonder seizoen, per dag (het venster dat op die dag eindigt), met de dag van de eerste waarde. */
export type Anomalies = {
  start: string;
  /** Vensterwaarde min het gewone niveau; NaN als het venster te weinig metingen heeft of er geen vergelijking is. */
  anomaly: Float64Array;
  /** Het gewone niveau voor een venster dat op dag i eindigt (ook voorbij de gegevens, uit eerdere jaren). */
  normalAt: (i: number) => number;
  /** De laatste gemeten dag (zonder verwachting). */
  last: number;
};

const YEAR = 365.2425;

/** Hoeveel dagen een venster gemeten moet zijn, zoals de score (shared/score.ts `covered`). */
const minDays = (len: number, sparse: boolean) => (sparse ? 1 : len === 1 ? 1 : len === 7 ? 5 : Math.ceil(len * (2 / 3)));

/**
 * Vensters van `len` dagen zonder seizoen. `ahead` (de verwachting) loopt door na de metingen; vergeleken wordt met
 * hetzelfde venster in andere jaren (minstens twee).
 */
export function anomalies(points: Dated[], ahead: Dated[], len: number, summary: Summary, sparse = false): Anomalies | null {
  const usable = points.filter((p) => p.status !== 'suspect');
  if (!usable.length) return null;
  const start = usable[0].observed_at;
  const lastDate = usable.at(-1)!.observed_at;
  const extra = ahead.filter((p) => p.observed_at > lastDate);
  const size = daysBetween(start, (extra.at(-1) ?? usable.at(-1)!).observed_at) + 1;
  const values = new Float64Array(size).fill(NaN);
  for (const p of [...usable, ...extra]) values[daysBetween(start, p.observed_at)] = p.value;

  // Sommen, tellingen en de laatste meting tot en met elke dag, voor vensters in één stap.
  const sum = new Float64Array(size + 1);
  const count = new Int32Array(size + 1);
  const lastSeen = new Int32Array(size).fill(-1);
  for (let i = 0; i < size; i++) {
    const v = values[i];
    sum[i + 1] = sum[i] + (Number.isNaN(v) ? 0 : v);
    count[i + 1] = count[i] + (Number.isNaN(v) ? 0 : 1);
    lastSeen[i] = Number.isNaN(v) ? (i ? lastSeen[i - 1] : -1) : i;
  }
  const need = minDays(len, sparse);
  const windowAt = new Float64Array(size).fill(NaN);
  for (let i = len - 1; i < size; i++) {
    const n = count[i + 1] - count[i + 1 - len];
    if (n < need) continue;
    windowAt[i] = summary === 'last' ? values[lastSeen[i]] : (sum[i + 1] - sum[i + 1 - len]) / n;
  }
  const years = Math.ceil(size / YEAR) + 1;
  const normalAt = (i: number, skipOwn = true) => {
    let total = 0;
    let n = 0;
    for (let k = -years; k <= years; k++) {
      if (k === 0 && skipOwn) continue;
      const j = i + Math.round(k * YEAR);
      if (j >= 0 && j < size && !Number.isNaN(windowAt[j])) { total += windowAt[j]; n++; }
    }
    return n >= 2 ? total / n : NaN;
  };
  const anomaly = new Float64Array(size).fill(NaN);
  for (let i = 0; i < size; i++) if (!Number.isNaN(windowAt[i])) anomaly[i] = windowAt[i] - normalAt(i);
  return { start, anomaly, normalAt: (i) => normalAt(i), last: daysBetween(start, lastDate) };
}

/** De dag `date` als plek in een reeks vensters (kan buiten de reeks vallen). */
export const indexOf = (a: Anomalies, date: string) => daysBetween(a.start, date);
export const dateOf = (a: Anomalies, i: number) => addDays(a.start, i);

export type Fit = {
  lag: Lag;
  n: number;
  /** straks = c + phi·nu + b·oorzaak (alles zonder seizoen). */
  c: number; phi: number; b: number;
  /** Partiële correlatie van de oorzaak met straks, gegeven nu; en de t-waarde daarvan. */
  r: number; t: number;
  /** Gewone fout van de voorspelling (spreiding van wat overblijft). */
  sd: number;
};

/**
 * Het verband tussen oorzaak `x` en gevolg `y` bij één vertraging: paren van het venster nu (eindigt op dag t) en het
 * volgende (t + len), de oorzaak in het venster dat op t + len − lag eindigt. Vensters overlappen niet. Null bij te
 * weinig paren.
 */
export function fitLag(y: Anomalies, x: Anomalies, len: number, lag: Lag): Fit | null {
  const shift = daysBetween(y.start, x.start);
  let n = 0, sx = 0, sy = 0, sz = 0;
  const xs: number[] = [], ys: number[] = [], zs: number[] = [];
  for (let t = y.last - len; t >= 0; t -= len) {
    const xi = t + len - lag - shift;
    if (xi < 0 || xi > x.last) continue;
    const next = y.anomaly[t + len], now = y.anomaly[t], cause = x.anomaly[xi];
    if (Number.isNaN(next) || Number.isNaN(now) || Number.isNaN(cause)) continue;
    xs.push(cause); ys.push(next); zs.push(now);
    sx += cause; sy += next; sz += now; n++;
  }
  if (n < MIN_SAMPLES) return null;
  const mx = sx / n, my = sy / n, mz = sz / n;
  let Sxx = 0, Szz = 0, Sxz = 0, Sxy = 0, Szy = 0, Syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my, dz = zs[i] - mz;
    Sxx += dx * dx; Szz += dz * dz; Sxz += dx * dz; Sxy += dx * dy; Szy += dz * dy; Syy += dy * dy;
  }
  const det = Sxx * Szz - Sxz * Sxz;
  if (!(det > 0) || !(Syy > 0)) return null;
  const b = (Sxy * Szz - Szy * Sxz) / det;
  const phi = (Szy * Sxx - Sxy * Sxz) / det;
  const c = my - b * mx - phi * mz;
  const rest = Syy * Szz - Szy * Szy;
  if (!(rest > 0)) return null;
  const r = (Sxy * Szz - Szy * Sxz) / Math.sqrt(det * rest);
  let residual = 0;
  for (let i = 0; i < n; i++) residual += (ys[i] - c - phi * zs[i] - b * xs[i]) ** 2;
  const t = r * Math.sqrt((n - 3) / Math.max(1e-12, 1 - r * r));
  return { lag, n, c, phi, b, r, t, sd: Math.sqrt(residual / (n - 3)) };
}

/** Duidelijk genoeg, met het teken `sign` (+1: meer oorzaak geeft meer gevolg)? */
export const agrees = (fit: Fit, sign: 1 | -1) => Math.abs(fit.t) >= MIN_T && Math.abs(fit.r) >= MIN_PARTIAL && Math.sign(fit.b) === sign;
/** Duidelijk de andere kant op dan verwacht. */
export const opposes = (fit: Fit, sign: 1 | -1) => Math.abs(fit.t) >= MIN_T && Math.abs(fit.r) >= MIN_PARTIAL && Math.sign(fit.b) === -sign;

/** Alle vertragingen geprobeerd: de duidelijkste die klopt, en of het verband hier de andere kant op wijst. */
export function searchLags(y: Anomalies, x: Anomalies, len: number, sign: 1 | -1) {
  const fits = LAGS.map((lag) => fitLag(y, x, len, lag)).filter((f): f is Fit => f !== null);
  const found = fits.filter((f) => agrees(f, sign)).sort((a, b) => Math.abs(b.t) - Math.abs(a.t));
  return { fits, found, against: !found.length && fits.some((f) => opposes(f, sign)) };
}
