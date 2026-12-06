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
};
