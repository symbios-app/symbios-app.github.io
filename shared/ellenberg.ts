// Wat de planten zeggen: het gemiddelde van de Ellenberg-waarden (Tichý e.a. 2023, CC BY 4.0) van de wilde
// vaatplanten die in een gebied gezien zijn, naast wat er gemeten of geschat is. Zie docs/decisions/019-ellenberg.md.
// Ellenberg-waarden zijn een ordinale schaal; het gemiddelde over de soorten (zonder weging) is het gebruikelijke maat.

export type EllenbergTable = Record<string, (number | null)[]>;
export const ELLENBERG_COLUMNS = ['moisture', 'reaction', 'nutrients'] as const;
export type EllenbergKind = (typeof ELLENBERG_COLUMNS)[number];
export type Mean = { mean: number; n: number };
export type PlantIndicators = { matched: number; total: number } & Record<EllenbergKind, Mean | null>;

/** "Calluna vulgaris (L.) Hull" → "calluna vulgaris"; null als het geen soortnaam is. */
export function binomial(name: string): string | null {
  const m = /^([A-Z][a-z-]+) (?:× ?)?([a-z][a-z-]+)/.exec(name.trim());
  return m ? `${m[1]} ${m[2]}`.toLowerCase() : null;
}

/** De waarden van een soort; anders van de groep (aggr.) waar hij in valt. */
export const lookup = (table: EllenbergTable, species: string) => table[species] ?? table[`${species} aggr.`] ?? null;

/** Gemiddelden over de soorten met een waarde; minstens 10 soorten, anders zegt het te weinig. */
export const MIN_SPECIES = 10;
export function plantIndicators(table: EllenbergTable, names: string[]): PlantIndicators {
  const species = [...new Set(names.map(binomial).filter((n): n is string => n !== null))];
  const found = species.map((s) => lookup(table, s)).filter((v): v is (number | null)[] => v !== null);
  const mean = (column: number): Mean | null => {
    const values = found.map((v) => v[column]).filter((v): v is number => v !== null);
    return values.length >= MIN_SPECIES ? { mean: values.reduce((a, b) => a + b, 0) / values.length, n: values.length } : null;
  };
  return { matched: found.length, total: species.length, moisture: mean(0), reaction: mean(1), nutrients: mean(2) };
}

/**
 * Klassen, ruw, om planten en metingen naast elkaar te zetten. Zuurgraad: de omschrijvingen van Ellenberg (1 sterk
 * zuur … 9 kalkrijk) naast de gebruikelijke pH-klassen (pH-H₂O). Vocht: de omschrijvingen van Ellenberg (1–3 droog …
 * 9 nat) naast de gemiddelde grondwaterstand, ongeveer zoals de Nederlandse grondwatertrappen.
 */
export const REACTION_CLASSES = ['veryAcid', 'acid', 'moderate', 'neutral', 'basic'] as const;
export const MOISTURE_CLASSES = ['dry', 'moist', 'damp', 'wet'] as const;
export const NUTRIENT_CLASSES = ['veryPoor', 'poor', 'moderate', 'rich', 'veryRich'] as const;
export type ReactionClass = (typeof REACTION_CLASSES)[number];
export type MoistureClass = (typeof MOISTURE_CLASSES)[number];
export type NutrientClass = (typeof NUTRIENT_CLASSES)[number];

const step = <T>(classes: readonly T[], bounds: number[], value: number) => classes[bounds.filter((b) => value >= b).length];
export const reactionClass = (r: number): ReactionClass => step(REACTION_CLASSES, [2.5, 4.5, 6.5, 7.5], r);
export const phClass = (ph: number): ReactionClass => step(REACTION_CLASSES, [4.5, 5.5, 6.5, 7.5], ph);
export const moistureClass = (m: number): MoistureClass => step(MOISTURE_CLASSES, [4.5, 6.5, 8.5], m);
/** Grondwater in m onder maaiveld: dieper is droger. */
export const groundwaterClass = (depth: number): MoistureClass => MOISTURE_CLASSES[3 - [0.4, 0.8, 1.4].filter((b) => depth >= b).length];
export const nutrientClass = (n: number): NutrientClass => step(NUTRIENT_CLASSES, [2.5, 4.5, 6.5, 8.5], n);

/** Past het bij elkaar? Hoogstens één klasse verschil telt als passend: beide zijn ruw. */
export function agrees<T>(classes: readonly T[], a: T, b: T) {
  return Math.abs(classes.indexOf(a) - classes.indexOf(b)) <= 1;
}
