// Gegevensmodel. Alles komt van echte, open bronnen; er worden geen waarden verzonnen.
import type { Bbox, Polygon } from '../../shared/geo';
import type { Placement } from '../../shared/score';

export type { Placement };

export type AreaKind = 'natura2000' | 'park' | 'protected' | 'point' | 'drawn';

export type Area = {
  /** Stabiele verwijzing, ook gebruikt in de URL (zie data/areas.ts). */
  ref: string;
  kind: AreaKind;
  name: string;
  polygons: Polygon[];
  bbox: Bbox;
  ha: number;
  /** Punt waarop modelbronnen (weer, lucht, bodem) worden gevraagd. */
  centre: { lat: number; lon: number };
  /** Soort bescherming volgens de bron (WDPA: National Park, Ramsar Site …), in plaats van het algemene soortlabel. */
  designation?: string;
};

export type ThemeId = 'biodiversity' | 'water' | 'soil' | 'climate' | 'air';

export type VariableId =
  | 'observations' | 'speciesCount'
  | 'groundwater' | 'waterBalance'
  | 'soilMoisture' | 'deepSoilMoisture' | 'soilTemperature'
  | 'temperature' | 'maxTemperature' | 'minTemperature' | 'precipitation' | 'evaporation' | 'droughtDeficit' | 'humidity' | 'wind'
  | 'sunshine' | 'fireRisk'
  | 'ammonia' | 'nitrogenDioxide' | 'pm25'
  | 'ndvi' | 'ndmi';

/** Wat voor gegevens een bron levert; staat bij elke grafiek. */
export type SourceKind = 'observations' | 'measurements' | 'model' | 'satellite' | 'own';
export type SourceId = 'openmeteo' | 'cams' | 'luchtmeetnet' | 'bro' | 'gbif' | 'sentinel2' | 'soilgrids' | 'ellenberg'
  | 'bodemkaart' | 'habitattypen' | 'nnn' | 'worldcover' | 'brp' | 'rivmdepositie' | 'rws' | 'pdok' | 'osm' | 'wdpa';

export type Variable = {
  id: VariableId;
  theme: ThemeId;
  unit: string;
  digits: number;
  aggregate: 'mean' | 'sum';
  frequency: 'day' | 'month' | 'year';
  source: SourceId;
  resolution_m: number | null;
  confidence_tier: 1 | 2 | 3;
};

export type Point = { observed_at: string; value: number; status?: 'ok' | 'suspect' };

/** Eenheid, bron, resolutie en betrouwbaarheid gelden voor alle punten in de reeks. */
export type Series = {
  variable: VariableId;
  unit: string;
  source: SourceId;
  resolution_m: number | null;
  confidence_tier: 1 | 2 | 3;
  /** Oplopend in tijd; ontbrekende dagen ontbreken. */
  points: Point[];
  /** Extra uitleg over deze specifieke reeks, bv. welke peilbuis. */
  note?: string;
  /** Waar gemeten of berekend is, ten opzichte van het gebied. */
  where?: Placement;
  /** Vanaf deze dag zijn de waarden voorlopig (uit de verwachting, nog niet uit het archief). */
  provisionalFrom?: string;
  /** De weersverwachting voor de komende dagen (vanaf vandaag). Geen meting: staat los van `points` en telt nergens mee. */
  outlook?: Point[];
};

export type Well = { id: string; lat: number; lon: number; ground: number; gld: string; first: string; last: string; /** km buiten het gebied, 0 = erin */ km: number };

export type SpeciesGroup = 'birds' | 'mammals' | 'reptiles' | 'insects' | 'plants' | 'mosses' | 'fungi' | 'other';

export type SpeciesRow = {
  key: number;
  latin: string;
  dutch: string | null;
  /** Engelse naam; ontbreekt in oudere bewaarde antwoorden. */
  english?: string | null;
  group: SpeciesGroup;
  records: number;
};

export type SpeciesRecord = { key: number; name: string; group: SpeciesGroup; date: string; lat: number; lon: number };

/** Door de gebruiker zelf vastgelegd en in de eigen browser bewaard. */
export type MeasureKind = 'mowing' | 'sodCutting' | 'rewetting' | 'grazing' | 'thinning' | 'other';
export type Measure = { id: string; date: string; kind: MeasureKind; note: string };

/** Bodemeigenschappen op één diepte (SoilGrids, omgerekend naar gangbare eenheden). */
export type SoilValues = {
  /** pH in water. */
  ph: number | null;
  /** Kationuitwisselingscapaciteit, cmol(c)/kg. */
  cec: number | null;
  /** Organische koolstof, g/kg. */
  soc: number | null;
  /** Klei, silt en zand, massaprocent van de fijne aarde. */
  clay: number | null;
  silt: number | null;
  sand: number | null;
  /** Dichtheid (droge bulkdichtheid), kg/dm³. */
  density: number | null;
  /** Totale stikstof, g/kg. */
  nitrogen: number | null;
  /** Grind en stenen (> 2 mm), volumeprocent. */
  gravel: number | null;
  /** Organische koolstof per volume, kg/m³. */
  carbonDensity: number | null;
};
export type SoilLayer = SoilValues & { top: number; bottom: number };
/** Lagen van boven naar beneden: 0–5, 5–15, 15–30, 30–60, 60–100 en 100–200 cm. */
export type SoilProfile = { layers: SoilLayer[] };
