// Eenheden omrekenen: alleen hier, met tests (CLAUDE.md).

/** Internationale voet in meter. */
export const METRES_PER_FOOT = 0.3048;

/** Voet → meter (USGS geeft de grondwaterstand in voet onder maaiveld). */
export const feetToMetres = (feet: number) => feet * METRES_PER_FOOT;

/** Kubieke voet per seconde → m³/s. */
export const cubicFeetToCubicMetres = (cfs: number) => cfs * METRES_PER_FOOT ** 3;
