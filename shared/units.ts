// Eenheden omrekenen: alleen hier, met tests (CLAUDE.md).

/** Internationale voet in meter. */
export const METRES_PER_FOOT = 0.3048;

/** Voet → meter (USGS geeft de grondwaterstand in voet onder maaiveld). */
export const feetToMetres = (feet: number) => feet * METRES_PER_FOOT;

/** Grondwater: diepte onder maaiveld (m) en maaiveldhoogte (m NAP) → stand ten opzichte van NAP (m). */
export const depthToLevel = (ground: number, depth: number) => ground - depth;

/** Kubieke voet per seconde → m³/s. */
export const cubicFeetToCubicMetres = (cfs: number) => cfs * METRES_PER_FOOT ** 3;

/** NO₂: 46,0055 g/mol en 24,45 l/mol (25 °C, 1 atm, zoals de WHO rekent): 1 ppb ≈ 1,88 µg/m³. */
export const NO2_UG_PER_PPB = 46.0055 / 24.45;

const unitOf = (unit: string) => unit.trim().toLowerCase().replace('μ', 'µ').replace('ug', 'µg').replace('m3', 'm³');

/** µg/m³, ook geschreven als ug/m3 of met een Griekse mu. */
export const isMicrogramsPerCubicMetre = (unit: string) => unitOf(unit) === 'µg/m³';

/** Een NO₂-concentratie in µg/m³ (OpenAQ geeft ppm, ppb of µg/m³); null bij een onbekende eenheid. */
export function no2ToMicrograms(value: number, unit: string): number | null {
  const u = unitOf(unit);
  if (u === 'µg/m³') return value;
  if (u === 'ppb') return value * NO2_UG_PER_PPB;
  if (u === 'ppm') return value * 1000 * NO2_UG_PER_PPB;
  return null;
}

/* ---------- Weergave-eenheden (Instellingen → Eenheden) ----------
 * Intern en in de score blijft alles metrisch (°C, km/u, mm). Alleen wat de lezer ziet wordt omgerekend. */

export type TemperatureUnit = 'C' | 'F';
export type WindUnit = 'kmh' | 'ms' | 'bft' | 'mph';
export type RainUnit = 'mm' | 'inch';
export type DisplayUnits = { temperature: TemperatureUnit; wind: WindUnit; rain: RainUnit };
export const METRIC: DisplayUnits = { temperature: 'C', wind: 'kmh', rain: 'mm' };

export const KM_PER_MILE = 1.609344;
export const MM_PER_INCH = 25.4;
export const celsiusToFahrenheit = (c: number) => (c * 9) / 5 + 32;
export const kmhToMs = (kmh: number) => kmh / 3.6;
export const kmhToMph = (kmh: number) => kmh / KM_PER_MILE;
export const mmToInch = (mm: number) => mm / MM_PER_INCH;
/** Beaufort uit de windsnelheid: v = 0,836 · B^1,5 m/s (WMO), dus B = (v / 0,836)^⅔; hoogstens 12. */
export const kmhToBeaufort = (kmh: number) => Math.min(12, (Math.max(0, kmhToMs(kmh)) / 0.836) ** (2 / 3));

/** Hoe een interne eenheid getoond wordt: de nieuwe eenheid, de omrekening en hoeveel decimalen erbij moeten. */
export type Conversion = { unit: string; convert: (value: number) => number; back: (value: number) => number; extraDigits: number };

/**
 * De omrekening van een waarde in `unit` naar de gekozen weergave, of null als er niets om te rekenen is. Bij een verschil
 * (`difference`) alleen de schaal: +2 °C is +3,6 °F, niet +35,6 °F. Een verschil in Beaufort bestaat niet (de schaal is
 * niet lineair); dat wordt m/s.
 */
export function conversionOf(unit: string, units: DisplayUnits, difference = false): Conversion | null {
  if (unit === '°C' && units.temperature === 'F') {
    return difference
      ? { unit: '°F', convert: (v) => (v * 9) / 5, back: (v) => (v * 5) / 9, extraDigits: 0 }
      : { unit: '°F', convert: celsiusToFahrenheit, back: (v) => ((v - 32) * 5) / 9, extraDigits: 0 };
  }
  if (unit === 'km/u' && units.wind !== 'kmh') {
    if (units.wind === 'mph') return { unit: 'mph', convert: kmhToMph, back: (v) => v * KM_PER_MILE, extraDigits: 0 };
    if (units.wind === 'bft' && !difference) return { unit: 'Bft', convert: kmhToBeaufort, back: (v) => 0.836 * Math.max(0, v) ** 1.5 * 3.6, extraDigits: 0 };
    return { unit: 'm/s', convert: kmhToMs, back: (v) => v * 3.6, extraDigits: 1 };
  }
  if (unit === 'mm' && units.rain === 'inch') return { unit: 'inch', convert: mmToInch, back: (v) => v * MM_PER_INCH, extraDigits: 1 };
  return null;
}
