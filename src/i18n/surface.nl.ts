// Oppervlaktewater op het tabblad Water (Rijkswaterstaat, zie docs/decisions/028-meer-gegevens.md).
import type { WaterMeasure } from '../../shared/water';

export const surface = {
  title: 'Oppervlaktewater',
  text: 'Laatste meting bij het dichtstbijzijnde meetpunt van Rijkswaterstaat, tot 10 km buiten het gebied. Nog niet gecontroleerd; telt niet mee in de score.',
  none: 'Geen meetpunt van Rijkswaterstaat binnen 10 km; die staan vooral in de grote rivieren, meren en de zee.',
  old: 'Het meetpunt heeft geen meting van de afgelopen week.',
  off: 'Oppervlaktewater is nog niet beschikbaar.',
  measures: { T: 'Watertemperatuur', WATHTE: 'Waterstand', TROEBHD: 'Troebelheid' } as Record<WaterMeasure, string>,
  /** Meetpunt en afstand buiten het gebied (null: erin). */
  where: (point: string, km: string | null) => (km ? `${point}, ${km} km` : point),
};
