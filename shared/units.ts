// Eenheden omrekenen: alleen hier, met tests (CLAUDE.md).

/** Internationale voet in meter. */
export const METRES_PER_FOOT = 0.3048;

/** Voet → meter (USGS geeft de grondwaterstand in voet onder maaiveld). */
export const feetToMetres = (feet: number) => feet * METRES_PER_FOOT;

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
