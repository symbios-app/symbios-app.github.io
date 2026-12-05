import type { SourceId, ThemeId, Variable, VariableId } from './types';

const v = (
  id: VariableId, theme: ThemeId, unit: string, digits: number, source: SourceId, extra: Partial<Variable> = {},
): Variable => ({
  id, theme, unit, digits, source, aggregate: 'mean', frequency: 'day', resolution_m: null, confidence_tier: 3, ...extra,
});

export const VARIABLES: Record<VariableId, Variable> = {
  observations: v('observations', 'biodiversity', '', 0, 'gbif', { aggregate: 'sum', frequency: 'month', confidence_tier: 2 }),
  speciesCount: v('speciesCount', 'biodiversity', '', 0, 'gbif', { frequency: 'year', confidence_tier: 2 }),
  groundwater: v('groundwater', 'water', 'm -mv', 2, 'bro', { confidence_tier: 2 }),
  waterBalance: v('waterBalance', 'water', 'mm', 0, 'openmeteo', { resolution_m: 9000, aggregate: 'sum' }),
  soilMoisture: v('soilMoisture', 'soil', '%', 1, 'openmeteo', { resolution_m: 9000 }),
  deepSoilMoisture: v('deepSoilMoisture', 'soil', '%', 1, 'openmeteo', { resolution_m: 9000 }),
  soilTemperature: v('soilTemperature', 'soil', '°C', 1, 'openmeteo', { resolution_m: 9000 }),
  temperature: v('temperature', 'climate', '°C', 1, 'openmeteo', { resolution_m: 9000 }),
  maxTemperature: v('maxTemperature', 'climate', '°C', 1, 'openmeteo', { resolution_m: 9000 }),
  precipitation: v('precipitation', 'climate', 'mm', 1, 'openmeteo', { resolution_m: 9000, aggregate: 'sum' }),
  evaporation: v('evaporation', 'climate', 'mm', 1, 'openmeteo', { resolution_m: 9000, aggregate: 'sum' }),
  droughtDeficit: v('droughtDeficit', 'climate', 'mm', 0, 'openmeteo', { resolution_m: 9000 }),
  humidity: v('humidity', 'climate', '%', 0, 'openmeteo', { resolution_m: 9000 }),
  wind: v('wind', 'climate', 'km/u', 0, 'openmeteo', { resolution_m: 9000 }),
  fireRisk: v('fireRisk', 'climate', '', 1, 'openmeteo', { resolution_m: 9000 }),
  ammonia: v('ammonia', 'air', 'µg/m³', 1, 'cams', { resolution_m: 11000 }),
  nitrogenDioxide: v('nitrogenDioxide', 'air', 'µg/m³', 1, 'cams', { resolution_m: 11000 }),
  pm25: v('pm25', 'air', 'µg/m³', 1, 'cams', { resolution_m: 11000 }),
  // Maandgemiddelden uit Sentinel-2; grote gebieden grover dan 20 m (zie shared/satellite.ts).
  ndvi: v('ndvi', 'biodiversity', '', 2, 'sentinel2', { frequency: 'month', resolution_m: 20, confidence_tier: 2 }),
  ndmi: v('ndmi', 'biodiversity', '', 2, 'sentinel2', { frequency: 'month', resolution_m: 20, confidence_tier: 2 }),
};

export const VARIABLE_IDS = Object.keys(VARIABLES) as VariableId[];
export const THEMES: ThemeId[] = ['biodiversity', 'water', 'soil', 'climate', 'air'];
export const variablesOfTheme = (theme: ThemeId) => VARIABLE_IDS.filter((id) => VARIABLES[id].theme === theme);

export const SOURCES: Record<SourceId, { name: string; url: string; licence: string }> = {
  openmeteo: { name: 'Open-Meteo (ERA5)', url: 'https://open-meteo.com/', licence: 'CC BY 4.0, niet-commercieel gebruik' },
  cams: { name: 'Copernicus CAMS via Open-Meteo', url: 'https://open-meteo.com/en/docs/air-quality-api', licence: 'CC BY 4.0' },
  luchtmeetnet: { name: 'RIVM Luchtmeetnet', url: 'https://www.luchtmeetnet.nl/', licence: 'Open data, met bronvermelding' },
  bro: { name: 'BRO grondwatermonitoring', url: 'https://basisregistratieondergrond.nl/', licence: 'Publiek domein' },
  gbif: { name: 'GBIF (o.a. Waarneming.nl)', url: 'https://www.gbif.org/', licence: 'CC0, CC BY of CC BY-NC per dataset' },
  sentinel2: { name: 'Copernicus Sentinel-2', url: 'https://dataspace.copernicus.eu/', licence: 'Vrij gebruik met bronvermelding (Copernicus)' },
  soilgrids: { name: 'ISRIC SoilGrids', url: 'https://soilgrids.org/', licence: 'CC BY 4.0' },
  ellenberg: { name: 'Ellenberg-waarden (Tichý e.a. 2023)', url: 'https://doi.org/10.5281/zenodo.7427088', licence: 'CC BY 4.0' },
  pdok: { name: 'PDOK', url: 'https://www.pdok.nl/', licence: 'CC0 / CC BY per dataset' },
  osm: { name: 'OpenStreetMap en Photon', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL' },
};
