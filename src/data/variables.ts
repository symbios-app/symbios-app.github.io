import type { SourceId, SourceKind, ThemeId, Variable, VariableId } from './types';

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
  // Afvoer van een echte rivier bij het gebied (GloFAS-cel van 0,05°, alleen vanaf 10 m³/s; zie shared/river.ts).
  riverDischarge: v('riverDischarge', 'water', 'm³/s', 1, 'glofas', { resolution_m: 5000 }),
  soilMoisture: v('soilMoisture', 'soil', '%', 1, 'openmeteo', { resolution_m: 9000 }),
  deepSoilMoisture: v('deepSoilMoisture', 'water', '%', 1, 'openmeteo', { resolution_m: 9000 }),
  soilTemperature: v('soilTemperature', 'soil', '°C', 1, 'openmeteo', { resolution_m: 9000 }),
  temperature: v('temperature', 'climate', '°C', 1, 'openmeteo', { resolution_m: 9000 }),
  maxTemperature: v('maxTemperature', 'climate', '°C', 1, 'openmeteo', { resolution_m: 9000 }),
  minTemperature: v('minTemperature', 'climate', '°C', 1, 'openmeteo', { resolution_m: 9000 }),
  precipitation: v('precipitation', 'climate', 'mm', 1, 'openmeteo', { resolution_m: 9000, aggregate: 'sum' }),
  evaporation: v('evaporation', 'climate', 'mm', 1, 'openmeteo', { resolution_m: 9000, aggregate: 'sum' }),
  droughtDeficit: v('droughtDeficit', 'climate', 'mm', 0, 'openmeteo', { resolution_m: 9000 }),
  humidity: v('humidity', 'climate', '%', 0, 'openmeteo', { resolution_m: 9000 }),
  wind: v('wind', 'climate', 'km/u', 0, 'openmeteo', { resolution_m: 9000 }),
  // Uren zon per dag (ERA5, berekend uit de straling); per week of maand opgeteld.
  sunshine: v('sunshine', 'climate', 'uur', 1, 'openmeteo', { resolution_m: 9000, aggregate: 'sum' }),
  fireRisk: v('fireRisk', 'climate', '', 1, 'openmeteo', { resolution_m: 9000 }),
  // Branden in of tot 1 km om het gebied per dag (NASA FIRMS, VIIRS 375 m); alleen de laatste tien dagen.
  fires: v('fires', 'climate', '', 0, 'firms', { aggregate: 'sum', resolution_m: 375, confidence_tier: 2, listed: false }),
  ammonia: v('ammonia', 'air', 'µg/m³', 1, 'cams', { resolution_m: 11000 }),
  nitrogenDioxide: v('nitrogenDioxide', 'air', 'µg/m³', 1, 'cams', { resolution_m: 11000 }),
  pm25: v('pm25', 'air', 'µg/m³', 1, 'cams', { resolution_m: 11000 }),
  // Maandgemiddelden uit Sentinel-2; grote gebieden grover dan 20 m (zie shared/satellite.ts).
  ndvi: v('ndvi', 'biodiversity', '', 2, 'sentinel2', { frequency: 'month', resolution_m: 20, confidence_tier: 2 }),
  ndmi: v('ndmi', 'biodiversity', '', 2, 'sentinel2', { frequency: 'month', resolution_m: 20, confidence_tier: 2 }),
};

/** De meetwaarden met een reeks (tegels, grafieken, vergelijken, analyse); de brandhaarden staan er niet in. */
export const VARIABLE_IDS = (Object.keys(VARIABLES) as VariableId[]).filter((id) => VARIABLES[id].listed !== false);
export const THEMES: ThemeId[] = ['biodiversity', 'water', 'soil', 'climate', 'air'];
export const variablesOfTheme = (theme: ThemeId) => VARIABLE_IDS.filter((id) => VARIABLES[id].theme === theme);

/**
 * De bronnen. Namen zijn in beide talen gelijk; licenties staan per taal in de berichten (`about.facts`). `kind` zegt wat
 * voor gegevens het zijn: dat staat bij elke grafiek ("Bron: metingen – BRO").
 */
export const SOURCES: Record<SourceId, { name: string; url: string; kind?: SourceKind }> = {
  openmeteo: { name: 'Open-Meteo (ERA5)', url: 'https://open-meteo.com/', kind: 'model' },
  cams: { name: 'Copernicus CAMS via Open-Meteo', url: 'https://open-meteo.com/en/docs/air-quality-api', kind: 'model' },
  luchtmeetnet: { name: 'RIVM Luchtmeetnet', url: 'https://www.luchtmeetnet.nl/', kind: 'measurements' },
  bro: { name: 'BRO (Basisregistratie Ondergrond)', url: 'https://basisregistratieondergrond.nl/', kind: 'measurements' },
  gbif: { name: 'GBIF (incl. Waarneming.nl)', url: 'https://www.gbif.org/', kind: 'observations' },
  sentinel2: { name: 'Copernicus Sentinel-2', url: 'https://dataspace.copernicus.eu/', kind: 'satellite' },
  soilgrids: { name: 'ISRIC SoilGrids', url: 'https://soilgrids.org/', kind: 'model' },
  ellenberg: { name: 'Ellenberg (Tichý et al. 2023)', url: 'https://doi.org/10.5281/zenodo.7427088' },
  bodemkaart: { name: 'BRO Bodemkaart 1:50.000', url: 'https://www.broloket.nl/' },
  habitattypen: { name: 'BIJ12 Habitattypenkaarten (NDVH)', url: 'https://www.ndvh.nl/' },
  nnn: { name: 'BIJ12 Natuurnetwerk Nederland', url: 'https://www.bij12.nl/' },
  worldcover: { name: 'ESA WorldCover 2021', url: 'https://esa-worldcover.org/', kind: 'satellite' },
  brp: { name: 'RVO Basisregistratie Gewaspercelen (BRP)', url: 'https://www.pdok.nl/' },
  rivmdepositie: { name: 'RIVM Grootschalige stikstofdepositie', url: 'https://www.rivm.nl/gcn-gdn-kaarten', kind: 'model' },
  rws: { name: 'Rijkswaterstaat', url: 'https://waterinfo.rws.nl/', kind: 'measurements' },
  pdok: { name: 'PDOK', url: 'https://www.pdok.nl/' },
  osm: { name: 'OpenStreetMap & Photon', url: 'https://www.openstreetmap.org/copyright' },
  wdpa: { name: 'Protected Planet (WDPA)', url: 'https://www.protectedplanet.net/' },
  hubeau: { name: "Hub'Eau (BRGM, ADES)", url: 'https://hubeau.eaufrance.fr/page/api-piezometrie', kind: 'measurements' },
  usgs: { name: 'USGS Water Data', url: 'https://waterdata.usgs.gov/', kind: 'measurements' },
  glofas: { name: 'Copernicus GloFAS via Open-Meteo', url: 'https://open-meteo.com/en/docs/flood-api', kind: 'model' },
  gfw: { name: 'Global Forest Watch (Hansen/UMD)', url: 'https://www.globalforestwatch.org/', kind: 'satellite' },
  openaq: { name: 'OpenAQ', url: 'https://openaq.org/', kind: 'measurements' },
  firms: { name: 'NASA FIRMS (VIIRS)', url: 'https://firms.modaps.eosdis.nasa.gov/', kind: 'satellite' },
  dem: { name: 'Copernicus DEM GLO-90 via Open-Meteo', url: 'https://open-meteo.com/en/docs/elevation-api', kind: 'satellite' },
};
