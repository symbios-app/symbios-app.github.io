// Meetwaarden en hun referentiewaarden per gebiedstype. De referenties zijn VOORBEELDWAARDEN om de
// werking te tonen, geen wetenschappelijke normen (zie de pagina Methodologie).
import type { AreaType, Reference, ThemeId, Variable, VariableId } from './types';

const v = (
  id: VariableId, theme: ThemeId, unit: string, digits: number, source: string,
  extra: Partial<Variable> = {},
): Variable => ({
  id, theme, unit, digits, source, aggregate: 'mean', frequency: 'day', resolution_m: null, confidence_tier: 2, ...extra,
});

/** De bron beschrijft wat een echte koppeling zou gebruiken; nu is alles gesimuleerd. */
export const VARIABLES: Record<VariableId, Variable> = {
  speciesCount: v('speciesCount', 'biodiversity', '', 0, 'GBIF / waarneming.nl', { frequency: 'month' }),
  birdIndex: v('birdIndex', 'biodiversity', '', 0, 'Broedvogelmonitoring', { frequency: 'month' }),
  observations: v('observations', 'biodiversity', '', 0, 'GBIF / waarneming.nl', { frequency: 'month', aggregate: 'sum' }),
  groundwater: v('groundwater', 'water', 'm -mv', 2, 'BRO-peilbuizen'),
  waterNitrate: v('waterNitrate', 'water', 'mg/L', 1, 'Waterschap / Waterinfo', { frequency: 'month' }),
  waterOxygen: v('waterOxygen', 'water', 'mg/L', 1, 'Waterschap / Waterinfo', { frequency: 'month' }),
  soilPh: v('soilPh', 'soil', 'pH', 2, 'Bodemsensoren', { confidence_tier: 1, resolution_m: 1 }),
  soilMoisture: v('soilMoisture', 'soil', '%', 0, 'Sentinel-1', { resolution_m: 10 }),
  soilTemperature: v('soilTemperature', 'soil', '°C', 1, 'Open-Meteo', { resolution_m: 9000, confidence_tier: 3 }),
  nitrogen: v('nitrogen', 'soil', 'kg N/ha/jr', 1, 'CAMS / RIVM', { frequency: 'month', resolution_m: 11000, confidence_tier: 3 }),
  temperature: v('temperature', 'climate', '°C', 1, 'KNMI', { resolution_m: 1000 }),
  precipitation: v('precipitation', 'climate', 'mm', 1, 'KNMI', { resolution_m: 1000, aggregate: 'sum' }),
  droughtDeficit: v('droughtDeficit', 'climate', 'mm', 0, 'KNMI', { resolution_m: 1000 }),
};

export const VARIABLE_IDS = Object.keys(VARIABLES) as VariableId[];
export const THEMES: ThemeId[] = ['biodiversity', 'water', 'soil', 'climate'];
export const variablesOfTheme = (theme: ThemeId) => VARIABLE_IDS.filter((id) => VARIABLES[id].theme === theme);

type Profile = {
  /** Grondwaterstand (m onder maaiveld) die bij dit type past. */
  groundwater: number;
  ph: [number, number];
  moisture: [number, number];
  /** Kritische stikstofdepositie (voorbeeldwaarde). */
  nitrogen: number;
  species: number;
};

export const PROFILES: Record<AreaType, Profile> = {
  heide: { groundwater: 1.1, ph: [4.0, 5.2], moisture: [25, 55], nitrogen: 14, species: 140 },
  bos: { groundwater: 2.4, ph: [4.0, 5.5], moisture: [22, 50], nitrogen: 17, species: 170 },
  stuifzand: { groundwater: 3.0, ph: [4.2, 5.5], moisture: [12, 35], nitrogen: 11, species: 95 },
  laagveen: { groundwater: 0.25, ph: [5.2, 7.0], moisture: [60, 90], nitrogen: 17, species: 190 },
  hoogveen: { groundwater: 0.2, ph: [3.6, 4.6], moisture: [65, 92], nitrogen: 9, species: 105 },
  rivier: { groundwater: 0.6, ph: [6.0, 7.6], moisture: [50, 82], nitrogen: 24, species: 200 },
};

export function referenceFor(variable: VariableId, type: AreaType): Reference | null {
  const p = PROFILES[type];
  switch (variable) {
    case 'speciesCount': return { min: p.species, tolerance: p.species * 0.6 };
    case 'birdIndex': return { min: 100, tolerance: 40 };
    case 'groundwater': return { min: p.groundwater * 0.7, max: p.groundwater * 1.1 + 0.05, tolerance: Math.max(0.35, p.groundwater * 0.4) };
    case 'waterNitrate': return { max: 5, tolerance: 9 };
    case 'waterOxygen': return { min: 8, tolerance: 3.5 };
    case 'soilPh': return { min: p.ph[0], max: p.ph[1], tolerance: 0.7 };
    case 'soilMoisture': return { min: p.moisture[0], max: p.moisture[1], tolerance: 18 };
    case 'nitrogen': return { max: p.nitrogen, tolerance: p.nitrogen * 0.7 };
    case 'droughtDeficit': return { max: 35, tolerance: 80 };
    default: return null; // weer en aantallen waarnemingen zijn geen maat voor de toestand
  }
}
