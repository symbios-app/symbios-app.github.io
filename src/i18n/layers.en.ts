import type * as nl from './layers.nl';

export const layers: typeof nl.layers = {
  title: 'Map layer',
  none: 'None',
  clickHint: 'Click the map for what the layer says at that spot.',
  loading: 'Loading…',
  nothing: 'No data at this point.',
  failed: 'The source does not respond.',
  partial: 'The source is not delivering all map tiles right now; try again later.',
  search: 'search area',
  nitrogenUnit: 'mol N/ha per year',
  soilmap: { name: 'Soil map', about: 'Soil type according to the Dutch soil map 1:50,000.', legend: [] },
  habitat: {
    name: 'Habitat types',
    about: 'Mapped habitat types in Natura 2000 areas, the most recent survey.',
    legend: ['Sea and tidal habitats', 'Dunes and drift sands', 'Standing and running fresh water', 'Wet and dry heath',
      'Juniper scrub', 'Grasslands', 'Raised bog and marsh', 'Forests', 'Unknown'],
  },
  natureNetwork: { name: 'Nature Network Netherlands', about: 'Nature areas and the connections between them.', legend: ['Nature Network Netherlands'] },
  landcover: {
    name: 'Land cover',
    about: 'What covers the land, per 10 m, from satellite images of 2021.',
    legend: ['Trees', 'Shrubs', 'Grassland', 'Cropland', 'Built-up', 'Bare or sparse vegetation', 'Snow and ice', 'Open water',
      'Wetland', 'Mangroves', 'Moss and lichen'],
  },
  farmland: {
    name: 'Farm parcels',
    about: 'Crop parcels of this year (BRP); visible when you zoom in.',
    legend: ['Grassland', 'Arable land', 'Nature land', 'Other', 'Fallow'],
  },
  protected: { name: 'Protected areas', about: 'Protected areas of the whole world (WDPA).', legend: [] },
  treeLoss: { name: 'Tree cover loss', about: 'Where forest disappeared between 2001 and 2023, per 30 m from Landsat images.', legend: ['Loss 2001–2023'] },
  nitrogen: {
    name: 'Nitrogen deposition',
    about: 'Total nitrogen deposition in mol N per hectare per year, calculated by RIVM (per km²).',
    legend: ['less than 1,000', '1,000 – 1,500', '1,500 – 2,000', '2,000 – 2,500', '2,500 – 3,000', '3,000 – 3,500', '3,500 or more'],
  },
};
