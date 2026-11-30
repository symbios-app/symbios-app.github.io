// Zoomgrenzen van de omgevingskaart (pure rekenwerk, zonder Leaflet, zodat het te testen is).

/** Grootste uitsnede (km) en hoe ver (graden) je van het gebied weg mag schuiven. */
export const MAX_VIEW_KM = 600;
export const MAX_SHIFT = { lat: 3, lon: 4.5 };
/** Meter per pixel op zoom 0 aan de evenaar (Web Mercator, tegels van 256 px). */
const METERS_PER_PIXEL_Z0 = 156_543.03;

/** Zoomgrenzen voor een kaart van `size` pixels op breedte `lat`. */
export function zoomLimits(size: { x: number; y: number }, lat: number, minKm: number) {
  const k = METERS_PER_PIXEL_Z0 * Math.cos((lat * Math.PI) / 180);
  const small = Math.max(1, Math.min(size.x, size.y));
  const large = Math.max(1, Math.max(size.x, size.y));
  // Grootste zoom: de kortste zijde beslaat nog twee modelcellen.
  const max = Math.floor(Math.log2((k * small) / (2 * minKm * 1000)));
  // Kleinste zoom: de langste zijde is hoogstens MAX_VIEW_KM.
  const min = Math.ceil(Math.log2((k * large) / (MAX_VIEW_KM * 1000)));
  return { min, max };
}
