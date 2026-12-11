// Beschermde gebieden wereldwijd (WDPA) als kaartlaag, rechtstreeks van de kaartdienst van UNEP-WCMC: tot zoom 12 de
// gecachte tegels, daarboven één afbeelding per tegel (export). De bronvermelding vraagt maand en jaar van de uitgave.
import L from 'leaflet';
import { WDPA, WDPA_TILES_MAX, releaseText, wdpaRelease } from '../../data/live/wdpa';
import { escapeHtml } from './baseMap';

const EDGE = 20_037_508.342789244;

/** De URL van één tegel (x, y, zoom in Web Mercator). */
export function protectedTileUrl(x: number, y: number, z: number) {
  if (z <= WDPA_TILES_MAX) return `${WDPA}/tile/${z}/${y}/${x}`;
  const size = (2 * EDGE) / 2 ** z;
  const box = [-EDGE + x * size, EDGE - (y + 1) * size, -EDGE + (x + 1) * size, EDGE - y * size].map((v) => v.toFixed(2)).join(',');
  return `${WDPA}/export?bbox=${box}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image`;
}

class ProtectedTiles extends L.TileLayer {
  getTileUrl(coords: L.Coords) {
    return protectedTileUrl(coords.x, coords.y, coords.z);
  }
}

/** De bronvermelding als HTML; de uitgave komt van de bron en gaat door escapeHtml. */
export const protectedCredit = (label: (release: string | null) => string, release: string | null, locale: string) => {
  const text = releaseText(release, locale);
  return label(text ? escapeHtml(text) : null);
};

/** De laag, met de bronvermelding (eerst zonder uitgave, dan met maand en jaar zodra die bekend zijn). */
export function protectedLayer(label: (release: string | null) => string, locale: string, opacity = 0.55, pane?: string) {
  const layer = new ProtectedTiles('', {
    opacity, maxZoom: 18, className: 'natura-tiles', attribution: protectedCredit(label, null, locale), ...(pane ? { pane } : {}),
  });
  void wdpaRelease().then((release) => {
    if (!release) return;
    const map = (layer as unknown as { _map?: L.Map })._map;
    const before = layer.getAttribution?.() ?? '';
    layer.options.attribution = protectedCredit(label, release, locale);
    if (map) map.attributionControl.removeAttribution(before).addAttribution(layer.options.attribution);
  }).catch(() => {});
  return layer;
}
