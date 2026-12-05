// Het kritische niveau voor ammoniak hangt af van wat er groeit (UNECE 2007; Cape e.a. 2009): jaargemiddeld 1 µg/m³
// waar korstmossen en mossen een belangrijk deel van het ecosysteem zijn, anders 3 µg/m³ (hogere planten). Of dat zo
// is, volgt uit de wilde waarnemingen van de laatste tien jaar (GBIF). Zie docs/decisions/018-ammoniak-per-plek.md.

export const AMMONIA_SENSITIVE = 1;
export const AMMONIA_PLANTS = 3;

/** GBIF-sleutels. Korstmossen zijn geen taxon: dit zijn de klassen en de orde waar vrijwel alle korstmossen in vallen. */
export const LICHEN_CLASSES: Record<string, number> = { Lecanoromycetes: 180, Arthoniomycetes: 313, Lichinomycetes: 314, Coniocybomycetes: 10874653 };
export const LICHEN_ORDERS: Record<string, number> = { Verrucariales: 1043 };
/** Bladmossen, levermossen en hauwmossen. */
export const MOSS_PHYLA: Record<string, number> = { Bryophyta: 35, Marchantiophyta: 9, Anthocerotophyta: 13 };
/** Vaatplanten (hogere planten). */
export const VASCULAR_PHYLUM = 7707728;

export const LICHEN_KEYS = [...Object.values(LICHEN_CLASSES), ...Object.values(LICHEN_ORDERS)];
export const MOSS_KEYS = Object.values(MOSS_PHYLA);

/**
 * Wanneer korstmossen en mossen "een belangrijk deel" zijn: minstens 20 soorten én minstens 20% van de plantachtige
 * soorten (korstmossen, mossen en vaatplanten). Geijkt op 13 plekken: heide en duin 26–39%, stad, dierentuin,
 * botanische tuin, kinderboerderij en landbouwgebied 6–19%.
 */
export const MIN_SENSITIVE_SPECIES = 20;
export const MIN_SENSITIVE_SHARE = 0.2;

/** Aantal wilde soorten per groep sinds `since`. */
export type PlantBasis = { lichens: number; mosses: number; vascular: number; since: string };
export type AmmoniaLevel = { max: number; basis: PlantBasis | null; share: number | null };

export function ammoniaLevel(basis: PlantBasis | null | undefined): AmmoniaLevel {
  if (!basis) return { max: AMMONIA_PLANTS, basis: null, share: null };
  const sensitive = basis.lichens + basis.mosses;
  const all = sensitive + basis.vascular;
  const share = all ? sensitive / all : null;
  const important = sensitive >= MIN_SENSITIVE_SPECIES && share !== null && share >= MIN_SENSITIVE_SHARE;
  return { max: important ? AMMONIA_SENSITIVE : AMMONIA_PLANTS, basis, share };
}

type Taxon = { kingdom?: string; phylum?: string; class?: string; order?: string };
export const isLichen = (t: Taxon) => (t.class !== undefined && t.class in LICHEN_CLASSES) || (t.order !== undefined && t.order in LICHEN_ORDERS);
export const isMoss = (t: Taxon) => t.phylum !== undefined && t.phylum in MOSS_PHYLA;
