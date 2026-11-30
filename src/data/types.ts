// Gegevensmodel van het platform. De voorbeelddata en latere echte bronnen leveren allebei deze vormen.

export type ThemeId = 'biodiversity' | 'water' | 'soil' | 'climate';
export type AreaType = 'heide' | 'bos' | 'stuifzand' | 'laagveen' | 'hoogveen' | 'rivier';
export type Province =
  | 'Drenthe' | 'Flevoland' | 'Friesland' | 'Gelderland' | 'Limburg' | 'Noord-Brabant' | 'Noord-Holland'
  | 'Overijssel' | 'Utrecht' | 'Zuid-Holland';

/** [lat, lon] */
export type LatLon = [number, number];

export type AreaInfo = {
  slug: string;
  name: string;
  provinces: Province[];
  type: AreaType;
  /** Indicatief, met de hand ingevuld. */
  managers: string[];
  /** true: grens uit het Natura 2000-register; false: grens van een Nationaal Park. */
  natura2000: boolean;
  featured?: boolean;
};

export type Area = AreaInfo & { ha: number; bbox: [LatLon, LatLon]; polygons: LatLon[][][] };

export type VariableId =
  | 'speciesCount' | 'birdIndex' | 'observations'
  | 'groundwater' | 'waterNitrate' | 'waterOxygen'
  | 'soilPh' | 'soilMoisture' | 'soilTemperature' | 'nitrogen'
  | 'temperature' | 'precipitation' | 'droughtDeficit';

/** Binnen min–max telt als 100; daarbuiten loopt de score over `tolerance` lineair af naar 0. */
export type Reference = { min?: number; max?: number; tolerance: number };

export type Variable = {
  id: VariableId;
  theme: ThemeId;
  unit: string;
  digits: number;
  /** Hoe dagen of maanden worden samengevoegd. */
  aggregate: 'mean' | 'sum';
  frequency: 'day' | 'month';
  source: string;
  resolution_m: number | null;
  confidence_tier: 1 | 2 | 3;
};

export type PointStatus = 'ok' | 'suspect';
export type Point = { observed_at: string; value: number; status: PointStatus };

/** Eenheid, bron, resolutie en betrouwbaarheid gelden voor alle punten in de reeks. */
export type Series = {
  area: string;
  variable: VariableId;
  unit: string;
  source: string;
  resolution_m: number | null;
  confidence_tier: 1 | 2 | 3;
  updated_at: string;
  simulated: boolean;
  /** Oplopend in tijd; ontbrekende dagen ontbreken gewoon. */
  points: Point[];
  reference: Reference | null;
};

export type TaxonGroup = 'birds' | 'mammals' | 'reptiles' | 'insects' | 'plants' | 'fungi';
export type Species = { id: string; nl: string; en: string; latin: string; group: TaxonGroup };

export type SpeciesRecord = { species: string; date: string; count: number; position: LatLon };

export type MeasureKind = 'mowing' | 'sodCutting' | 'rewetting' | 'grazing' | 'thinning';
export type Measure = { id: string; date: string; kind: MeasureKind; hectares: number };

export type StationKind = 'groundwater' | 'water' | 'soil' | 'weather';
export type Station = { id: string; kind: StationKind; position: LatLon };

export type DataProvider = {
  listAreas(): Promise<Area[]>;
  getSeries(slug: string, variable: VariableId): Promise<Series>;
  getSpecies(): Species[];
  getRecords(slug: string): Promise<SpeciesRecord[]>;
  getMeasures(slug: string): Promise<Measure[]>;
  getStations(slug: string): Promise<Station[]>;
};
