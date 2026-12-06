import type { surface as nl } from './surface.nl';

export const surface: typeof nl = {
  title: 'Surface water',
  text: 'Latest measurement at the nearest Rijkswaterstaat station, up to 10 km outside the area. Not yet validated; does not count in the score.',
  none: 'No Rijkswaterstaat station within 10 km; they are mainly in the large rivers, lakes and the sea.',
  old: 'The station has no measurement from the past week.',
  off: 'Surface water is not available yet.',
  measures: { T: 'Water temperature', WATHTE: 'Water level', TROEBHD: 'Turbidity' },
  where: (point, km) => (km ? `${point}, ${km} km` : point),
};
