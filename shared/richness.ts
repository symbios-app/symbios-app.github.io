// Hoe volledig de soortenlijst van een gebied is. Het aantal gemelde soorten hangt sterk af van hoeveel er wordt
// waargenomen: een plek waar zelden iemand komt, lijkt arm. Chao1 schat uit de soorten die maar één of twee keer gemeld
// zijn hoeveel soorten er minstens zijn (Chao 1984; de vorm met biascorrectie, Chao & Chiu 2016, werkt ook zonder
// soorten die twee keer gemeld zijn). Een schatting, geen telling: waarnemers melden opvallende soorten vaker.
// Zie docs/decisions/032-assen-en-soortenrijkdom.md.

export type Richness = {
  /** Aantal (wilde) waarnemingen. */
  observations: number;
  /** Aantal gemelde soorten. */
  species: number;
  /** Geschat aantal soorten (Chao1), of null bij minder dan twee waarnemingen. */
  estimate: number | null;
};

/** Uit het aantal waarnemingen per soort. */
export function richness(counts: number[]): Richness {
  const own = counts.filter((c) => c > 0);
  const observations = own.reduce((a, b) => a + b, 0);
  const species = own.length;
  if (observations < 2) return { observations, species, estimate: null };
  const f1 = own.filter((c) => c === 1).length;
  const f2 = own.filter((c) => c === 2).length;
  const estimate = species + ((observations - 1) / observations) * ((f1 * (f1 - 1)) / (2 * (f2 + 1)));
  return { observations, species, estimate: Math.round(estimate) };
}

/** Welk deel van de geschatte soorten gemeld is (0–1), of null. */
export const completeness = (r: Pick<Richness, 'species' | 'estimate'>) => (r.estimate ? Math.min(1, r.species / r.estimate) : null);

/** Is minder dan 70% van de geschatte soorten gemeld, dan zegt het aantal soorten vooral hoe vaak er iemand kijkt. */
export const WELL_COVERED = 0.7;
export const fewObservations = (r: Pick<Richness, 'species' | 'estimate'>) => {
  const share = completeness(r);
  return share !== null && share < WELL_COVERED;
};
