// Getallen, eenheden en datums zoals de lezer ze in zijn taal verwacht. Alle tekst met een getal of datum loopt hierdoor,
// zodat Nederlands overal een komma heeft (-0,3%) en Engels een punt (-0.3%).
import type { Step } from '../../shared/aggregate';
import { addDays, toTime } from '../../shared/dates';
import { conversionOf, type DisplayUnits } from '../../shared/units';
import { currentDefaults } from '../data/local';

const isDutch = (locale: string) => locale.startsWith('nl');

/**
 * Een waarde zoals de lezer hem ziet (Instellingen → Eenheden): °F, m/s, Beaufort, mph of inch in plaats van °C, km/u of
 * mm. Wat al omgerekend is (°F …) blijft zoals het is. `difference`: een verschil, alleen de schaal.
 */
export function shownAs(value: number, unit: string, digits: number, difference = false, units: DisplayUnits = currentDefaults()) {
  const conversion = conversionOf(unit, units, difference);
  return conversion ? { value: conversion.convert(value), unit: conversion.unit, digits: digits + conversion.extraDigits } : { value, unit, digits };
}

/** Om een hele grafiek om te rekenen (ronde getallen op de as): de omrekening en de eenheid daarna. */
export function converterFor(unit: string, digits: number, units: DisplayUnits = currentDefaults(), difference = false) {
  const conversion = conversionOf(unit, units, difference);
  return conversion
    ? { unit: conversion.unit, digits: digits + conversion.extraDigits, convert: conversion.convert, same: false }
    : { unit, digits, convert: (v: number) => v, same: true };
}

/** Terug van wat de lezer invult (°F …) naar de interne eenheid (°C …), bijvoorbeeld voor een eigen grens. */
export const fromShown = (value: number, unit: string) => conversionOf(unit, currentDefaults())?.back(value) ?? value;

/** De eenheid zoals de lezer hem ziet (°F in plaats van °C …). */
export const shownUnit = (unit: string) => shownAs(0, unit, 0).unit;

/** Een getal met vaste decimalen; met `sign` ook een plus ("+0,3"). Iets wat op nul afrondt, krijgt nooit een min ("-0,0"). */
export function formatNumber(value: number, digits: number, locale: string, sign = false) {
  const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  return rounded.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, signDisplay: sign ? 'exceptZero' : 'auto' });
}

/**
 * Eenheden die per taal anders heten. Intern blijft de Nederlandse code (`m -mv`, `km/u`); de lezer ziet die van zijn taal.
 * Kort voor tegels en tooltips, lang (voluit) voor astitels.
 */
const UNITS: Record<string, { nl: [string, string]; en: [string, string] }> = {
  'm -mv': { nl: ['m -mv', 'm onder maaiveld'], en: ['m below ground', 'm below ground'] },
  'm NAP': { nl: ['m NAP', 'm ten opzichte van NAP'], en: ['m NAP', 'm relative to NAP (Dutch sea level)'] },
  inch: { nl: ['inch', 'inch'], en: ['in', 'inches'] },
  'km/u': { nl: ['km/u', 'km/u'], en: ['km/h', 'km/h'] },
  uur: { nl: ['uur', 'uur'], en: ['h', 'hours'] },
};

/** De eenheid in de taal van de lezer, en in de gekozen weergave (°F …): alleen naast een getal dat ook zo getoond wordt. */
export function unitText(unit: string, locale: string, long = false, difference = false) {
  unit = shownAs(0, unit, 0, difference).unit;
  const known = UNITS[unit];
  if (!known) return unit;
  return known[isDutch(locale) ? 'nl' : 'en'][long ? 1 : 0];
}

/**
 * Een getal met zijn eenheid: "+2,4 °C", "-0,3%", "12 mm", "1,25 m -mv". Een procentteken staat direct achter het getal,
 * elke andere eenheid met een spatie ertussen. Zonder eenheid alleen het getal.
 */
/** De eenheid van een verschil: een verschil in diepte onder maaiveld is gewoon een aantal meters. */
export const differenceUnit = (unit: string) => (unit === 'm -mv' || unit === 'm NAP' ? 'm' : unit);

/** `difference` (standaard bij `sign`): een verschil, bij omrekenen alleen de schaal (+2 °C = +3,6 °F). */
export function formatValue(value: number, unit: string, digits: number, locale: string, options: { sign?: boolean; long?: boolean; difference?: boolean } = {}) {
  ({ value, unit, digits } = shownAs(value, unit, digits, options.difference ?? options.sign));
  const number = formatNumber(value, digits, locale, options.sign);
  const shown = unitText(unit, locale, options.long);
  if (!shown) return number;
  return shown === '%' ? `${number}%` : `${number} ${shown}`;
}

/**
 * Een getal op de waardeas, met een korte eenheid ("20 °C", "40%", "1,5 m"): de astitel zegt al wat het is, dus bij de
 * grondwaterstand volstaat "m".
 */
export function formatAxisValue(value: number, unit: string, digits: number, locale: string) {
  return formatValue(value, unit === 'm -mv' || unit === 'm NAP' ? 'm' : unit, digits, locale);
}

/** Hoeveel decimalen maatstrepen nodig hebben om van elkaar te verschillen (0,5 en 1 → 1 decimaal). */
/**
 * Begint de as van een grafiek bij 0? Ja, tenzij 0 geen natuurlijk nulpunt is: temperatuur (°C, °F, K), pH, hoogtes ten
 * opzichte van NAP en luchtdruk. Daar zou een as vanaf 0 alle verschillen platdrukken. Elders maakt een as die niet bij
 * 0 begint kleine verschillen groot. Zie docs/decisions/027-grafieken-en-notatie.md.
 */
export function startsAtZero(unit: string) {
  const u = unit.trim().toLowerCase();
  return !['°c', '°f', 'k', 'ph', 'hpa', 'mbar'].includes(u) && !u.includes('nap');
}

export const tickDigits = (ticks: number[]) => Math.max(0, ...ticks.map((tick) => (String(tick).split('.')[1] ?? '').length));

/** Een astitel: grootheid en eenheid voluit ("Grondwaterstand (m onder maaiveld)"); zonder eenheid alleen de grootheid. */
export function axisTitle(name: string, unit: string, locale: string) {
  const shown = unitText(unit, locale, true);
  return shown ? `${name} (${shown})` : name;
}

/** De astitel van een meetwaarde: de naam voor de as als die anders is ("Aantal waarnemingen"), anders de gewone naam. */
export const variableAxis = (info: { name: string; axis?: string }, unit: string, locale: string) => axisTitle(info.axis ?? info.name, unit, locale);

const show = (date: string, locale: string, options: Intl.DateTimeFormatOptions) =>
  new Date(toTime(date)).toLocaleDateString(locale, { ...options, timeZone: 'UTC' });

/** Een meetmoment in de tijd van de kijker: "6 dec 2026 21:40". */
export const formatMoment = (iso: string, locale: string) =>
  new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Een los label begint met een hoofdletter ("Dec 2026"); een dag begint met een cijfer en blijft gelijk. */
const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** "30 nov – 6 dec 2026", "6 dec 2025 – 5 dec 2026" of "6 – 12 dec 2026": het jaar alleen aan het eind als het gelijk is. */
function dayRange(from: string, to: string, locale: string) {
  if (from === to) return show(from, locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  const start = sameMonth ? show(from, locale, { day: 'numeric' }) : show(from, locale, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
  return `${start} – ${show(to, locale, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/**
 * Een datum zoals die bij de stap past: een maand is geen dag, en een week is een reeks dagen ("30 nov – 6 dec 2026").
 * Het jaar staat er altijd voluit bij, zodat "dec 26" nooit als 26 december gelezen kan worden. Met `within` wordt een
 * week ingekort tot de dagen waarvan er gegevens zijn (de eerste en laatste week van een periode zijn vaak niet heel).
 */
export function formatDate(date: string, step: Step, locale: string, within?: { from?: string; to?: string }) {
  if (step === 'year') return show(date, locale, { year: 'numeric' });
  if (step === 'month') return capital(show(date, locale, { month: 'short', year: 'numeric' }));
  if (step === 'week') {
    const start = within?.from && within.from > date ? within.from : date;
    const end = addDays(date, 6);
    return dayRange(start, within?.to && within.to < end ? within.to : end, locale);
  }
  return show(date, locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Welke periode een grafiek echt laat zien, van de eerste tot de laatste waarde: per maand "Dec 2025 – nov 2026", per jaar
 * "2016 – 2026", anders dagen ("30 nov – 6 dec 2026"). Zo staat er nooit een datum bij die niet bij de gegevens hoort.
 */
export function spanText(from: string, to: string, step: Step, locale: string) {
  if (step === 'year') return from.slice(0, 4) === to.slice(0, 4) ? from.slice(0, 4) : `${from.slice(0, 4)} – ${to.slice(0, 4)}`;
  if (step === 'month') {
    if (from.slice(0, 7) === to.slice(0, 7)) return formatDate(from, 'month', locale);
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    return `${capital(show(from, locale, { month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }))} – ${show(to, locale, { month: 'short', year: 'numeric' })}`;
  }
  return dayRange(from, to, locale);
}

export type Tick = { time: number; label: string };

/** Onder deze lengte (in dagen) staan dagen op de as ("30 nov"); daarboven alleen maanden. */
export const MONTH_TICKS_FROM = 62;
const MONTH_STEPS = [1, 2, 3, 4, 6, 12, 24, 36, 60, 120];

/**
 * Maatstrepen op de tijdas, hoogstens `max`. Vanaf twee maanden alleen maandnamen ("jan", "feb"; in het Engels "Jan",
 * "Feb"), steeds het begin van de maand. Beslaat de as meer dan 12 maanden, dan staat het jaar bij januari ("jan 2025").
 * Korter dan twee maanden: dag en maand ("30 nov"), nooit een volledige datum.
 */
export function timeTicks(from: number, to: number, max: number, locale: string): Tick[] {
  const start = new Date(from);
  const end = new Date(to);
  const days = (to - from) / 86_400_000;
  if (days < MONTH_TICKS_FROM) {
    const every = Math.max(1, Math.ceil((days + 1) / Math.max(1, max)));
    const first = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + (start.getUTCHours() || start.getUTCMinutes() ? 1 : 0));
    const ticks: Tick[] = [];
    for (let time = first; time <= to; time += every * 86_400_000) {
      ticks.push({ time, label: new Date(time).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }) });
    }
    return ticks;
  }
  const index = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth();
  // De eerste hele maand op de as.
  const firstMonth = index(start) + (start.getUTCDate() > 1 || start.getUTCHours() > 0 ? 1 : 0);
  const lastMonth = index(end);
  const months = index(end) - index(start) + 1;
  const every = MONTH_STEPS.find((k) => Math.floor((lastMonth - firstMonth) / k) + 1 <= Math.max(1, max)) ?? 120;
  const withYear = months > 12;
  const ticks: Tick[] = [];
  for (let m = firstMonth; m <= lastMonth; m++) {
    if (m % every !== 0) continue;
    const date = new Date(Date.UTC(Math.floor(m / 12), m % 12, 1));
    const january = m % 12 === 0;
    const name = date.toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' });
    ticks.push({ time: date.getTime(), label: withYear && january ? `${name} ${date.getUTCFullYear()}` : name });
  }
  return ticks;
}
